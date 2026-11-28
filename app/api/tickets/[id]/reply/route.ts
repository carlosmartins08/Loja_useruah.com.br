import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canReadTicketByCustomerId, getActorFromRequest } from '@/lib/access-control';
import { appendTicketReply, getTicket } from '@/lib/ticket-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { toTicketApiView } from '@/lib/ticket-api-view';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { createTicketReplyHandler } from '@/lib/ticket-reply-handler';

export const POST = createTicketReplyHandler({
  sameOriginMutationErrorResponse, getActor: getActorFromRequest, canReadTicketByCustomerId,
  getTicket, readJsonRequest, jsonRequestErrorResponse, appendTicketReply, appendAuditLog, toTicketApiView,
  json: (body, init) => NextResponse.json(body, init), privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});
