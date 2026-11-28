import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const originalRbacActive = process.env.RBAC_ACTIVE;
process.env.RBAC_ACTIVE = 'true';
after(() => {
  if (originalRbacActive === undefined) delete process.env.RBAC_ACTIVE;
  else process.env.RBAC_ACTIVE = originalRbacActive;
});

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const compiledModules = new Map();

async function loadTypeScriptModule(relativePath) {
  const modulePath = resolve(libRoot, relativePath);
  if (compiledModules.has(modulePath)) return compiledModules.get(modulePath);

  const loading = (async () => {
    const source = await readFile(modulePath, 'utf8');
    let compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const aliases = [...compiled.matchAll(/from\s+['"]@\/lib\/([^'"]+)['"]/g)];
    for (const [, aliasPath] of aliases) {
      const dependencyUrl = await loadTypeScriptModule(`${aliasPath}.ts`);
      compiled = compiled.replaceAll(`'@/lib/${aliasPath}'`, `'${dependencyUrl}'`);
      compiled = compiled.replaceAll(`"@/lib/${aliasPath}"`, `'${dependencyUrl}'`);
    }
    return `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
  })();

  compiledModules.set(modulePath, loading);
  try {
    const moduleUrl = await loading;
    compiledModules.set(modulePath, moduleUrl);
    return moduleUrl;
  } catch (error) {
    compiledModules.delete(modulePath);
    throw error;
  }
}

const [campaignAccessUrl, campaignStatusResponseUrl, accessControlUrl, roleNamespacesUrl, authSessionUrl, opsAlertScopeUrl] = await Promise.all([
  loadTypeScriptModule('campaign-access.ts'),
  loadTypeScriptModule('campaign-status-response.ts'),
  loadTypeScriptModule('access-control.ts'),
  loadTypeScriptModule('role-routing/role-namespaces.ts'),
  loadTypeScriptModule('auth-session.ts'),
  loadTypeScriptModule('ops-alert-scope.ts'),
]);
const campaignAccess = await import(campaignAccessUrl);
const { campaignStatusSuccessPayload } = await import(campaignStatusResponseUrl);
const accessControl = await import(accessControlUrl);
const { ROLE_HOME_ROUTES, isPrivateRoleNamespacePath } = await import(roleNamespacesUrl);
const { ALL_USER_ROLES } = await import(authSessionUrl);
const opsAlertScope = await import(opsAlertScopeUrl);

const campaign = {
  createdBy: 'owner-1',
  status: 'draft',
  budget: 2500,
};
const actor = (actorRole, actorId = 'user-1') => ({ actorRole, actorId });

test('campaign read policy limits community managers to their own campaign', () => {
  for (const role of ALL_USER_ROLES) {
    const ownsCampaign = role === 'community_manager';
    const canReadAsRole = role === 'curator' || role === 'platform_admin' || ownsCampaign;
    assert.equal(campaignAccess.canReadCampaign(campaign, actor(role, ownsCampaign ? 'owner-1' : 'user-1')), canReadAsRole, role);
  }
  assert.equal(campaignAccess.canReadCampaign(campaign, actor('community_manager', 'other-1')), false);
  assert.equal(campaignAccess.canReadCampaign(campaign, null), false);
});

test('campaign operational reads retain role and ownership limits with RBAC disabled', () => {
  const previousRbac = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    assert.equal(campaignAccess.canReadCampaignWorkspace(null), false);
    assert.equal(campaignAccess.canReadCampaign(campaign, null), false);
    assert.equal(campaignAccess.canReadCampaignWorkspace(actor('customer')), false);
    assert.equal(campaignAccess.canReadCampaign(campaign, actor('customer')), false);
    assert.equal(campaignAccess.canReadCampaignWorkspace(actor('community_manager', 'owner-1')), true);
    assert.equal(campaignAccess.canReadCampaign(campaign, actor('community_manager', 'owner-1')), true);
    assert.equal(campaignAccess.canReadCampaign(campaign, actor('community_manager', 'other-1')), false);
    assert.equal(campaignAccess.canReadCampaign(campaign, actor('curator')), true);
  } finally {
    if (previousRbac === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previousRbac;
  }
});

test('production reads and mutations retain role and supplier scope with RBAC disabled', () => {
  const previousRbac = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  const ownOrder = { items: [{ supplierId: 'supplier-1' }] };
  const otherOrder = { items: [{ supplierId: 'supplier-2' }] };
  const mixedOrder = { items: [{ supplierId: 'supplier-1' }, { supplierId: 'supplier-2' }] };
  try {
    for (const currentActor of [null, actor('customer'), actor('curator')]) {
      assert.equal(accessControl.canAccessProductionWorkspace(currentActor), false);
      assert.equal(accessControl.hasGlobalProductionScope(currentActor), false);
      for (const policy of [accessControl.canReadProductionOrder, accessControl.canMutateProductionOrder]) {
        assert.equal(policy(ownOrder, currentActor), false);
      }
    }
    for (const role of ['production_operator', 'platform_admin']) {
      const currentActor = actor(role);
      assert.equal(accessControl.canAccessProductionWorkspace(currentActor), true);
      assert.equal(accessControl.hasGlobalProductionScope(currentActor), true);
      for (const policy of [accessControl.canReadProductionOrder, accessControl.canMutateProductionOrder]) {
        assert.equal(policy(otherOrder, currentActor), true);
      }
    }
    const supplier = actor('supplier', 'supplier-1');
    assert.equal(accessControl.canAccessProductionWorkspace(supplier), true);
    assert.equal(accessControl.hasGlobalProductionScope(supplier), false);
    for (const policy of [accessControl.canReadProductionOrder, accessControl.canMutateProductionOrder]) {
      assert.equal(policy(ownOrder, supplier), true);
      assert.equal(policy(otherOrder, supplier), false);
      assert.equal(policy(mixedOrder, supplier), false);
    }
  } finally {
    if (previousRbac === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previousRbac;
  }
});

test('campaign mutation and product management require owner or platform admin', () => {
  for (const canMutate of [campaignAccess.canMutateOwnedCampaign, campaignAccess.canManageCampaignProducts]) {
    for (const role of ALL_USER_ROLES) {
      const ownsCampaign = role === 'community_manager';
      const allowed = ownsCampaign || role === 'platform_admin';
      assert.equal(canMutate(campaign, actor(role, ownsCampaign ? 'owner-1' : 'user-1')), allowed, role);
    }
    assert.equal(canMutate(campaign, actor('community_manager', 'other-1')), false);
    assert.equal(canMutate(campaign, null), false);
  }
});

test('campaign financial projection hides budget from non-owner operational roles', () => {
  assert.equal(campaignAccess.canReadCampaignFinancialData(campaign, actor('community_manager', 'owner-1')), true);
  assert.equal(campaignAccess.projectCampaignForActor(campaign, actor('community_manager', 'owner-1')).budget, 2500);
  assert.equal(campaignAccess.projectCampaignForActor(campaign, actor('platform_admin')).budget, 2500);

  // Approved policy: finance_admin may read campaign budgets only; implementation awaits a safe campaign-scope/projection boundary.
  const nonFinancialRoles = ALL_USER_ROLES.filter((role) => role !== 'community_manager' && role !== 'platform_admin' && role !== 'finance_admin');
  for (const role of nonFinancialRoles) {
    const projected = campaignAccess.projectCampaignForActor(campaign, actor(role));
    assert.equal('budget' in projected, false, role);
  }
  for (const nonOwnerActor of [actor('community_manager', 'other-1'), null]) {
    const projected = campaignAccess.projectCampaignForActor(campaign, nonOwnerActor);
    assert.equal('budget' in projected, false);
  }
});

test('campaign approve/pause success payload projects budget by actor role', () => {
  const curatorPayload = campaignStatusSuccessPayload(campaign, actor('curator'));
  assert.equal(curatorPayload.campaign.budget, undefined);
  assert.equal('budget' in curatorPayload.campaign, false);

  assert.equal(campaignStatusSuccessPayload(campaign, actor('platform_admin')).campaign.budget, 2500);
  assert.equal(campaignStatusSuccessPayload(campaign, actor('community_manager', 'owner-1')).campaign.budget, 2500);
});

test('artwork and catalog role policies enforce their current allowlists', () => {
  for (const role of ALL_USER_ROLES) {
    assert.equal(accessControl.canCreateArtwork(actor(role)), ['artist', 'community_manager', 'platform_admin'].includes(role), role);
    assert.equal(accessControl.canReviewArtwork(actor(role)), ['curator', 'platform_admin'].includes(role), role);
    assert.equal(accessControl.canManageCatalog(actor(role)), ['curator', 'platform_admin'].includes(role), role);
  }

  assert.equal(accessControl.canCreateArtwork(null), false);
  assert.equal(accessControl.canReviewArtwork(null), false);
  assert.equal(accessControl.canManageCatalog(null), false);
});

test('registration queue is readable only by platform_admin', () => {
  for (const role of ALL_USER_ROLES) {
    assert.equal(accessControl.canReadRegistrationQueueRole(role), role === 'platform_admin', role);
  }
  assert.equal(accessControl.canReadRegistrationQueueRole(null), false);
});

test('artwork creation allowlist remains enforced when legacy RBAC is disabled', () => {
  const previous = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    for (const role of ALL_USER_ROLES) {
      const expected = ['artist', 'community_manager', 'platform_admin'].includes(role);
      assert.equal(accessControl.canCreateArtwork(actor(role)), expected, role);
    }
    assert.equal(accessControl.canCreateArtwork(null), false);
  } finally {
    if (previous === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previous;
  }
});

test('artwork review allowlist remains enforced when legacy RBAC is disabled', () => {
  const previous = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    assert.equal(accessControl.isRbacActive(), false, 'the test must exercise the legacy RBAC-disabled policy');
    for (const role of ALL_USER_ROLES) {
      const expected = ['curator', 'platform_admin'].includes(role);
      assert.equal(accessControl.canReviewArtwork(actor(role)), expected, role);
    }
    assert.equal(accessControl.canReviewArtwork(null), false);
  } finally {
    if (previous === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previous;
  }
});

test('catalog management allowlist remains enforced when legacy RBAC is disabled', () => {
  const previous = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    assert.equal(accessControl.isRbacActive(), false, 'the test must exercise the legacy RBAC-disabled policy');
    for (const role of ALL_USER_ROLES) {
      const expected = ['curator', 'platform_admin'].includes(role);
      assert.equal(accessControl.canManageCatalog(actor(role)), expected, role);
    }
    assert.equal(accessControl.canManageCatalog(null), false);
  } finally {
    if (previous === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previous;
  }
});

test('affiliate workspace and link management allowlists remain enforced when legacy RBAC is disabled', () => {
  const previous = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    assert.equal(accessControl.isRbacActive(), false, 'the test must exercise the legacy RBAC-disabled policy');
    for (const role of ALL_USER_ROLES) {
      const expected = ['affiliate', 'platform_admin'].includes(role);
      assert.equal(accessControl.canReadAffiliateWorkspaceActor(actor(role)), expected, `read:${role}`);
      assert.equal(accessControl.canManageAffiliateLinksActor(actor(role)), expected, `manage:${role}`);
    }
    assert.equal(accessControl.canReadAffiliateWorkspaceActor(null), false);
    assert.equal(accessControl.canManageAffiliateLinksActor(null), false);
  } finally {
    if (previous === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previous;
  }
});

test('operations alert role scope exposes only each role domain', () => {
  assert.equal(opsAlertScope.canReadOpsAlertsRole('platform_admin'), true);
  assert.equal(opsAlertScope.canReadOpsAlertsRole('finance_admin'), true);
  assert.equal(opsAlertScope.canReadOpsAlertsRole('curator'), false);
  assert.equal(opsAlertScope.canReadOpsAlertsRole(null), false);

  for (const role of ALL_USER_ROLES) {
    const admin = role === 'platform_admin';
    const finance = role === 'finance_admin';
    assert.equal(opsAlertScope.canAccessOpsAlertAction(role, 'impact_review_notify.created'), admin, `impact:${role}`);
    assert.equal(opsAlertScope.canAccessOpsAlertAction(role, 'payout_batch_settlement.alert.at_risk'), admin || finance, `payout:${role}`);
    assert.equal(opsAlertScope.canAccessOpsAlertAction(role, 'payout_batch_settlement.alert.at_risk_extra'), false, `payout-variant:${role}`);
    assert.equal(opsAlertScope.canAccessOpsAlertAction(role, 'ops_alerts.alert.overdue'), admin, `ops:${role}`);
  }
  assert.deepEqual(opsAlertScope.getOpsAlertActionPrefixes('finance_admin'), ['payout_batch_settlement.alert.at_risk']);
  assert.deepEqual(opsAlertScope.getOpsAlertActionPrefixes(null), []);
});

test('ticket reads are limited to the customer owner and support/admin roles', () => {
  assert.equal(accessControl.canReadTicketByCustomerId('customer-1', actor('customer', 'customer-1')), true);
  for (const role of ALL_USER_ROLES) {
    const expected = role === 'support_agent' || role === 'platform_admin';
    assert.equal(accessControl.canReadTicketByCustomerId('customer-1', actor(role)), expected, role);
  }
  assert.equal(accessControl.canReadTicketByCustomerId('customer-1', actor('customer', 'customer-2')), false);
  assert.equal(accessControl.canReadTicketByCustomerId('customer-1', null), false);
});

test('ticket ownership and role scope remain enforced when legacy RBAC is disabled', () => {
  const previous = process.env.RBAC_ACTIVE;
  process.env.RBAC_ACTIVE = 'false';
  try {
    assert.equal(accessControl.isRbacActive(), false, 'the test must exercise the legacy RBAC-disabled policy');
    for (const role of ALL_USER_ROLES) {
      const expected = ['customer', 'support_agent', 'platform_admin'].includes(role);
      assert.equal(accessControl.canReadTicketByCustomerId('customer-1', actor(role, 'customer-1')), expected, role);
    }
    assert.equal(accessControl.canReadTicketByCustomerId('customer-1', actor('customer', 'customer-2')), false);
    assert.equal(accessControl.canReadTicketByCustomerId('customer-1', null), false);
  } finally {
    if (previous === undefined) delete process.env.RBAC_ACTIVE;
    else process.env.RBAC_ACTIVE = previous;
  }
});

test('private analytics route classification follows canonical role namespaces', () => {
  for (const privateRoot of Object.values(ROLE_HOME_ROUTES)) {
    assert.equal(isPrivateRoleNamespacePath(privateRoot), true, `${privateRoot} root should be private`);
    assert.equal(isPrivateRoleNamespacePath(`${privateRoot}/nested`), true, `${privateRoot} descendants should be private`);
    assert.equal(isPrivateRoleNamespacePath(`${privateRoot}ish`), false, `${privateRoot} near-match should remain public`);
  }

  for (const publicPath of ['/shop', '/product/123', '/checkout', '/artista/perfil', '/administrator']) {
    assert.equal(isPrivateRoleNamespacePath(publicPath), false, `${publicPath} should remain public`);
  }
  assert.equal(isPrivateRoleNamespacePath('/%61ccount/orders'), true);
  assert.equal(isPrivateRoleNamespacePath('/account%2Forders'), true);
  assert.equal(isPrivateRoleNamespacePath('/%2561ccount/orders'), true);
  assert.equal(isPrivateRoleNamespacePath('/account%5Corders'), true);
  assert.equal(isPrivateRoleNamespacePath('/shop%ZZ'), true);

  let deeplyEncodedPrivatePath = '/account/orders';
  for (let attempt = 0; attempt < 9; attempt += 1) {
    deeplyEncodedPrivatePath = encodeURIComponent(deeplyEncodedPrivatePath);
  }
  assert.equal(isPrivateRoleNamespacePath(deeplyEncodedPrivatePath), true);
});
