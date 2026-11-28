import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest } from '@/lib/access-control';
import { getCatalogItem, reopenCatalogItem } from '@/lib/catalog-item-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createCatalogItemReopenHandler } from '@/lib/catalog-item-reopen-handler';

export const POST = createCatalogItemReopenHandler({
  sameOriginMutationErrorResponse,
  getActor: getActorFromRequest,
  canManageCatalog,
  readJsonRequest,
  jsonRequestErrorResponse,
  getCatalogItem,
  reopenCatalogItem,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
