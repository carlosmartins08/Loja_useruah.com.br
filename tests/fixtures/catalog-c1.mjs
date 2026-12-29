import assert from 'node:assert/strict';
import {
  catalogItemId, controlledNow, resolveProductVariant, scenario, validateProductOfferSelection, variants,
} from './product-variant-d2.mjs';

import { makeDraft } from '../../lib/c2-catalog-fixture.mjs';
export { controlledNow, makeDraft };

// Read only persisted values. Shared capacity represents a single pool across all four SKUs.
export function readOfferContext(item) {
  const { capacity, freightCents, deliveryDays } = item.variants[0].d2;
  const offers = item.variants.map(({ d2 }) => {
    assert.equal(d2.schemaVersion, 1);
    assert.deepEqual(d2.capacity, capacity);
    assert.equal(d2.freightCents, freightCents);
    assert.equal(d2.deliveryDays, deliveryDays);
    return d2.offer;
  });
  return {
    grid: { catalogItemId: item.catalogItemId, variants: item.variants },
    offers, capacities: [capacity], freightCents, deliveryDays,
  };
}

export function assertDraft(item) {
  // MySQL adds audit dates and materializes absent optional columns as undefined.
  const content = { ...item };
  for (const key of ['createdAt', 'updatedAt', 'pricingPolicy', 'publishedAt', 'unpublishedAt', 'publicationReason']) {
    if (content[key] === undefined || key === 'createdAt' || key === 'updatedAt') delete content[key];
  }
  assert.deepEqual(content, makeDraft());
  const current = readOfferContext(item);
  for (const [i, { inStock, ...identity }] of variants.entries()) {
    const choice = { catalogItemId, colorId: identity.colorId, sizeId: identity.sizeId };
    assert.deepEqual(resolveProductVariant(current.grid, choice), {
      catalogItemId, ...identity, status: inStock ? 'available' : 'sold_out',
    });
    const { input, presented } = scenario([i]);
    const result = validateProductOfferSelection(input, presented, current, controlledNow);
    assert.deepEqual(result, inStock
      ? { status: 'valid_selection', lines: presented.lines, totalCents: presented.totalCents }
      : { status: 'offer_unavailable', reason: 'sold_out', lineId: 'L0', sku: identity.sku, variantId: identity.variantId });
  }
}
