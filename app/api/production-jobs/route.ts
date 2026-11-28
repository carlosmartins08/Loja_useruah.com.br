import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import {
  canAccessProductionWorkspace,
  canMutateProductionOrder,
  canReadProductionOrder,
  getActorFromRequest,
} from '@/lib/access-control';
import { getOrder } from '@/lib/order-store';
import { createQueuedProductionJob, listProductionJobs } from '@/lib/production-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';

const MAX_PRODUCTION_JOB_BODY_BYTES = 16 * 1024;

interface CreateProductionJobPayload {
  orderId: string;
}

function isValidPayload(payload: unknown): payload is CreateProductionJobPayload {
  if (!payload || typeof payload !== 'object') return false;
  const obj = payload as Record<string, unknown>;
  return typeof obj.orderId === 'string' && obj.orderId.trim().length > 0;
}

export async function GET(request: Request) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canAccessProductionWorkspace(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const jobs = await listProductionJobs();
  const scopedJobs = (
    await Promise.all(
      jobs.map(async (job) => {
        const order = await getOrder(job.orderId);
        if (!order) return null;
        return canReadProductionOrder(order, actor) ? job : null;
      })
    )
  ).filter((job): job is Awaited<ReturnType<typeof listProductionJobs>>[number] => Boolean(job));

  return NextResponse.json({ ok: true, jobs: scopedJobs }, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canAccessProductionWorkspace(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await readJsonRequest(request, MAX_PRODUCTION_JOB_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const order = await getOrder(payload.orderId);
  if (!order) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (!canMutateProductionOrder(order, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (order.status !== 'paid') {
    return NextResponse.json({ error: 'invalid_transition' }, { status: 409 });
  }

  const result = await createQueuedProductionJob(order.orderId);
  if (result.created) {
    appendAuditLog({
      actor_id: actor?.actorId ?? 'unknown',
      actor_role: actor?.actorRole ?? 'unknown',
      action: 'production.created',
      entity_type: 'ProductionJob',
      entity_id: result.job.productionJobId,
      previous_status: 'none',
      new_status: result.job.status,
      reason: `order:${order.orderId}`,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      job: result.job,
      created: result.created,
    },
    { status: result.created ? 201 : 200, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
