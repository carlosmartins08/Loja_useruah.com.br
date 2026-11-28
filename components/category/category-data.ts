import { CATALOG_CATEGORIES } from '@/lib/catalog-taxonomy';

export const categoryFilters = ['Minimalista', 'Histórica', 'Tipografia', 'Iconografia'];

export function isKnownCategorySlug(slug: string): boolean {
  return CATALOG_CATEGORIES.some((category) => getCategorySlug(category) === slug);
}

export function formatCategoryName(slug: string) {
  return CATALOG_CATEGORIES.find((category) => getCategorySlug(category) === slug)
    ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

export function getCategorySlug(category: string) {
  const normalized = category
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  return normalized || 'colecao';
}

export function buildCategoryJsonLd(slug: string, categoryName: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://useruah.com.br',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryName,
        item: `https://useruah.com.br/category/${slug}`,
      },
    ],
  };
}
