import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { createArtwork, listArtworks } from '@/lib/artwork-store';
import { canCreateArtwork, canReviewArtwork, getActorFromRequest } from '@/lib/access-control';
import { registrationActionErrorResponse } from '@/lib/registration-action-requirements';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createArtworkPostHandler } from '@/lib/artwork-post-handler';
import { createArtworkListHandler } from '@/lib/artwork-list-handler';
import { isTermPublished } from '@/lib/term-publication';

export const GET = createArtworkListHandler({
  getActor: getActorFromRequest,
  canReviewArtwork,
  listArtworks,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});

const postArtwork = createArtworkPostHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  isArtistTermPublished: () => isTermPublished('artist_base'),
  canCreateArtwork,
  registrationActionErrorResponse,
  readJsonRequest,
  jsonRequestErrorResponse,
  createArtwork,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});

export async function POST(request: Request) {
  return postArtwork(request);
}
