import { CATALOG_CATEGORIES, type CatalogCategory, type CatalogSegment } from '@/lib/catalog-taxonomy';

export type ShopSegment = 'All' | CatalogSegment;
export type ShopCategory = 'All' | CatalogCategory;

export interface ShopSegmentOption {
  id: ShopSegment;
  label: string;
  detail: string;
}

export const SHOP_CATEGORIES: ShopCategory[] = ['All', ...CATALOG_CATEGORIES];

export const SHOP_SEGMENTS: ShopSegmentOption[] = [
  { id: 'All', label: 'Todos os recortes', detail: 'Exploração completa do catálogo' },
  { id: 'Base', label: 'Linha Base', detail: 'Peças de recorrência e entrada' },
  { id: 'Customizada', label: 'Coleção Autoral', detail: 'Leitura curada e direção visual' },
];
