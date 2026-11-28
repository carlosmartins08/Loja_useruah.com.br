import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(process.cwd(), 'lib/product-purchase-readiness.ts');
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const readiness = await import(moduleUrl);

test('unmapped SKU readiness blocks purchase with a stable conflict detail', () => {
  assert.deepEqual(readiness.getProductPurchaseReadinessFailure(), {
    error: 'purchase_temporarily_unavailable',
    detail: 'sku_mapping_unavailable',
  });
});

test('verified purchase readiness does not block order creation', () => {
  assert.equal(readiness.getProductPurchaseReadinessFailure({ canPurchase: true, reason: 'ready' }), null);
});

test('order API checks the purchase gate before parsing request or resolving items', async () => {
  const routeSource = await readFile(resolve(process.cwd(), 'app/api/orders/route.ts'), 'utf8');
  const gateIndex = routeSource.indexOf('getProductPurchaseReadinessFailure()');
  const bodyIndex = routeSource.indexOf('const body = await request.json()', gateIndex);
  assert.ok(gateIndex >= 0 && bodyIndex > gateIndex);
  assert.ok(routeSource.includes('status: 409, headers: PRIVATE_NO_STORE_HEADERS'));
});
