import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const originalRbacActive = process.env.RBAC_ACTIVE;
process.env.RBAC_ACTIVE = 'false';
after(() => {
  if (originalRbacActive === undefined) delete process.env.RBAC_ACTIVE;
  else process.env.RBAC_ACTIVE = originalRbacActive;
  delete globalThis.__affiliateLinkTest;
});

const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const nextResponseUrl = dataUrl('export const NextResponse = { json: (body, init) => Response.json(body, init) };');
const moduleUrls = new Map();

async function loadLib(name) {
  if (moduleUrls.has(name)) return moduleUrls.get(name);
  const source = await readFile(resolve(root, 'lib', `${name}.ts`), 'utf8');
  let compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const [, alias] of [...compiled.matchAll(/from ['"]@\/lib\/([^'"]+)['"]/g)]) {
    const url = await loadLib(alias);
    compiled = compiled.replaceAll(`'@/lib/${alias}'`, `'${url}'`);
    compiled = compiled.replaceAll(`"@/lib/${alias}"`, `'${url}'`);
  }
  compiled = compiled.replaceAll("'next/server'", `'${nextResponseUrl}'`);
  const url = dataUrl(compiled);
  moduleUrls.set(name, url);
  return url;
}

const policy = await import(await loadLib('access-control'));
const accessUrl = dataUrl(`
  export const getActorFromRequest = () => globalThis.__affiliateLinkTest.actor;
  export const canManageAffiliateLinksActor = (actor) => globalThis.__affiliateLinkTest.policy.canManageAffiliateLinksActor(actor);
  export const isActorRole = (actor, role) => globalThis.__affiliateLinkTest.policy.isActorRole(actor, role);
`);
const referralUrl = dataUrl(`
  export const getReferralLinkById = async (id) => {
    const state = globalThis.__affiliateLinkTest;
    state.calls.push(['get', id]);
    return state.link;
  };
  export const updateReferralLinkStatus = async (input) => {
    const state = globalThis.__affiliateLinkTest;
    state.calls.push(['update', input]);
    return state.result;
  };
`);
const auditUrl = dataUrl(`export const appendAuditLog = (entry) => globalThis.__affiliateLinkTest.calls.push(['audit', entry]);`);
const routeUrls = {};
for (const action of ['activate', 'pause']) {
  const source = await readFile(resolve(root, 'app/api/affiliate/links/[id]', action, 'route.ts'), 'utf8');
  let compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const replacements = {
    'next/server': nextResponseUrl,
    '@/lib/audit-log-store': auditUrl,
    '@/lib/access-control': accessUrl,
    '@/lib/affiliate-link-status-handler': await loadLib('affiliate-link-status-handler'),
    '@/lib/csrf-protection': await loadLib('csrf-protection'),
    '@/lib/http-cache': await loadLib('http-cache'),
    '@/lib/referral-store': referralUrl,
  };
  for (const [specifier, url] of Object.entries(replacements)) {
    compiled = compiled.replaceAll(`'${specifier}'`, `'${url}'`);
  }
  routeUrls[action] = (await import(dataUrl(compiled))).POST;
}

const affiliate = { actorId: 'affiliate-1', actorRole: 'affiliate' };
const admin = { actorId: 'admin-1', actorRole: 'platform_admin' };
const link = (status = 'paused') => ({ referralLinkId: 'link-1', ownerId: 'affiliate-1', slug: 'my-link', status });
const transitions = {
  activate: { from: 'paused', to: 'active', action: 'referral_link_activated' },
  pause: { from: 'active', to: 'paused', action: 'referral_link_paused' },
};

async function invoke(action, options = {}) {
  const current = options.link === undefined ? link(transitions[action].from) : options.link;
  const state = {
    actor: options.actor === undefined ? affiliate : options.actor,
    link: current,
    result: options.result ?? { kind: 'updated', previous: current, link: { ...current, status: transitions[action].to } },
    policy,
    calls: [],
  };
  globalThis.__affiliateLinkTest = state;
  const request = new Request(`https://example.test/api/affiliate/links/link-1/${action}`, {
    method: 'POST',
    headers: {
      cookie: 'ruah_session=test-token',
      ...(options.origin === undefined ? { origin: 'https://example.test' } : options.origin ? { origin: options.origin } : {}),
      ...(options.fetchSite ? { 'sec-fetch-site': options.fetchSite } : {}),
    },
  });
  const response = await routeUrls[action](request, { params: Promise.resolve({ id: 'link-1' }) });
  return { response, state };
}

for (const action of ['activate', 'pause']) {
  test(`${action}: same-origin guard runs before actor and link access`, async () => {
    for (const origin of [null, 'https://evil.test']) {
      const { response, state } = await invoke(action, { origin });
      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
      assert.deepEqual(state.calls, []);
    }
    const crossSite = await invoke(action, { fetchSite: 'cross-site' });
    assert.equal(crossSite.response.status, 403);
    assert.deepEqual(crossSite.state.calls, []);
  });

  test(`${action}: RBAC-off role policy and owner scope`, async () => {
    const anonymous = await invoke(action, { actor: null });
    assert.equal(anonymous.response.status, 401);
    assert.deepEqual(anonymous.state.calls, []);
    for (const role of ['customer', 'curator', 'supplier']) {
      const denied = await invoke(action, { actor: { actorId: 'affiliate-1', actorRole: role } });
      assert.equal(denied.response.status, 403);
      assert.deepEqual(denied.state.calls, []);
    }
    const foreign = await invoke(action, { actor: { actorId: 'other-affiliate', actorRole: 'affiliate' } });
    assert.equal(foreign.response.status, 403);
    assert.deepEqual(foreign.state.calls, [['get', 'link-1']]);
    const allowedAdmin = await invoke(action, { actor: admin });
    assert.equal(allowedAdmin.response.status, 200);
  });

  test(`${action}: missing link and transition races do not audit`, async () => {
    const missing = await invoke(action, { link: null });
    assert.equal(missing.response.status, 404);
    assert.deepEqual(missing.state.calls, [['get', 'link-1']]);
    const removed = await invoke(action, { result: { kind: 'not_found' } });
    assert.equal(removed.response.status, 404);
    const invalid = await invoke(action, { result: { kind: 'invalid_transition', link: link('archived') } });
    assert.equal(invalid.response.status, 409);
    assert.deepEqual(await invalid.response.json(), { error: 'invalid_transition', status: 'archived' });
    for (const run of [removed, invalid]) {
      assert.equal(run.state.calls.some(([kind]) => kind === 'audit'), false);
    }
  });

  test(`${action}: unchanged response is private and skips audit`, async () => {
    const current = link(transitions[action].to);
    const { response, state } = await invoke(action, { link: current, result: { kind: 'unchanged', link: current } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { ok: true, link: current, reused: true });
    assert.equal(state.calls.some(([kind]) => kind === 'audit'), false);
  });

  test(`${action}: successful transition keeps payload, cache and one audit event`, async () => {
    const { response, state } = await invoke(action);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { ok: true, link: state.result.link });
    assert.deepEqual(state.calls.find(([kind]) => kind === 'update')[1], {
      referralLinkId: 'link-1', from: [transitions[action].from], to: transitions[action].to,
    });
    const audits = state.calls.filter(([kind]) => kind === 'audit');
    assert.equal(audits.length, 1);
    assert.deepEqual(audits[0][1], {
      actor_id: 'affiliate-1', actor_role: 'affiliate', action: transitions[action].action,
      entity_type: 'ReferralLink', entity_id: 'link-1',
      previous_status: transitions[action].from, new_status: transitions[action].to,
      reason: 'slug:my-link',
    });
  });
}
