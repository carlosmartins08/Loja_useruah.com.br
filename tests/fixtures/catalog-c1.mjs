import assert from 'node:assert/strict';
import {
  catalogItemId, controlledNow, resolveProductVariant, scenario, validateProductOfferSelection, variants,
} from './product-variant-d2.mjs';

export { controlledNow };

// Local identifiers only. These paths deliberately reference no licensed artwork.
export function makeDraft() {
  const { current } = scenario();
  const colorImages = { black: '/qa/fixture-black.svg', sand: '/qa/fixture-sand.svg' };
  return {
    catalogItemId,
    artworkId: 'art1',
    productBaseId: 'fixture-base-shirt',
    name: '[QA C1] Camiseta masculina tradicional sem venda',
    price: 10,
    image: colorImages.black,
    colorImages,
    fit: 'regular',
    fabric: 'Tecido de teste',
    printTypeDescription: 'Impressão simulada, sem autorização para produzir',
    washGuide: 'Teste sem instruções de uso',
    installmentCount: 1,
    detailImages: [],
    modelMockups: [],
    category: 'Autoral',
    segment: 'Base',
    tags: ['qa-c1', 'synthetic'],
    publicationStatus: 'draft',
    variants: variants.map((variant, i) => ({
      ...variant,
      label: 'QA ' + variant.colorId + ' ' + variant.sizeId,
      image: colorImages[variant.colorId],
      price: current.offers[i].unitPriceCents / 100,
      d2: {
        schemaVersion: 1,
        offer: current.offers[i],
        capacity: { ...current.capacities[0] },
        freightCents: current.freightCents,
        deliveryDays: current.deliveryDays,
        rights: {
          authorId: 'fixture-author', holderId: 'fixture-holder', canDisplay: false, canPrint: false,
        },
      },
    })),
  };
}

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
