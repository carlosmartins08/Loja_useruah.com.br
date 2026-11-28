import type { CampaignRecord } from '@/lib/campaign-store';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import { isCampaignPubliclyAvailable } from '@/lib/campaign-availability';
import { getCatalogDisplayPrice } from '@/lib/catalog-presentation';
import type { CatalogCategory, CatalogSegment } from '@/lib/catalog-taxonomy';

export type PublicCampaignState = 'active' | 'inactive' | 'not_found';

export interface PublicCampaignSummary {
  campaignId: string;
  name: string;
  description: string;
  progressivePriceRule: string;
  startsAt?: string;
  endsAt?: string;
}

export interface PublicCampaignStorefront {
  href: string;
  isActive: boolean;
  publishedProductCount: number;
}

export interface PublicCampaignProduct {
  catalogItemId: string;
  name: string;
  image: string;
  price: number;
  category: CatalogCategory;
  segment: CatalogSegment;
  href: string;
}

export type PublicCampaignDetail =
  | { state: 'not_found'; message: string }
  | { state: 'inactive'; message: string }
  | {
      state: 'active';
      message: string;
      campaign: PublicCampaignSummary;
      storefront: PublicCampaignStorefront;
      products: PublicCampaignProduct[];
    };

export interface PublicCampaignDetailDependencies {
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  listCampaignCatalogItemIds(campaignId: string): Promise<string[]>;
  listCatalogItems(filter: { publicationStatus: 'published' }): Promise<CatalogItemRecord[]>;
}

function toPublicCampaignProduct(item: CatalogItemRecord, campaignId: string): PublicCampaignProduct {
  return {
    catalogItemId: item.catalogItemId,
    name: item.name,
    image: item.image,
    price: getCatalogDisplayPrice(item),
    category: item.category ?? 'Autoral',
    segment: item.segment ?? 'Customizada',
    href: `/product/${item.catalogItemId}?campaignId=${encodeURIComponent(campaignId)}`,
  };
}

export function createPublicCampaignDetailReader(deps: PublicCampaignDetailDependencies) {
  return async function getPublicCampaignDetail(campaignId: string): Promise<PublicCampaignDetail> {
    const normalizedCampaignId = campaignId.trim();
    const storefrontHref = `/c/${encodeURIComponent(normalizedCampaignId)}/shop`;
    const campaign = await deps.getCampaign(normalizedCampaignId);

    if (!campaign) {
      return {
        state: 'not_found',
        message: 'Campanha não encontrada.',
      };
    }

    if (!isCampaignPubliclyAvailable(campaign)) {
      return {
        state: 'inactive',
        message: 'Esta vitrine está indisponível no momento.',
      };
    }

    const publicCampaign: PublicCampaignSummary = {
      campaignId: campaign.campaignId,
      name: campaign.name,
      description: campaign.description,
      progressivePriceRule: campaign.progressivePriceRule,
      startsAt: campaign.startsAt,
      endsAt: campaign.endsAt,
    };

    const linkedCatalogItemIds = new Set(await deps.listCampaignCatalogItemIds(campaign.campaignId));
    const linkedPublishedProducts = (await deps.listCatalogItems({ publicationStatus: 'published' }))
      .filter((item) => linkedCatalogItemIds.has(item.catalogItemId))
      .map((item) => toPublicCampaignProduct(item, campaign.campaignId));

    return {
      state: 'active',
      message:
        linkedPublishedProducts.length > 0
          ? 'Campanha ativa com vitrine publicada.'
          : 'Campanha ativa sem vitrine publicada neste momento.',
      campaign: publicCampaign,
      storefront: {
        href: storefrontHref,
        isActive: true,
        publishedProductCount: linkedPublishedProducts.length,
      },
      products: linkedPublishedProducts,
    };
  };
}
