import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canReviewArtwork, getActorFromRequest } from '@/lib/access-control';
import { startArtworkReview } from '@/lib/artwork-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createArtworkReviewHandler } from '@/lib/artwork-review-handler';

export const POST = createArtworkReviewHandler({
  action: 'start-review', sameOriginMutationErrorResponse, getActor: getActorFromRequest, canReviewArtwork,
  readJsonRequest, jsonRequestErrorResponse,
  startArtworkReview, appendAuditLog,
  json: (body, init) => NextResponse.json(body, init), privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
