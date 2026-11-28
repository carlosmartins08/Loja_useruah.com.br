import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { TicketRecord } from '@/lib/ticket-store';
import type { JsonRequestBody } from '@/lib/json-request';

interface ReplyPayload { message: string }

export interface TicketReplyHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canReadTicketByCustomerId(customerId: string, actor: AccessActor): boolean;
  getTicket(ticketId: string): Promise<TicketRecord | null>;
  readJsonRequest(request: Request, maxBytes: number): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  appendTicketReply(input: { ticketId: string; actorId: string; actorRole: string; message: string }): Promise<TicketRecord | null>;
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  toTicketApiView(ticket: TicketRecord, viewerRole: AccessActor['actorRole']): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

const MAX_TICKET_REPLY_BODY_BYTES = 16 * 1024;

function parseReplyPayload(value: unknown): ReplyPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  return typeof body.message === 'string' && body.message.trim().length > 0
    ? { message: body.message }
    : null;
}

function withPrivateNoStore(response: Response, headersInit: HeadersInit) {
  const headers = new Headers(response.headers);
  new Headers(headersInit).forEach((value, key) => headers.set(key, value));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function createTicketReplyHandler(deps: TicketReplyHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return withPrivateNoStore(csrfError, deps.privateNoStoreHeaders);

    const actor = deps.getActor(request);
    if (!actor) return deps.json({ error: 'unauthorized' }, { status: 401, headers: deps.privateNoStoreHeaders });

    try {
      const { id } = await context.params;
      const current = await deps.getTicket(id);
      if (!current || !deps.canReadTicketByCustomerId(current.customerId, actor)) {
        return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      }

      const body = await deps.readJsonRequest(request, MAX_TICKET_REPLY_BODY_BYTES);
      if (!body.ok) {
        const failure = deps.jsonRequestErrorResponse(body.reason);
        return deps.json({ error: failure.error }, { status: failure.status, headers: deps.privateNoStoreHeaders });
      }
      const payload = parseReplyPayload(body.value);
      if (!payload) return deps.json({ error: 'validation_error' }, { status: 422, headers: deps.privateNoStoreHeaders });

      const ticket = await deps.appendTicketReply({
        ticketId: id,
        actorId: actor.actorId,
        actorRole: actor.actorRole,
        message: payload.message,
      });
      if (!ticket) return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });

      const action = actor.actorRole === 'customer' ? 'ticket.reply_by_customer' : 'ticket.reply_by_support';
      deps.appendAuditLog({
        actor_id: actor.actorId,
        actor_role: actor.actorRole,
        action,
        entity_type: 'Ticket',
        entity_id: ticket.ticketId,
        previous_status: current.status,
        new_status: ticket.status,
        reason: `order:${ticket.orderId}`,
      });

      return deps.json({ ok: true, ticket: deps.toTicketApiView(ticket, actor.actorRole) }, { headers: deps.privateNoStoreHeaders });
    } catch {
      // A write may already have appended the message before an audit failure; this does not imply rollback.
      return deps.json({ error: 'ticket_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
