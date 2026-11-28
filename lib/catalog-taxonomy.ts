export const CATALOG_CATEGORIES = ['Autoral', 'Campanhas', 'Fardamento', 'Acessórios'] as const;
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number];

export const CATALOG_SEGMENTS = ['Base', 'Customizada'] as const;
export type CatalogSegment = (typeof CATALOG_SEGMENTS)[number];

export function isCatalogCategory(value: unknown): value is CatalogCategory {
  return typeof value === 'string' && CATALOG_CATEGORIES.includes(value as CatalogCategory);
}

export function isCatalogSegment(value: unknown): value is CatalogSegment {
  return typeof value === 'string' && CATALOG_SEGMENTS.includes(value as CatalogSegment);
}
