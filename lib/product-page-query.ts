import 'server-only';
import { isC2Runtime } from './c2-runtime';
import { displayGrid } from './c2-display';

import { cookies } from 'next/headers';
import { appendAuditLog } from '@/lib/audit-log-store';
import { isCatalogItemLinkedToCampaign, listCampaignCatalogItemIds } from '@/lib/campaign-product-store';
import { getCatalogItem, listCatalogItems } from '@/lib/catalog-item-store';
import { buildProductJsonLd, mapCatalogItemToProductPageModel } from '@/lib/product-page-data';
import type { ProductPageModel } from '@/lib/product-page-data';
import type { SmartRecommendationItem } from '@/lib/storefront-view-models';
import { resolveShopCampaignContext, type ShopCampaignContext } from '@/lib/shop-products';
import { getCatalogDisplayPrice } from '@/lib/catalog-presentation';

export interface PublishedProductPageData {
  product: ProductPageModel;
}

export type ProductPageQueryResult =
  | { kind: 'not_found' }
  | { kind: 'campaign_redirect'; location: string }
  | {
      kind: 'ready';
      product: ProductPageModel;
      jsonLd: unknown;
      recommendations: SmartRecommendationItem[];
      campaignContext: ShopCampaignContext | null;
    };

export async function getPublishedProductPageData(id: string): Promise<PublishedProductPageData | null> {
  const item = await getCatalogItem(id);
  if (!item || item.publicationStatus !== 'published') return null;
  if (isC2Runtime()) {
    const experimentalGrid = displayGrid(item);
    if (!experimentalGrid) return null;
    return { product: { ...mapCatalogItemToProductPageModel(item), experimentalGrid,
      sizeOptions: [...new Set(experimentalGrid.variants.map(v => v.size))] } };
  }
  return { product: mapCatalogItemToProductPageModel(item) };
}

async function resolveProductCampaignContext(id: string, rawCampaignId?: string) {
  const cookieCampaignId = (await cookies()).get('ruah_campaign_id')?.value;
  const explicitCampaignId = rawCampaignId?.trim();

  if (explicitCampaignId) {
    const explicitContext = await resolveShopCampaignContext(explicitCampaignId);
    if (!explicitContext || !(await isCatalogItemLinkedToCampaign(explicitContext.campaignId, id))) {
      appendAuditLog({
        actor_id: 'public-visitor',
        actor_role: 'public',
        action: 'campaign.context_redirected',
        entity_type: 'Campaign',
        entity_id: explicitCampaignId,
        reason: `source:/product/${id}|target:/shop?campaignId=${explicitCampaignId}|detail:product_outside_campaign`,
      });
      return {
        campaignContext: null,
        redirectTo: `/shop?campaignId=${encodeURIComponent(explicitCampaignId)}`,
      };
    }
    return { campaignContext: explicitContext, redirectTo: null };
  }

  const cookieContext = await resolveShopCampaignContext(cookieCampaignId);
  if (!cookieContext) return { campaignContext: null, redirectTo: null };
  const isLinked = await isCatalogItemLinkedToCampaign(cookieContext.campaignId, id);
  return { campaignContext: isLinked ? cookieContext : null, redirectTo: null };
}

export async function getProductPageQuery(id: string, rawCampaignId?: string): Promise<ProductPageQueryResult> {
  const current = await getPublishedProductPageData(id);
  if (!current) return { kind: 'not_found' };

  const { product } = current;
  if (product.experimentalGrid) {
    return { kind: 'ready', product, jsonLd: [], recommendations: [], campaignContext: null };
  }
  const { campaignContext, redirectTo } = await resolveProductCampaignContext(id, rawCampaignId);
  if (redirectTo) return { kind: 'campaign_redirect', location: redirectTo };

  const campaignCatalogIds = campaignContext
    ? new Set(await listCampaignCatalogItemIds(campaignContext.campaignId))
    : null;
  const catalog = await listCatalogItems({ publicationStatus: 'published' });
  const visibleCatalog = campaignCatalogIds
    ? catalog.filter((item) => item.catalogItemId !== id && campaignCatalogIds.has(item.catalogItemId))
    : catalog.filter((item) => item.catalogItemId !== id);
  const scoreRecommendation = (item: (typeof catalog)[number]) => {
    let score = 0;
    if (item.category === product.category) score += 2;
    if (item.segment === product.segment) score += 1;
    return score;
  };

  const recommendations = visibleCatalog
    .sort((left, right) => scoreRecommendation(right) - scoreRecommendation(left))
    .slice(0, 3)
    .map((item) => {
      const category = item.category ?? 'Autoral';
      const segment = item.segment ?? 'Customizada';

      return {
        id: item.catalogItemId,
        name: item.name,
        price: getCatalogDisplayPrice(item),
        image: item.image,
        href: campaignContext
          ? `/product/${item.catalogItemId}?campaignId=${campaignContext.campaignId}`
          : `/product/${item.catalogItemId}`,
        bundleHint:
          category === product.category
            ? `Continua a leitura da categoria ${product.category.toLowerCase()}.`
            : segment === product.segment
              ? `Segue a mesma linha ${product.segment.toLowerCase()} do produto atual.`
              : 'Amplia a coleção com outra leitura da UseRuah.',
      };
    });

  return {
    kind: 'ready',
    product,
    jsonLd: buildProductJsonLd(product),
    recommendations,
    campaignContext,
  };
}
