import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { canModerateCampaigns } from '@/lib/role-matrix/permission-matrix';
import { campaignStatusSuccessPayload } from '@/lib/campaign-status-response';
import { getLatestImpactReviewByEntity, getPendingImpactReviewByEntity } from '@/lib/impact-review-store';
import { getCampaign, updateCampaignStatus } from '@/lib/campaign-store';
import { getCatalogItem } from '@/lib/catalog-item-store';
import { listCampaignProducts } from '@/lib/campaign-product-store';
import {
  createCampaignProductRequirementGuard,
  createCampaignProductReadinessReader,
  isCampaignActivationStatus,
} from '@/lib/campaign-product-readiness';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCampaignApproveHandler } from '@/lib/campaign-approve-submit-handlers';

const getCampaignProductReadiness = createCampaignProductReadinessReader({ listCampaignProducts, getCatalogItem });
const requirePublishedCampaignProduct = createCampaignProductRequirementGuard({
  getPublishedProductCount: async (campaignId) => (await getCampaignProductReadiness(campaignId)).publishedProductCount,
  json: (body, init) => NextResponse.json(body, init),
});

export const POST = createCampaignApproveHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  canModerateCampaigns,
  getCampaign,
  isCampaignActivationStatus,
  getPendingImpactReviewByEntity,
  getLatestImpactReviewByEntity,
  requirePublishedCampaignProduct,
  updateCampaignStatus,
  appendAuditLog,
  campaignStatusSuccessPayload,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
