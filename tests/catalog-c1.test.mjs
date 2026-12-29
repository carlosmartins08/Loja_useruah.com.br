import assert from 'node:assert/strict';
import test from 'node:test';
import { assertDraft, controlledNow, makeDraft, readOfferContext } from './fixtures/catalog-c1.mjs';
import { scenario, validateProductOfferSelection } from './fixtures/product-variant-d2.mjs';

function roundTrip() {
  return JSON.parse(JSON.stringify(makeDraft()));
}

test('C1 preserves all D2 identities, conditions and denied rights in catalog JSON', () => {
  const item = roundTrip();
  assert.equal(item.catalogItemId, 'fixture-shirt');
  assert.equal(item.publicationStatus, 'draft');
  assert.deepEqual(item.variants.map(v => [v.variantId, v.colorId, v.sizeId, v.sku, v.inStock]), [
    ['v1', 'black', 'M', 'UR-TEST-PT-M', true],
    ['v2', 'black', 'G', 'UR-TEST-PT-G', true],
    ['v3', 'sand', 'M', 'UR-TEST-AR-M', true],
    ['v4', 'sand', 'G', 'UR-TEST-AR-G', false],
  ]);
  const { current } = scenario();
  const restored = readOfferContext(item);
  assert.deepEqual(restored.offers, current.offers);
  assert.deepEqual(restored.capacities, current.capacities);
  for (const [i, { d2, sizeId, price }] of item.variants.entries()) {
    const { offer, rights } = d2;
    assert.equal(offer.measurementSizeId, sizeId);
    assert.equal(offer.measurementCm, 50 + i);
    assert.equal(offer.configurationId, 'art1-print1-pack1');
    assert.equal(offer.version, 'r1');
    assert.equal(offer.unitPriceCents, price * 100);
    assert.equal(new Set([offer.sellerId, offer.manufacturerId, offer.supplierId]).size, 3);
    assert.deepEqual(rights, {
      authorId: 'fixture-author', holderId: 'fixture-holder', canDisplay: false, canPrint: false,
    });
  }
  assertDraft(item);
  const timestamp = '2026-01-01T00:00:00.000Z';
  assertDraft({ ...item, createdAt: timestamp, updatedAt: timestamp, publishedAt: undefined,
    unpublishedAt: undefined, publicationReason: undefined, pricingPolicy: undefined });
});

for (const [reason, change] of [
  ['published', item => { item.publicationStatus = 'published'; }],
  ['publication history', item => { item.publishedAt = '2026-01-01T00:00:00.000Z'; }],
  ['legacy variant', item => { delete item.variants[0].d2; }],
  ['unknown version', item => { item.variants[0].d2.schemaVersion++; }],
  ['replacement SKU', item => { item.variants[3].sku = item.variants[0].sku; }],
  ['restocked', item => { item.variants[3].inStock = true; }],
  ['missing measurement', item => { delete item.variants[3].d2.offer.measurementCm; }],
  ['altered seller', item => { item.variants[0].d2.offer.sellerId = 'other'; }],
  ['altered delivery', item => { item.variants[2].d2.deliveryDays++; }],
  ['altered capacity', item => { item.variants[2].d2.capacity.units++; }],
  ['display enabled', item => { item.variants[1].d2.rights.canDisplay = true; }],
  ['printing enabled', item => { item.variants[3].d2.rights.canPrint = true; }],
  ['unexpected license', item => { item.variants[0].d2.rights.license = 'other'; }],
]) {
  test('C1 rejects ' + reason + ' without changing the reference', () => {
    const item = makeDraft();
    change(item);
    assert.throws(() => assertDraft(item), assert.AssertionError);
    assertDraft(roundTrip());
  });
}

test('C1 reads shared capacity once and validates expiry against the controlled clock', () => {
  const current = readOfferContext(roundTrip());
  const { input, presented } = scenario([0, 2]);
  assert.deepEqual(validateProductOfferSelection(input, presented, current, controlledNow), {
    status: 'valid_selection', lines: presented.lines, totalCents: 2100,
  });
  const expiry = current.offers[0].expiresAtMs;
  assert.equal(expiry, controlledNow + 1);
  assert.deepEqual(validateProductOfferSelection(input, presented, current, expiry), {
    status: 'offer_unavailable', reason: 'offer_expired', lineId: 'L0',
  });
  current.offers[2].configurationId = 'other';
  assert.deepEqual(validateProductOfferSelection(input, presented, current, controlledNow), {
    status: 'invalid_selection', reason: 'configuration_mismatch', lineId: 'L1',
  });
});
