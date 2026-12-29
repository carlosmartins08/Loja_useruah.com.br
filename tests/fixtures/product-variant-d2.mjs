import { readFileSync } from 'node:fs';
import ts from 'typescript';

export const catalogItemId = 'fixture-shirt';
export const variants = Object.freeze([
  { variantId: 'v1', colorId: 'black', sizeId: 'M', sku: 'UR-TEST-PT-M', inStock: true },
  { variantId: 'v2', colorId: 'black', sizeId: 'G', sku: 'UR-TEST-PT-G', inStock: true },
  { variantId: 'v3', colorId: 'sand', sizeId: 'M', sku: 'UR-TEST-AR-M', inStock: true },
  { variantId: 'v4', colorId: 'sand', sizeId: 'G', sku: 'UR-TEST-AR-G', inStock: false },
].map(Object.freeze));
export const grid = Object.freeze({ catalogItemId, variants });

export const controlledNow = 1000;

// Synthetic conditions, not commercial prices, measures or fulfillment commitments.
export function scenario(indices = [0]) {
  const offers = variants.map(({ variantId, sizeId }, i) => ({
    catalogItemId, variantId, offerId: 'offer-' + i, version: 'r1', sellerId: 'seller',
    manufacturerId: 'factory', supplierId: 'supplier', configurationId: 'art1-print1-pack1',
    unitPriceCents: 1000, expiresAtMs: 1001, measurementSizeId: sizeId, measurementCm: 50 + i,
    capacityId: 'shared', minimumPerLine: 1,
  }));
  const current = { grid: structuredClone(grid), offers, freightCents: 100, deliveryDays: 5,
    capacities: [{ capacityId: 'shared', minimumUnits: 1, units: 2 }] };
  const lines = indices.map((i, pos) => {
    const { variantId, colorId, sizeId, sku } = variants[i];
    return { lineId: 'L' + pos, catalogItemId, variantId, colorId, sizeId, sku,
      quantity: 1, measurementCm: 50 + i, offerId: 'offer-' + i, version: 'r1', sellerId: 'seller',
      manufacturerId: 'factory', supplierId: 'supplier', configurationId: 'art1-print1-pack1',
      unitPriceCents: 1000 };
  });
  const presented = { lines, freightCents: 100, deliveryDays: 5, totalCents: 1000 * lines.length + 100 };
  return { current, presented, input: structuredClone(presented), now: controlledNow };
}

function library(name) {
  const source = readFileSync(new URL('../../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const code = outputText.replace(/from ['"]\.\/product-variant-resolution['"]/g,
    () => "from '" + library('product-variant-resolution') + "'");
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
export const { validateProductOfferSelection } = await import(library('product-offer-validation'));
export const { resolveProductVariant } = await import(library('product-variant-resolution'));
