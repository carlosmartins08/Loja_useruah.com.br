import { readFileSync } from 'node:fs';
import ts from 'typescript';

import { catalogItemId, controlledNow, fixtureContext, grid, variants } from '../../lib/c2-catalog-fixture.mjs';
export { catalogItemId, controlledNow, grid, variants };

export function scenario(indices = [0]) {
  const current = fixtureContext();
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
