import type { CatalogCategory, CatalogSegment } from '@/lib/catalog-taxonomy';

import type { VariantDefinition } from './product-variant-resolution';

export interface ExperimentalGrid {
  catalogItemId: string;
  nowMs: number;
  variants: readonly (VariantDefinition & {
    color: string; size: string; image: string; expiresAtMs: number; unitPriceCents: number; measurementCm?: number;
  })[];
}

export interface ShopProduct {
  experimentalGrid?: ExperimentalGrid;
  id: string;
  name: string;
  productionDays?: number;
  price: number;
  basePrice: number;
  category: CatalogCategory;
  segment: CatalogSegment;
  image: string;
  hoverImage?: string;
  badge?: string;
  tags: string[];
  variantId: string;
  variantLabel: string;
  purchaseEnabled: boolean;
  pricingPolicyMinPrice?: number;
}

export interface SmartRecommendationItem {
  id: string;
  name: string;
  price: number;
  image: string;
  bundleHint: string;
  href?: string;
}
