import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageAffiliateLinksActor, getActorFromRequest, isActorRole } from '@/lib/access-control';
import { createAffiliateLinkStatusHandler } from '@/lib/affiliate-link-status-handler';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { getReferralLinkById, updateReferralLinkStatus } from '@/lib/referral-store';

export const POST = createAffiliateLinkStatusHandler({
  sameOriginMutationErrorResponse,
  getActorFromRequest,
  canManageAffiliateLinksActor,
  isActorRole,
  getReferralLinkById,
  updateReferralLinkStatus,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
}, { from: 'paused', to: 'active', action: 'referral_link_activated' });
