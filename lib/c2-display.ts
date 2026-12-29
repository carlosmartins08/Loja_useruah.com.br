import { isKRuntime } from './k-runtime';
import { overlayKGrid } from './k-quote';
import type { CatalogItemRecord } from './catalog-item-store';
import { projectC2Product } from './c2-catalog';
import type { ExperimentalGrid } from './storefront-view-models';

export function displayGrid(item: CatalogItemRecord): ExperimentalGrid | null {
  const view = projectC2Product(item);
  if (!view) return null;
  const grid: ExperimentalGrid = {
    catalogItemId: view.catalogItemId,
    nowMs: Date.now(),
    variants: view.variants.map(v => ({
      variantId: v.variantId, colorId: v.colorId, sizeId: v.sizeId, sku: v.sku,
      color: v.colorId === 'black' ? 'Preta' : 'Areia', size: v.sizeId,
      inStock: v.inStock, image: v.image, expiresAtMs: v.expiresAtMs,
      unitPriceCents: Math.round(v.price * 100),
    })),
  };
  return isKRuntime() ? overlayKGrid(grid) : grid;
}
