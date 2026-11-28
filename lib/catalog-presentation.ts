export interface CatalogDisplayVariant {
  inStock: boolean;
  price: number;
}

export function selectCatalogDisplayVariant<T extends CatalogDisplayVariant>(variants: readonly T[]): T | null {
  return variants.find((variant) => variant.inStock) ?? variants[0] ?? null;
}

export function getCatalogDisplayPrice(item: {
  variants: readonly CatalogDisplayVariant[];
  price: number;
}): number {
  return selectCatalogDisplayVariant(item.variants)?.price ?? item.price;
}
