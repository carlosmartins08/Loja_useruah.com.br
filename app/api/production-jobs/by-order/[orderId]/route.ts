import { NextResponse } from 'next/server';
import { getProductionJobByOrderId } from '@/lib/production-store';
import { getOrder } from '@/lib/order-store';
import { getSupplierDispatchByProductionJobId } from '@/lib/supplier-dispatch-store';
import { canAccessProductionWorkspace, canReadProductionOrder, getActorFromRequest } from '@/lib/access-control';
import { toSupplierDispatchSummary } from '@/lib/supplier-dispatch-view';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canAccessProductionWorkspace(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { orderId } = await context.params;
  const order = await getOrder(orderId);
  if (!order) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (!canReadProductionOrder(order, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const job = await getProductionJobByOrderId(orderId);
  if (!job) {
    return NextResponse.json({ ok: true, job: null }, { headers: PRIVATE_NO_STORE_HEADERS });
  }
  const dispatch = toSupplierDispatchSummary(getSupplierDispatchByProductionJobId(job.productionJobId));
  const operationalContext = {
    supplierIds: Array.from(new Set(order.items.map((item) => item.supplierId))),
    shippingAddress: order.items[0]?.shippingAddress ?? null,
    items: order.items.map((item) => ({
      orderItemId: item.orderItemId,
      catalogItemId: item.catalogItemId,
      variantId: item.variantId,
      quantity: item.quantity,
      supplierId: item.supplierId,
    })),
  };
  return NextResponse.json({ ok: true, job, operationalContext, dispatch }, { headers: PRIVATE_NO_STORE_HEADERS });
}
