import { NextResponse } from 'next/server';
import { getShipmentByOrderId } from '@/lib/shipment-store';
import { canReadOrderForActor, getActorFromRequest } from '@/lib/access-control';
import { getOrder } from '@/lib/order-store';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (actor.actorRole !== 'platform_admin' && actor.actorRole !== 'customer' && actor.actorRole !== 'supplier') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { orderId } = await context.params;
  const order = await getOrder(orderId);
  if (!order) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  if (!canReadOrderForActor(order, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (actor.actorRole === 'supplier' && new Set(order.items.map((item) => item.supplierId)).size !== 1) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const shipment = await getShipmentByOrderId(orderId);
  if (!shipment) {
    return NextResponse.json({ ok: true, orderId, shipment: null }, { headers: PRIVATE_NO_STORE_HEADERS });
  }
  return NextResponse.json(
    {
      ok: true,
      orderId,
      trackingCode: shipment.trackingCode,
      carrier: shipment.carrier,
      createdAt: shipment.createdAt,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
