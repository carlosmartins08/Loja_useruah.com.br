import { isKRuntime } from './k-runtime';
import { overlayKGrid } from './k-quote';
import type { CatalogItemRecord } from './catalog-item-store';
import { projectC2Product, type makeC2Draft } from './c2-catalog';
import type { ExperimentalGrid } from './storefront-view-models';

export function displayGrid(item: CatalogItemRecord): ExperimentalGrid | null {
  const view = projectC2Product(item);
  if (!view) return null;
  // projectC2Product checks the entire fixture before the public projection.
  const variants = item.variants as ReturnType<typeof makeC2Draft>['variants'];
  const grid: ExperimentalGrid = {
    catalogItemId: view.catalogItemId,
    nowMs: Date.now(),
    variants: view.variants.map((v, index) => ({
      variantId: v.variantId, colorId: v.colorId, sizeId: v.sizeId, sku: v.sku,
      color: v.colorId === 'black' ? 'Preta' : 'Areia', size: v.sizeId,
      inStock: v.inStock, image: v.image, expiresAtMs: v.expiresAtMs,
      unitPriceCents: Math.round(v.price * 100),
      ...(process.env.USERUAH_04B === '1' && { measurementCm: variants[index].d2.offer.measurementCm }),
    })),
  };
  return isKRuntime() ? overlayKGrid(grid) : grid;
}
