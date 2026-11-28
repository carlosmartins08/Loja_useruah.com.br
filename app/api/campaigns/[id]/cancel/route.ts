import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { updateCampaignStatus } from '@/lib/campaign-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCampaignCancelHandler } from '@/lib/campaign-cancel-pause-handlers';

export const POST = createCampaignCancelHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  readJsonRequest,
  jsonRequestErrorResponse,
  updateCampaignStatus,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
