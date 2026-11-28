import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest } from '@/lib/access-control';
import { getCatalogItem, markCatalogItemReady } from '@/lib/catalog-item-store';
import { getLatestImpactReviewByEntity, getPendingImpactReviewByEntity } from '@/lib/impact-review-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCatalogItemReadyHandler } from '@/lib/catalog-item-ready-handler';

export const POST = createCatalogItemReadyHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  canManageCatalog,
  readJsonRequest,
  jsonRequestErrorResponse,
  getCatalogItem,
  getPendingImpactReviewByEntity,
  getLatestImpactReviewByEntity,
  markCatalogItemReady,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
