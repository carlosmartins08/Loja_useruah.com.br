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

const handlerUrl = await loadTypeScriptModule('catalog-items-get-handler.ts');
const { createCatalogItemsGetHandler } = await import(handlerUrl);

function makeItem(overrides = {}) {
  return {
    catalogItemId: 'item-1',
    artworkId: 'private-artwork',
    productBaseId: 'internal-base',
    name: 'Camiseta São Paulo',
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
    tags: ['estampa'],
    pricingPolicy: { minPrice: 80, suggestedPrice: 100, promoPriceFloor: 85 },
    publicationStatus: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeHandler({ actor = null, canManage = false, items = [makeItem()], listError = false } = {}) {
  const calls = [];
  const handler = createCatalogItemsGetHandler({
    getActor: () => actor,
    canManageCatalog: () => canManage,
    listCatalogItems: async (filter) => {
      calls.push(filter);
      if (listError) throw new Error('source unavailable');
      if (filter?.publicationStatus) return items.filter((item) => item.publicationStatus === filter.publicationStatus);
      return items;
    },
    json: (body, init) => Response.json(body, init),
    publicNoStoreHeaders: { 'Cache-Control': 'no-store' },
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  return { handler, calls };
}

test('anonymous catalog list requests published items only and returns a public allowlist', async () => {
  const { handler, calls } = makeHandler({ items: [makeItem(), makeItem({ catalogItemId: 'draft', publicationStatus: 'draft' })] });
  const response = await handler(new Request('https://example.test/api/catalog-items?publicationStatus=draft&artworkId=private-artwork'));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls, [{ publicationStatus: 'published' }]);
  assert.deepEqual(body.items.map((item) => item.catalogItemId), ['item-1']);
  assert.equal(body.items[0].displayPrice, 110);
  assert.deepEqual(Object.keys(body.items[0]).sort(), [
    'catalogItemId', 'name', 'price', 'displayPrice', 'image', 'colorImages', 'fit', 'fabric',
    'printTypeDescription', 'washGuide', 'installmentCount', 'detailImages', 'modelMockups',
    'variants', 'category', 'segment', 'tags',
  ].sort());
  assert.doesNotMatch(JSON.stringify(body), /private-artwork|internal-base|pricingPolicy|publicationStatus|createdAt/);
});

test('catalog search uses published records, normalizes accents, returns summary only, and caps results', async () => {
  const items = Array.from({ length: 10 }, (_, index) => makeItem({
    catalogItemId: `item-${index}`,
    name: index === 0 ? 'Camiseta São Paulo' : `Camiseta ${index}`,
    publicationStatus: 'published',
  }));
  items.push(makeItem({ catalogItemId: 'draft', name: 'Camiseta São Paulo', publicationStatus: 'draft' }));
  const { handler, calls } = makeHandler({ items });
  const response = await handler(new Request('https://example.test/api/catalog-items?q=camiseta'));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(calls, [{ publicationStatus: 'published' }]);
  assert.equal(body.items.length, 8);
  assert.ok(body.items.every((item) => !('price' in item) && !('artworkId' in item) && !('publicationStatus' in item)));
  assert.ok(!body.items.some((item) => item.catalogItemId === 'draft'));

  const accentResponse = await handler(new Request('https://example.test/api/catalog-items?q=sao%20paulo'));
  const accentBody = await accentResponse.json();
  assert.deepEqual(accentBody.items.map((item) => item.catalogItemId), ['item-0']);
  assert.deepEqual(calls[1], { publicationStatus: 'published' });
});

test('short search returns empty without listing; oversized search returns 400 without listing', async () => {
  const { handler, calls } = makeHandler();
  const shortResponse = await handler(new Request('https://example.test/api/catalog-items?q=%C3%A9'));
  assert.equal(shortResponse.status, 200);
  assert.deepEqual(await shortResponse.json(), { ok: true, items: [] });
  assert.equal(shortResponse.headers.get('cache-control'), 'private, no-store');

  const longQuery = 'a'.repeat(81);
  const longResponse = await handler(new Request(`https://example.test/api/catalog-items?q=${longQuery}`));
  assert.equal(longResponse.status, 400);
  assert.deepEqual(await longResponse.json(), { error: 'invalid_search_query' });
  assert.deepEqual(calls, []);
});

test('catalog managers receive requested status/artwork filter and private no-store response', async () => {
  const manager = { actorId: 'curator-1', actorRole: 'curator' };
  const { handler, calls } = makeHandler({ actor: manager, canManage: true, items: [makeItem({ publicationStatus: 'draft' })] });
  const response = await handler(new Request('https://example.test/api/catalog-items?publicationStatus=draft&artworkId=art-2'));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(calls, [{ publicationStatus: 'draft', artworkId: 'art-2' }]);
  assert.equal(body.items[0].publicationStatus, 'draft');
});

test('invalid status is ignored for catalog managers and source failures map to 503', async () => {
  const { handler, calls } = makeHandler({ actor: { actorId: 'admin-1', actorRole: 'platform_admin' }, canManage: true });
  const response = await handler(new Request('https://example.test/api/catalog-items?publicationStatus=all'));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [{ publicationStatus: undefined, artworkId: undefined }]);

  const broken = makeHandler({ listError: true });
  const failure = await broken.handler(new Request('https://example.test/api/catalog-items'));
  assert.equal(failure.status, 503);
  assert.deepEqual(await failure.json(), { error: 'catalog_persistence_unavailable' });
});
