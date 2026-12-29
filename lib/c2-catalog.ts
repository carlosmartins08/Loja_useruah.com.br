import { isDeepStrictEqual } from 'node:util';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import { makeDraft } from '@/lib/c2-catalog-fixture.mjs';
import { resolveProductVariant } from '@/lib/product-variant-resolution';

// C1 stays immutable. Only the isolated copy receives a display grant and a live deadline.
export function makeC2Draft(expiresAtMs: number) {
  const source = makeDraft();
  return {
    ...source,
    name: 'Camiseta masculina tradicional',
    fit: 'regular' as const,
    category: 'Autoral' as const,
    segment: 'Base' as const,
    tags: ['qa-c2', 'synthetic', source.catalogItemId],
    publicationStatus: 'draft' as const,
    pricingPolicy: { minPrice: source.price, suggestedPrice: source.price, promoPriceFloor: source.price },
    variants: source.variants.map(row => ({
      ...row,
      colorId: row.colorId as 'black' | 'sand',
      sizeId: row.sizeId as 'M' | 'G',
      label: (row.colorId === 'black' ? 'Preto ' : 'Areia ') + row.sizeId,
      d2: {
        ...row.d2,
        offer: { ...row.d2.offer, expiresAtMs },
        rights: { ...row.d2.rights, canDisplay: true, canPrint: false },
      },
    })),
  };
}

type C2Variant = ReturnType<typeof makeC2Draft>['variants'][number];

// Compare the persisted grade, prices, assets, rights and offer terms with the frozen fixture.
// Only the persisted deadline and lifecycle fields vary between runs.
export function matchesC2Draft(item: CatalogItemRecord): item is CatalogItemRecord & { variants: C2Variant[] } {
  const expiresAtMs = (item.variants[0] as C2Variant | undefined)?.d2?.offer?.expiresAtMs;
  if (!expiresAtMs || !Number.isSafeInteger(expiresAtMs) || expiresAtMs < 0) return false;
  const expected = makeC2Draft(expiresAtMs);
  return Object.entries(expected).every(([key, value]) =>
    key === 'publicationStatus' || isDeepStrictEqual(item[key as keyof CatalogItemRecord], value));
}

export function projectC2Product(item: CatalogItemRecord, now = Date.now()) {
  if (item.publicationStatus !== 'published' || !matchesC2Draft(item)) return null;
  const { catalogItemId, name, image, price, colorImages } = item;
  const variants = [];
  for (const row of item.variants) {
    const { variantId, colorId, sizeId, sku, label, image, price, d2 } = row;
    const selection = resolveProductVariant(item, { catalogItemId, colorId, sizeId });
    if (selection.status === 'rejected') return null;
    const { offerId, expiresAtMs } = d2.offer;
    const status = now >= expiresAtMs ? 'expired' as const : selection.status;
    variants.push({ variantId, colorId, sizeId, sku, label, image, price,
      offerId, expiresAtMs, status, inStock: status === 'available' });
  }
  return { catalogItemId, name, image, price, colorImages, variants };
}

export type C2Product = NonNullable<ReturnType<typeof projectC2Product>>;
