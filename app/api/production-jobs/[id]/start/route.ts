import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canAccessProductionWorkspace, canMutateProductionOrder, getActorFromRequest } from '@/lib/access-control';
import { getOrder, updateOrderStatus } from '@/lib/order-store';
import { getProductionJobById, updateProductionJobStatus } from '@/lib/production-store';
import { dispatchProductionToSupplier } from '@/lib/supplier-production-dispatch';
import { toSupplierDispatchSummary } from '@/lib/supplier-dispatch-view';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canAccessProductionWorkspace(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const job = await getProductionJobById(id);
  if (!job) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const order = await getOrder(job.orderId);
  if (!order) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (!canMutateProductionOrder(order, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (job.status !== 'queued') {
    return NextResponse.json({ error: 'invalid_transition' }, { status: 409 });
  }

  if (order.status !== 'paid') {
    return NextResponse.json({ error: 'invalid_transition' }, { status: 409 });
  }

  const dispatchResult = await dispatchProductionToSupplier({ job, order });
  if (!dispatchResult.ok && dispatchResult.blocking) {
    return NextResponse.json(
      {
        error: 'supplier_dispatch_failed',
        dispatch: toSupplierDispatchSummary(dispatchResult.dispatch),
      },
      { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const updatedJob = await updateProductionJobStatus(job.productionJobId, 'in_progress');
  if (!updatedJob) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const updatedOrder = await updateOrderStatus(order.orderId, 'in_production');
  if (!updatedOrder) {
    return NextResponse.json({ error: 'order_not_found' }, { status: 404 });
  }

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'production.started',
    entity_type: 'ProductionJob',
    entity_id: updatedJob.productionJobId,
    previous_status: job.status,
    new_status: updatedJob.status,
    reason: 'manual_start',
  });

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'order.in_production',
    entity_type: 'Order',
    entity_id: updatedOrder.orderId,
    previous_status: order.status,
    new_status: updatedOrder.status,
    reason: 'production_started',
  });

  return NextResponse.json({
    ok: true,
    job: updatedJob,
    order: { orderId: updatedOrder.orderId, status: updatedOrder.status },
    dispatch: toSupplierDispatchSummary(dispatchResult.dispatch),
  }, { headers: PRIVATE_NO_STORE_HEADERS });
}
