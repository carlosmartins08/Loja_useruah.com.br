import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { canModerateCampaigns } from '@/lib/role-matrix/permission-matrix';
import { campaignStatusSuccessPayload } from '@/lib/campaign-status-response';
import { updateCampaignStatus } from '@/lib/campaign-store';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCampaignPauseHandler } from '@/lib/campaign-cancel-pause-handlers';

export const POST = createCampaignPauseHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  canModerateCampaigns,
  updateCampaignStatus,
  appendAuditLog,
  campaignStatusSuccessPayload,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
