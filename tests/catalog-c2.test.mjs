import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import * as util from 'node:util';
import test from 'node:test';
import ts from 'typescript';
import * as fixture from '../lib/c2-catalog-fixture.mjs';
import { resolveProductVariant } from './fixtures/product-variant-d2.mjs';

const source = readFileSync(new URL('../lib/c2-catalog.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const catalog = {};
const modules = {
  'node:util': util,
  '@/lib/c2-catalog-fixture.mjs': fixture,
  '@/lib/product-variant-resolution': { resolveProductVariant },
};
compileFunction(code, ['exports', 'require'])(catalog, key => {
  assert.ok(Object.hasOwn(modules, key), key);
  return modules[key];
});

function published() {
  return JSON.parse(JSON.stringify({ ...catalog.makeC2Draft(1001), publicationStatus: 'published' }));
}

test('C2 only displays published fixture, never changing C1 rights or leaking internal offer terms', () => {
  for (const publicationStatus of ['draft', 'pending_review', 'ready', 'archived']) {
    assert.equal(catalog.projectC2Product({ ...published(), publicationStatus }, 1000), null);
  }
  const view = catalog.projectC2Product(published(), 1000);
  assert.deepEqual(view.variants.map(v => [v.offerId, v.sku, v.status, v.price]), [
    ['offer-0', 'UR-TEST-PT-M', 'available', 10],
    ['offer-1', 'UR-TEST-PT-G', 'available', 10],
    ['offer-2', 'UR-TEST-AR-M', 'available', 10],
    ['offer-3', 'UR-TEST-AR-G', 'sold_out', 10],
  ]);
  assert.doesNotMatch(JSON.stringify(view), /sellerId|manufacturerId|supplierId|rights|capacity|pricingPolicy/);
  assert.ok(fixture.makeDraft().variants.every(v => !v.d2.rights.canDisplay && !v.d2.rights.canPrint));
});

test('C2 treats equality with the persisted deadline as expired, including after restart', () => {
  for (const now of [1001, 1002]) {
    const view = catalog.projectC2Product(published(), now);
    assert.ok(view.variants.every(v => v.status === 'expired' && !v.inStock));
  }
});

test('C2 rejects divergent display authorization, SKU, pricing, offer and image', () => {
  for (const alter of [
    v => { v.d2.rights.canDisplay = false; },
    v => { v.d2.rights.canPrint = true; },
    v => { v.sku = 'other'; },
    v => { v.price = 11; },
    v => { v.d2.offer.unitPriceCents = 1100; },
    v => { v.d2.offer.offerId = 'other'; },
    v => { v.image = '/unapproved.svg'; },
    v => { delete v.d2; },
  ]) {
    const item = published();
    alter(item.variants[0]);
    assert.equal(catalog.projectC2Product(item, 1000), null);
  }
});
