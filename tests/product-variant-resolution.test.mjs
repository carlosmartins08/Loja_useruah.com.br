import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { catalogItemId, variants, grid } from './fixtures/product-variant-d2.mjs';

const source = await readFile(new URL('../lib/product-variant-resolution.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { resolveProductVariant: resolve } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
);

const selection = Object.freeze({ catalogItemId, colorId: 'black', sizeId: 'M' });

function permutations(rows) {
  if (!rows.length) return [[]];
  return rows.flatMap((row, i) =>
    permutations(rows.filter((_, j) => i !== j)).map(rest => [row, ...rest]));
}

const orders = permutations(variants);
for (const { variantId, colorId, sizeId, sku, inStock } of variants) {
  test(sku + ' keeps its identity and availability in all 24 orders', () => {
    assert.equal(orders.length, 24);
    const choice = Object.freeze({ catalogItemId, colorId, sizeId });
    const expected = { status: inStock ? 'available' : 'sold_out', ...choice, variantId, sku };
    for (const rows of orders) {
      assert.deepEqual(resolve({ catalogItemId, variants: rows }, choice), expected);
    }
    assert.deepEqual(resolve(grid, choice), expected);
    assert.deepEqual(resolve(grid, choice), expected);
    const renamed = variants.map(row => ({ ...row, label: 'Outra', image: '/other.webp' }));
    assert.deepEqual(resolve({ catalogItemId, variants: renamed }, choice), expected);
  });
}

function reject(input, choice, reason) {
  assert.deepEqual(resolve(input, choice), { status: 'rejected', reason });
}

test('missing, invalid and padded identifiers never select a default', () => {
  for (const choice of [null, [], {}, undefined]) reject(grid, choice, 'invalid_selection');
  for (const field of ['catalogItemId', 'colorId', 'sizeId']) {
    for (const value of [undefined, 0, '', ' ', ' padded', 'padded ']) {
      reject(grid, { ...selection, [field]: value }, 'invalid_selection');
    }
  }
});

test('another product, unknown dimensions and a missing pair have no fallback', () => {
  reject(grid, { ...selection, catalogItemId: 'other' }, 'product_mismatch');
  for (const patch of [{ colorId: 'Black' }, { sizeId: 'P' }]) {
    reject(grid, { ...selection, ...patch }, 'combination_not_found');
  }
  const sparse = { catalogItemId, variants: variants.slice(1) };
  reject(sparse, selection, 'combination_not_found');
  assert.equal(resolve(sparse, { ...selection, sizeId: 'G' }).sku, 'UR-TEST-PT-G');
});

test('invalid grids and legacy variants are rejected even after a matching row', () => {
  for (const input of [null, {}, { ...grid, catalogItemId: '' }, { catalogItemId, variants: {} }]) {
    reject(input, selection, 'invalid_grid');
  }
  const legacy = { variantId: 'legacy', label: 'Preta M', price: 1, image: '/a', inStock: true };
  for (const rows of [[], [legacy], [variants[0], null], new Array(1)]) {
    reject({ catalogItemId, variants: rows }, selection, 'invalid_grid');
  }
  for (const field of ['variantId', 'sku', 'colorId', 'sizeId', 'inStock']) {
    const invalid = field === 'inStock' ? [undefined, 'true', 0, 1] : [undefined, '', ' ', ' padded ', 1];
    for (const value of invalid) {
      const rows = [variants[0], { ...variants[3], [field]: value }];
      reject({ catalogItemId, variants: rows }, selection, 'invalid_grid');
    }
  }
});

for (const [patch, reason] of [
  [{ variantId: 'v3' }, 'duplicate_variant_id'],
  [{ sku: 'UR-TEST-AR-M' }, 'duplicate_sku'],
  [{ sizeId: 'M' }, 'duplicate_combination'],
  [{ ...variants[2] }, 'duplicate_variant_id'],
  [{ sizeId: 'M', sku: 'UR-TEST-AR-M' }, 'duplicate_sku'],
  [{ ...variants[2], sku: '' }, 'invalid_grid'],
]) {
  test('rejects conflicts outside the requested pair in either order: ' + reason + ' ' + Object.keys(patch).join(','), () => {
    const rows = [...variants.slice(0, 3), { ...variants[3], ...patch }];
    reject({ catalogItemId, variants: rows }, selection, reason);
    reject({ catalogItemId, variants: rows.reverse() }, selection, reason);
  });
}

test('a duplicate pair invalidates the grid before selecting an existing or absent pair', () => {
  const conflicting = { ...variants[0], variantId: 'extra', sku: 'other' };
  for (const rows of [[...variants, conflicting], [conflicting, ...variants]]) {
    reject({ catalogItemId, variants: rows }, selection, 'duplicate_combination');
    reject({ catalogItemId, variants: rows }, { ...selection, sizeId: 'P' }, 'duplicate_combination');
  }
});

test('dimension IDs remain distinct even when they contain separators', () => {
  const rows = [
    { ...variants[0], colorId: 'a:b', sizeId: 'c' },
    { ...variants[1], colorId: 'a', sizeId: 'b:c' },
  ];
  assert.equal(resolve({ catalogItemId, variants: rows }, { catalogItemId, colorId: 'a', sizeId: 'b:c' }).variantId, 'v2');
});
