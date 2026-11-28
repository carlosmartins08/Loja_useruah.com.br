import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest } from '@/lib/access-control';
import { getArtwork } from '@/lib/artwork-store';
import { getCatalogItem, publishCatalogItem, validateCatalogItemBusinessRules } from '@/lib/catalog-item-store';
import { getLatestImpactReviewByEntity, getPendingImpactReviewByEntity } from '@/lib/impact-review-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCatalogItemPublishHandler } from '@/lib/catalog-item-publish-handler';

export const POST = createCatalogItemPublishHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  canManageCatalog,
  readJsonRequest,
  jsonRequestErrorResponse,
  getPendingImpactReviewByEntity,
  getLatestImpactReviewByEntity,
  getCatalogItem,
  getArtwork,
  validateCatalogItemBusinessRules,
  publishCatalogItem,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
