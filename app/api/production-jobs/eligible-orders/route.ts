import { NextResponse } from 'next/server';
import { getActorFromRequest, hasGlobalProductionScope } from '@/lib/access-control';
import { listOrders } from '@/lib/order-store';
import { getProductionJobByOrderId } from '@/lib/production-store';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!hasGlobalProductionScope(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const paidOrders = (await listOrders()).filter((order) => order.status === 'paid');
  const eligibleOrders = await Promise.all(
    paidOrders.map(async (order) => {
      const job = await getProductionJobByOrderId(order.orderId);
      return job
        ? null
        : { orderId: order.orderId, createdAt: order.createdAt, itemCount: order.items.length };
    })
  );

  return NextResponse.json(
    { ok: true, orders: eligibleOrders.filter((order) => order !== null) },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
