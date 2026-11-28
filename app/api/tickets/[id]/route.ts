import { NextResponse } from 'next/server';
import { canReadTicketByCustomerId, getActorFromRequest } from '@/lib/access-control';
import { getTicket } from '@/lib/ticket-store';
import { toTicketApiView } from '@/lib/ticket-api-view';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const ticket = await getTicket(id);
  if (!ticket || !canReadTicketByCustomerId(ticket.customerId, actor)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ticket: toTicketApiView(ticket, actor.actorRole) }, { headers: PRIVATE_NO_STORE_HEADERS });
}
