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

const [detailUrl, handlerUrl] = await Promise.all([
  loadTypeScriptModule('public-campaign-detail.ts'),
  loadTypeScriptModule('public-campaign-get-handler.ts'),
]);
const { createPublicCampaignDetailReader } = await import(detailUrl);
const { createPublicCampaignGetHandler } = await import(handlerUrl);

function makeCampaign(overrides = {}) {
  return {
    campaignId: 'campaign-1',
    organizationId: 'private-org',
    name: 'Launch',
    description: 'Public description',
    budget: 5000,
    progressivePriceRule: 'standard',
    status: 'active',
    createdBy: 'owner-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeItem(overrides = {}) {
  return {
    catalogItemId: 'item-1',
    name: 'Printed tee',
    price: 100,
    image: '/public.webp',
    colorImages: { blue: '/blue.webp' },
    fit: 'regular',
    fabric: 'cotton',
    printTypeDescription: 'screen print',
    washGuide: 'cold wash',
    installmentCount: 3,
    detailImages: [],
    modelMockups: [],
    variants: [
      { variantId: 'out', label: 'S', price: 90, image: '/s.webp', inStock: false },
      { variantId: 'in', label: 'M', price: 110, image: '/m.webp', inStock: true },
    ],
    category: 'Basicas',
    segment: 'Autoral',
    tags: ['print'],
    publicationStatus: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeHandler(overrides = {}) {
  const calls = { campaign: 0, links: 0, items: 0 };
  const campaigns = new Map([
    ['campaign-1', makeCampaign()],
    ['campaign-hidden', makeCampaign({ campaignId: 'campaign-hidden', status: 'paused', name: 'Secret', budget: 9000 })],
  ]);
  const catalogItems = [
    makeItem(),
    makeItem({ catalogItemId: 'item-unlinked', name: 'Unlinked' }),
    makeItem({ catalogItemId: 'item-draft', name: 'Draft', publicationStatus: 'draft' }),
  ];
  const detailReader = createPublicCampaignDetailReader({
    getCampaign: async (id) => {
      calls.campaign += 1;
      return campaigns.get(id) ?? null;
    },
    listCampaignCatalogItemIds: async (id) => {
      calls.links += 1;
      return id === 'campaign-1' ? ['item-1', 'item-draft'] : [];
    },
    listCatalogItems: async (filter) => {
      calls.items += 1;
      assert.deepEqual(filter, { publicationStatus: 'published' });
      return catalogItems.filter((item) => item.publicationStatus === filter.publicationStatus);
    },
    ...overrides,
  });
  const handler = createPublicCampaignGetHandler({
    getPublicCampaignDetail: detailReader,
    json: (body, init) => Response.json(body, init),
    noStoreHeaders: { 'Cache-Control': 'no-store' },
  });
  return { handler, calls };
}

test('unknown campaign returns 404 with no-store and does not query products', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler('missing');
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(body).sort(), ['message', 'state']);
  assert.equal(body.state, 'not_found');
  assert.equal(calls.links, 0);
  assert.equal(calls.items, 0);
});

test('inactive campaign returns only generic state and skips link/catalog queries', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler('campaign-hidden');
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(body).sort(), ['message', 'state']);
  assert.equal(body.state, 'inactive');
  assert.doesNotMatch(JSON.stringify(body), /Secret|9000|private-org/);
  assert.equal(calls.links, 0);
  assert.equal(calls.items, 0);
});

test('active campaign exposes only its public summary and linked published products', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler('campaign-1');
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(body.state, 'active');
  assert.deepEqual(Object.keys(body.campaign).sort(), ['campaignId', 'description', 'name', 'progressivePriceRule']);
  assert.equal(body.campaign.name, 'Launch');
  assert.deepEqual(body.products.map((product) => product.catalogItemId), ['item-1']);
  assert.deepEqual(Object.keys(body.products[0]).sort(), ['catalogItemId', 'category', 'href', 'image', 'name', 'price', 'segment']);
  assert.equal(body.products[0].price, 110);
  assert.equal(body.storefront.publishedProductCount, 1);
  assert.doesNotMatch(JSON.stringify(body), /budget|private-org|createdBy|fabric|washGuide|variantId/);
  assert.equal(calls.links, 1);
  assert.equal(calls.items, 1);
});
