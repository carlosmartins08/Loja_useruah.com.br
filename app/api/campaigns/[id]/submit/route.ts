import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { canMutateOwnedCampaign } from '@/lib/campaign-access';
import { getCampaign, updateCampaignStatus } from '@/lib/campaign-store';
import { getCatalogItem } from '@/lib/catalog-item-store';
import { listCampaignProducts } from '@/lib/campaign-product-store';
import {
  createCampaignProductRequirementGuard,
  createCampaignProductReadinessReader,
} from '@/lib/campaign-product-readiness';
import { createImpactReview } from '@/lib/impact-review-store';
import { notifyImpactReviewEvent } from '@/lib/impact-notification-service';
import { registrationActionErrorResponse } from '@/lib/registration-action-requirements';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCampaignSubmitHandler } from '@/lib/campaign-approve-submit-handlers';

const getCampaignProductReadiness = createCampaignProductReadinessReader({ listCampaignProducts, getCatalogItem });
const requirePublishedCampaignProduct = createCampaignProductRequirementGuard({
  getPublishedProductCount: async (campaignId) => (await getCampaignProductReadiness(campaignId)).publishedProductCount,
  json: (body, init) => NextResponse.json(body, init),
});

export const POST = createCampaignSubmitHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  getCampaign,
  canMutateOwnedCampaign,
  registrationActionErrorResponse,
  requirePublishedCampaignProduct,
  updateCampaignStatus,
  createImpactReview,
  notifyImpactReviewEvent,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
