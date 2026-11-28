import { NextResponse } from 'next/server';
import { canReadOrderForActor, getActorFromRequest, isOrderExclusivelyOwnedBySupplier } from '@/lib/access-control';
import { buildOrderOperationalView } from '@/lib/order-operational-view';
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
  const isSupplierActor = actor.actorRole === 'supplier';
  const view = await buildOrderOperationalView(
    orderId,
    isSupplierActor ? { includePayment: false, includeAudit: false } : undefined
  );
  if (!view) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  if (!canReadOrderForActor(view.order, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  if (isSupplierActor) {
    const hasSingleSupplierOwnership = isOrderExclusivelyOwnedBySupplier(view.order, actor.actorId);
    return NextResponse.json({
      ok: true,
      orderId: view.order.orderId,
      status: hasSingleSupplierOwnership ? view.order.status : null,
      productionStatus: hasSingleSupplierOwnership ? view.production?.status ?? null : null,
      shipmentStatus: hasSingleSupplierOwnership
        ? view.shipment?.status === 'created'
          ? 'shipped'
          : view.shipment?.status ?? null
        : null,
      hasSingleSupplierOwnership,
      items: view.order.items
        .filter((item) => item.supplierId === actor.actorId)
        .map((item) => ({
          orderItemId: item.orderItemId,
          catalogItemId: item.catalogItemId,
          productName: item.productName,
          productImage: item.productImage,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
        })),
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  }

  return NextResponse.json({
    ok: true,
    orderId: view.order.orderId,
    status: view.order.status,
    paymentStatus: view.payment?.status ?? null,
    productionStatus: view.production?.status ?? null,
    items: view.order.items.map((item) => ({
      orderItemId: item.orderItemId,
      catalogItemId: item.catalogItemId,
      productName: item.productName,
      productImage: item.productImage,
      variantId: item.variantId,
      variantLabel: item.variantLabel,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      priceCompositionVersion: item.priceCompositionVersion ?? null,
      movementMarkup: item.movementMarkup ?? null,
      snapshotVersion: item.snapshotVersion,
    })),
    shipment: view.shipment
      ? {
          trackingCode: view.shipment.trackingCode,
          carrier: view.shipment.carrier,
          status: view.shipment.status === 'created' ? 'shipped' : view.shipment.status,
        }
      : null,
    timeline: view.timeline,
  }, { headers: PRIVATE_NO_STORE_HEADERS });
}
