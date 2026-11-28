import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../lib/catalog-presentation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { getCatalogDisplayPrice, selectCatalogDisplayVariant } = await import(moduleUrl);

test('uses the first in-stock variant for public display projections', () => {
  const variants = [
    { variantId: 'out-of-stock', inStock: false, price: 120 },
    { variantId: 'available', inStock: true, price: 135 },
    { variantId: 'also-available', inStock: true, price: 140 },
  ];

  assert.equal(selectCatalogDisplayVariant(variants)?.variantId, 'available');
  assert.equal(getCatalogDisplayPrice({ price: 100, variants }), 135);
});

test('uses the first variant consistently when none are marked in stock', () => {
  const variants = [
    { variantId: 'first', inStock: false, price: 125 },
    { variantId: 'second', inStock: false, price: 145 },
  ];

  assert.equal(selectCatalogDisplayVariant(variants)?.variantId, 'first');
  assert.equal(getCatalogDisplayPrice({ price: 100, variants }), 125);
});

test('falls back to base price only when no variants exist', () => {
  assert.equal(selectCatalogDisplayVariant([]), null);
  assert.equal(getCatalogDisplayPrice({ price: 100, variants: [] }), 100);
});
