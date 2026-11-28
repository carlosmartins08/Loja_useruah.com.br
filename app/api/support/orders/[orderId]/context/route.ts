import { NextResponse } from 'next/server';
import { canAccessSupportContext, getActorFromRequest } from '@/lib/access-control';
import { buildOrderOperationalView } from '@/lib/order-operational-view';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canAccessSupportContext(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { orderId } = await context.params;
  const view = await buildOrderOperationalView(orderId, {
    includeTickets: true,
    includePayment: false,
    includeAudit: false,
  });
  if (!view) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  return NextResponse.json(
    {
      ok: true,
      order: {
        id: view.order.orderId,
        status: view.order.status,
      },
      production: view.production
        ? {
            status: view.production.status,
          }
        : null,
      shipment: view.shipment
        ? {
            status: view.shipment.status === 'created' ? 'shipped' : view.shipment.status,
            trackingCode: view.shipment.trackingCode,
            carrier: view.shipment.carrier,
          }
        : null,
      tickets: view.tickets.map((ticket) => ({
        ticketId: ticket.ticketId,
        subject: ticket.subject,
        status: ticket.status,
        messages: ticket.messages.map((message) => ({
          at: message.createdAt,
          actorRole: message.actorRole,
          message: message.message,
        })),
      })),
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
