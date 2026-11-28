import type { CatalogCategory, CatalogSegment } from '@/lib/catalog-taxonomy';

export interface ShopProduct {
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
