import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as fixture from '../lib/c2-catalog-fixture.mjs';
import { resolveProductVariant, validateProductOfferSelection } from './fixtures/product-variant-d2.mjs';

const require = createRequire(import.meta.url);
function load(file, dependencies) {
  const { outputText } = ts.transpileModule(readFileSync(new URL('../' + file + '.ts', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const compiled = {};
  compileFunction(outputText, ['exports', 'require'])(compiled, id => {
    if (id.startsWith('node:')) return require(id);
    assert.ok(Object.hasOwn(dependencies, id), id);
    return dependencies[id];
  });
  return compiled;
}

const catalog = load('lib/c2-catalog', {
  '@/lib/c2-catalog-fixture.mjs': fixture, '@/lib/product-variant-resolution': { resolveProductVariant },
});
const quote = load('lib/k-quote', {
  './c2-catalog': catalog, './product-offer-validation': { validateProductOfferSelection },
  './c2-catalog-fixture.mjs': fixture,
});
const item = { ...catalog.makeC2Draft(2000), publicationStatus: 'published' };
const [black, , sand, sold] = fixture.variants.map(({ variantId, sku }) => ({ variantId, sku, quantity: 1 }));
const secret = 'x'.repeat(32);
const rev = scenario => ({ index: 1, issuedAtMs: 1, scenario, expiresAtMs: scenario === 'expired' ? 1 : 86400001 });
const run = (intentions, revision = null, previous, accept = false) =>
  quote.quoteKCart(item, { intentions, previous, accept }, revision, secret, 1000);

test('K1 resolves canonical SKUs, shared freight, duplicate consolidation and capacity', () => {
  const result = run([sand, black]);
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.lines.map(l => [l.sku, l.unitCents]), [[black.sku, 1000], [sand.sku, 1000]]);
  assert.deepEqual([result.subtotalCents, result.shippingCents, result.totalCents, result.days], [2000, 100, 2100, 5]);
  assert.equal(run([black, black]).lines[0].quantity, 2);
  assert.equal(run([black, black, sand]).reason, 'aggregate_capacity_exceeded');
  assert.equal(run([black, sand], rev('capacity')).reason, 'aggregate_capacity_exceeded');
  assert.doesNotMatch(JSON.stringify(result), /sellerId|manufacturerId|supplierId|canPrint|capacityId/);
});

test('K1 rejects stale, forged, unavailable and malformed inputs', () => {
  for (const value of [null, {}, { intentions: [] }, { intentions: [black], accept: true },
    { intentions: [black], totalCents: 1 }, { intentions: [{ ...black, price: 1 }] },
    ...[0, -1, 1.2, '1', 2 ** 53].map(quantity => ({ intentions: [{ ...black, quantity }] }))]) {
    assert.equal(quote.validKRequest(value), false);
  }
  assert.ok(quote.validKRequest({ intentions: [black] }));
  assert.equal(run([{ ...black, sku: sand.sku }]).reason, 'invalid_variant');
  assert.equal(run([sold]).reason, 'sold_out');
  assert.equal(run([sand], rev('unavailable')).reason, 'sold_out');
  assert.equal(run([black], rev('expired')).reason, 'expired');
  assert.equal(quote.quoteKCart(item, { intentions: [black] }, null, secret, 2000).reason, 'expired');
  assert.equal(quote.quoteKCart({ ...item, price: 1 }, { intentions: [black] }, null, secret, 1).reason, 'unavailable');
  assert.equal(run([black], null, 'bad').reason, 'invalid_proof');
});

test('K1 explicit acceptance binds exact composition and current revision, edits preserve accepted terms', () => {
  const first = run([black]);
  const pending = run([black], rev('price'), first.proof);
  assert.equal(pending.status, 'changed');
  assert.equal(pending.totalCents, 1300);
  assert.equal(run([black], rev('price'), pending.proof).status, 'changed');
  assert.equal(run([sand], rev('price'), pending.proof, true).reason, 'invalid_proof');
  assert.equal(run([black], rev('days'), pending.proof, true).status, 'changed');
  assert.equal(run([black], rev('price'), pending.proof + 'x', true).reason, 'invalid_proof');
  const accepted = run([black], rev('price'), pending.proof, true);
  assert.equal(accepted.status, 'ready');
  assert.equal(run([black, sand], rev('price'), accepted.proof).status, 'ready');
  assert.equal(run([black], rev('shipping'), accepted.proof).shippingCents, 200);
});

test('K1 endpoint denies other hosts, origins, profiles, oversized bodies and DB fallback', async () => {
  let enabled = false;
  const { POST } = load('app/api/experimental/cart/quote/route', {
    '@/lib/c2-catalog-fixture.mjs': fixture, '@/lib/catalog-item-store': {},
    '@/lib/json-request': load('lib/json-request', {}), '@/lib/k-quote': quote,
    '@/lib/k-runtime': { isKRuntime: () => enabled }, '@/lib/mysql-runtime': { getMysqlPool: async () => null },
  });
  const send = (headers = {}, body = JSON.stringify({ intentions: [black] })) =>
    POST(new Request('http://127.0.0.1:3311/api/experimental/cart/quote', {
      method: 'POST', headers: { host: '127.0.0.1:3311', origin: 'http://127.0.0.1:3311',
        'content-type': 'application/json', ...headers }, body,
    }));
  assert.equal((await send()).status, 404);
  enabled = true;
  assert.equal((await send({ host: 'localhost' })).status, 403);
  assert.equal((await send({ origin: 'null' })).status, 403);
  assert.equal((await send({ 'content-type': 'text/plain' })).status, 415);
  assert.equal((await send({}, 'x'.repeat(4097))).status, 413);
  assert.equal((await send({}, '{}')).status, 400);
  assert.equal((await send()).status, 503);
});
