export const catalogItemId = 'fixture-shirt';
export const variants = Object.freeze([
  { variantId: 'v1', colorId: 'black', sizeId: 'M', sku: 'UR-TEST-PT-M', inStock: true },
  { variantId: 'v2', colorId: 'black', sizeId: 'G', sku: 'UR-TEST-PT-G', inStock: true },
  { variantId: 'v3', colorId: 'sand', sizeId: 'M', sku: 'UR-TEST-AR-M', inStock: true },
  { variantId: 'v4', colorId: 'sand', sizeId: 'G', sku: 'UR-TEST-AR-G', inStock: false },
].map(row => Object.freeze(row)));
export const grid = Object.freeze({ catalogItemId, variants });

export const controlledNow = 1000;

// Synthetic conditions, not commercial prices, measures or fulfillment commitments.
export function fixtureContext() {
  const offers = variants.map(({ variantId, sizeId }, i) => ({
    catalogItemId, variantId, offerId: 'offer-' + i, version: 'r1', sellerId: 'seller',
    manufacturerId: 'factory', supplierId: 'supplier', configurationId: 'art1-print1-pack1',
    unitPriceCents: 1000, expiresAtMs: 1001, measurementSizeId: sizeId, measurementCm: 50 + i,
    capacityId: 'shared', minimumPerLine: 1,
  }));
  return { grid: structuredClone(grid), offers, freightCents: 100, deliveryDays: 5,
    capacities: [{ capacityId: 'shared', minimumUnits: 1, units: 2 }] };
}

// Local identifiers only. These paths deliberately reference no licensed artwork.
export function makeDraft() {
  const current = fixtureContext();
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
