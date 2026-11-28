import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { canModerateCampaigns } from '@/lib/role-matrix/permission-matrix';
import { getCampaign, updateCampaignStatus } from '@/lib/campaign-store';
import { getPendingImpactReviewByEntity } from '@/lib/impact-review-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCampaignRejectHandler } from '@/lib/campaign-reject-handler';
import { campaignStatusSuccessPayload } from '@/lib/campaign-status-response';

export const POST = createCampaignRejectHandler({
  sameOriginMutationErrorResponse, getActor: getActorFromRequest, canModerateCampaigns,
  readJsonRequest, jsonRequestErrorResponse, getCampaign, getPendingImpactReviewByEntity, updateCampaignStatus,
  appendAuditLog, campaignStatusSuccessPayload, json: (body, init) => NextResponse.json(body, init), privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
