import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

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

const readinessUrl = await loadTypeScriptModule('campaign-product-readiness.ts');
const {
  buildCampaignReadiness,
  canActivateCampaign,
  canSubmitCampaign,
  createCampaignProductRequirementGuard,
  createCampaignProductReadinessReader,
  hasPublishedLinkedCampaignProduct,
} = await import(readinessUrl);

function makeLink(catalogItemId) {
  return { campaignProductId: `link-${catalogItemId}`, campaignId: 'campaign-1', catalogItemId, linkedBy: 'owner-1', createdAt: '2026-01-01T00:00:00.000Z' };
}

test('product readiness intersects campaign links with currently published catalog items', async () => {
  const links = [makeLink('published'), makeLink('draft'), makeLink('missing')];
  const statuses = new Map([
    ['published', { publicationStatus: 'published' }],
    ['draft', { publicationStatus: 'draft' }],
  ]);
  const calls = [];
  const getReadiness = createCampaignProductReadinessReader({
    listCampaignProducts: async (campaignId) => {
      calls.push(['links', campaignId]);
      return links;
    },
    getCatalogItem: async (id) => {
      calls.push(['item', id]);
      return statuses.get(id) ?? null;
    },
  });

  const result = await getReadiness('campaign-1');
  assert.equal(result.linkedProductCount, 3);
  assert.equal(result.publishedProductCount, 1);
  assert.deepEqual(result.linkedProducts.map((row) => row.item?.publicationStatus ?? null), ['published', 'draft', null]);
  assert.equal(hasPublishedLinkedCampaignProduct(result.publishedProductCount), true);
  assert.equal(hasPublishedLinkedCampaignProduct(0), false);
  assert.equal(calls.filter(([kind]) => kind === 'item').length, 3);
});

test('draft and rejected campaigns require a currently published linked product to submit', () => {
  assert.equal(canSubmitCampaign('draft', 0), false);
  assert.equal(canSubmitCampaign('rejected', 0), false);
  assert.equal(canSubmitCampaign('draft', 1), true);
  assert.equal(canSubmitCampaign('rejected', 2), true);
  assert.equal(canSubmitCampaign('pending_review', 1), false);
});

test('pending-review and paused campaigns require a published item and clear governance to activate', () => {
  assert.equal(canActivateCampaign('pending_review', 0, false, false), false);
  assert.equal(canActivateCampaign('paused', 0, false, false), false);
  assert.equal(canActivateCampaign('paused', 1, false, false), true);
  assert.equal(canActivateCampaign('pending_review', 1, true, false), false);
  assert.equal(canActivateCampaign('pending_review', 1, false, true), false);
  assert.equal(canActivateCampaign('active', 1, false, false), false);
});

test('transition product guard returns a distinct 409 and does not query products for invalid states', async () => {
  const countCalls = [];
  const guard = createCampaignProductRequirementGuard({
    getPublishedProductCount: async (campaignId) => {
      countCalls.push(campaignId);
      return campaignId === 'ready' ? 1 : 0;
    },
    json: (body, init) => Response.json(body, init),
  });

  const emptySubmit = await guard({ campaignId: 'empty', action: 'submit', campaignStatus: 'draft' });
  assert.equal(emptySubmit.status, 409);
  assert.deepEqual(await emptySubmit.json(), {
    error: 'invalid_transition',
    detail: 'campaign_requires_published_product',
  });
  const emptyReactivation = await guard({ campaignId: 'paused-empty', action: 'activate', campaignStatus: 'paused' });
  assert.equal(emptyReactivation.status, 409);

  assert.equal(await guard({ campaignId: 'ready', action: 'submit', campaignStatus: 'draft' }), null);
  assert.equal(await guard({ campaignId: 'not-submittable', action: 'submit', campaignStatus: 'active' }), null);
  assert.deepEqual(countCalls, ['empty', 'paused-empty', 'ready']);
});

test('readiness UI blocks submit and activation when links are missing or unpublished', () => {
  const emptyDraft = buildCampaignReadiness({
    campaignStatus: 'draft', dateWindowState: 'available', linkedProductCount: 0, publishedProductCount: 0,
    hasPendingImpactReview: false, latestImpactRejected: false,
  });
  assert.equal(emptyDraft.canSubmit, false);
  assert.equal(emptyDraft.hasPublishedLinkedProducts, false);
  assert.ok(emptyDraft.blockers.some((row) => row.code === 'NO_LINKED_PRODUCTS'));

  const unpublishedPaused = buildCampaignReadiness({
    campaignStatus: 'paused', dateWindowState: 'available', linkedProductCount: 1, publishedProductCount: 0,
    hasPendingImpactReview: false, latestImpactRejected: false,
  });
  assert.equal(unpublishedPaused.hasLinkedProducts, true);
  assert.equal(unpublishedPaused.hasPublishedLinkedProducts, false);
  assert.equal(unpublishedPaused.canActivate, false);
  assert.ok(unpublishedPaused.blockers.some((row) => row.code === 'NO_PUBLISHED_LINKED_PRODUCTS'));
});

test('scheduled campaigns may be internally activated before their public date window', () => {
  const readiness = buildCampaignReadiness({
    campaignStatus: 'pending_review', dateWindowState: 'before_start', linkedProductCount: 1, publishedProductCount: 1,
    hasPendingImpactReview: false, latestImpactRejected: false,
  });
  assert.equal(readiness.canActivate, true);
  assert.equal(readiness.isPublicStorefrontLive, false);
});
