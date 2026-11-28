import 'server-only';

import { listCampaignCatalogItemIds } from '@/lib/campaign-product-store';
import { getCampaign } from '@/lib/campaign-store';
import { listCatalogItems } from '@/lib/catalog-item-store';
import {
  createPublicCampaignDetailReader,
  type PublicCampaignDetail,
} from '@/lib/public-campaign-detail';

export type {
  PublicCampaignDetail,
  PublicCampaignProduct,
  PublicCampaignState,
  PublicCampaignStorefront,
  PublicCampaignSummary,
} from '@/lib/public-campaign-detail';

const readPublicCampaignDetail = createPublicCampaignDetailReader({
  getCampaign,
  listCampaignCatalogItemIds,
  listCatalogItems,
});

export async function getPublicCampaignDetail(campaignId: string): Promise<PublicCampaignDetail> {
  return readPublicCampaignDetail(campaignId);
}
