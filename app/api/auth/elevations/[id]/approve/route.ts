import { NextResponse } from 'next/server';
import { getActorFromRequest } from '@/lib/access-control';
import { appendAuditLog } from '@/lib/audit-log-store';
import { appendDecisionLog } from '@/lib/decision-log-store';
import { approvePrivilegeElevation } from '@/lib/privilege-elevation-store';
import { canManageFinancialOperations } from '@/lib/role-matrix/permission-matrix';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import {
  isPrivilegeElevationDecisionPayload,
  PRIVILEGE_ELEVATION_DECISION_BODY_MAX_BYTES,
} from '@/lib/privilege-elevation-contract';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  const actor = getActorFromRequest(request);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!canManageFinancialOperations(actor.actorRole) && actor.actorRole !== 'platform_admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await readJsonRequest(request, PRIVILEGE_ELEVATION_DECISION_BODY_MAX_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isPrivilegeElevationDecisionPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const { id } = await context.params;
  const result = approvePrivilegeElevation(id, { actorId: actor.actorId });
  if (result.kind === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (result.kind === 'invalid_transition') {
    return NextResponse.json({ error: 'invalid_transition', detail: result.current.status }, { status: 409 });
  }

  appendDecisionLog({
    elevation_id: result.elevation.id,
    decision: 'approved',
    decided_by: actor.actorId,
    decided_role: actor.actorRole,
    rationale: payload.rationale.trim(),
  });
  appendAuditLog({
    actor_id: actor.actorId,
    actor_role: actor.actorRole,
    action: 'privilege_elevation.approved',
    entity_type: 'PrivilegeElevation',
    entity_id: result.elevation.id,
    reason: payload.rationale.trim(),
  });

  return NextResponse.json({ ok: true, elevation: result.elevation });
}

