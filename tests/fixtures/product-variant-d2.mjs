export const catalogItemId = 'fixture-shirt';
export const variants = Object.freeze([
  { variantId: 'v1', colorId: 'black', sizeId: 'M', sku: 'UR-TEST-PT-M', inStock: true },
  { variantId: 'v2', colorId: 'black', sizeId: 'G', sku: 'UR-TEST-PT-G', inStock: true },
  { variantId: 'v3', colorId: 'sand', sizeId: 'M', sku: 'UR-TEST-AR-M', inStock: true },
  { variantId: 'v4', colorId: 'sand', sizeId: 'G', sku: 'UR-TEST-AR-G', inStock: false },
].map(Object.freeze));
export const grid = Object.freeze({ catalogItemId, variants });
