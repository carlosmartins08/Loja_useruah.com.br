import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { beforeEach } from 'node:test';
import ts from 'typescript';

const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;

async function compile(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const doubles = dataUrl(`
  export const state = { calls: [] };
  export const NextResponse = { json: (body, init) => Response.json(body, init) };
  export const getActorFromRequest = () => state.actor;
  export const getCatalogItem = (id) => {
    state.calls.push(['getCatalogItem', id]);
    return state.catalogItem;
  };
  export class OrderCreationIdempotencyError extends Error {}
  ${[
    'appendAuditLog', 'createPlacedOrder', 'createPlacedOrderIdempotent', 'listOrders',
    'isTermsGateEnabledFor', 'validateTermsAcceptance', 'findPaymentByOrderId',
    'getProductionJobByOrderId', 'getShipmentByOrderId', 'canReadOrderForActor',
    'isOrderExclusivelyOwnedBySupplier', 'extractCookieValue', 'getCampaign',
    'isCatalogItemLinkedToCampaign', 'composeCampaignPrice', 'getReferralLinkById',
  ].map((name) => `export const ${name} = () => {
    state.calls.push(['${name}']);
    throw new Error('Unexpected call to ${name}');
  };`).join('\n')}
`);
const { state } = await import(doubles);
const realModules = new Map([
  ['@/lib/product-purchase-readiness', dataUrl(await compile('../lib/product-purchase-readiness.ts'))],
  ['@/lib/http-cache', dataUrl(await compile('../lib/http-cache.ts'))],
]);
const route = (await compile('../app/api/orders/route.ts')).replace(
  /from ['"]([^'"]+)['"]/g,
  (_, specifier) => `from '${realModules.get(specifier) ?? doubles}'`,
);
const { POST } = await import(dataUrl(route));
// Only the separate unit-test module exposes the internal resolver.
const { resolveValidatedOrderItems } = await import(dataUrl(`${route}\nexport { resolveValidatedOrderItems };`));

beforeEach(() => {
  state.calls = [];
  state.actor = null;
  state.catalogItem = null;
});

const customer = { actorId: 'customer-1', actorRole: 'customer' };
const unavailable = { error: 'purchase_temporarily_unavailable', detail: 'sku_mapping_unavailable' };
const item = { catalogItemId: 'product-1', variantId: 'variant-1', quantity: 1, unitPrice: 10 };

for (const [actor, status, expected] of [
  [null, 401, { error: 'unauthorized' }],
  [{ actorId: 'supplier-1', actorRole: 'supplier' }, 403, { error: 'forbidden' }],
  [customer, 409, unavailable],
]) {
  test(`POST orders returns ${status} before reading the body or accessing stores`, async (t) => {
    state.actor = actor;
    const request = new Request('https://example.test/api/orders', {
      method: 'POST',
      body: JSON.stringify({ items: [item] }),
    });
    const json = t.mock.method(request, 'json');
    const response = await POST(request);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), expected);
    if (status === 409) assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(json.mock.callCount(), 0);
    assert.equal(request.bodyUsed, false);
    assert.deepEqual(state.calls, []);
  });
}

for (const [variantId, error] of [
  ['other-variant', 'variant_not_found'],
  [item.variantId, 'variant_out_of_stock'],
]) {
  test(`order item resolver rejects ${error} before pricing`, async () => {
    state.catalogItem = { publicationStatus: 'published', variants: [{ variantId, inStock: false }] };
    const result = await resolveValidatedOrderItems({ items: [item] }, {});
    assert.deepEqual(result, { ok: false, error, detail: item.variantId });
    assert.deepEqual(state.calls, [['getCatalogItem', item.catalogItemId]]);
  });
}
