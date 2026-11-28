import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest, isRbacActive } from '@/lib/access-control';
import { getRegistrationByUserId, patchRegistrationMetadata, setRegistrationStatus } from '@/lib/registration-store';
import { evaluateRequiredFieldsCompletion, type RegistrationStatus } from '@/lib/role-matrix/registration-matrix';
import { canManageRegistrationStatus, canSendRegistrationReminder } from '@/lib/role-matrix/permission-matrix';
import { validateTermsAcceptance } from '@/lib/terms-enforcement';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { createAdminRegistrationActionSuccessResponse } from '@/lib/admin-api/registration-action-response';

const MAX_REGISTRATION_ACTION_BODY_BYTES = 16 * 1024;
const MAX_REGISTRATION_ACTION_REASON_LENGTH = 4000;

interface ActionPayload {
  action: 'record_reminder' | 'set_status';
  reason: string;
  status?: RegistrationStatus;
}

function isAllowedStatus(value: unknown): value is RegistrationStatus {
  return (
    value === 'empty' ||
    value === 'draft' ||
    value === 'incomplete' ||
    value === 'pending_review' ||
    value === 'approved' ||
    value === 'active' ||
    value === 'paused' ||
    value === 'blocked'
  );
}

function isValidPayload(payload: unknown): payload is ActionPayload {
  if (!payload || typeof payload !== 'object') return false;
  const body = payload as Record<string, unknown>;
  if (body.action !== 'record_reminder' && body.action !== 'set_status') return false;
  if (
    typeof body.reason !== 'string' ||
    body.reason.trim().length < 5 ||
    body.reason.length > MAX_REGISTRATION_ACTION_REASON_LENGTH
  ) return false;
  if (body.action === 'set_status' && !isAllowedStatus(body.status)) return false;
  return true;
}

export async function handleAdminRegistrationActionsPatch(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const actor = getActorFromRequest(request);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await readJsonRequest(request, MAX_REGISTRATION_ACTION_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const { userId } = await context.params;
  if (!userId || userId.trim().length === 0) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  if (payload.action === 'record_reminder') {
    if (isRbacActive() && !canSendRegistrationReminder(actor.actorRole)) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }
    if (actor.actorRole === 'support_agent') {
      const registration = await getRegistrationByUserId(userId);
      if (!registration) return NextResponse.json({ error: 'not_found' }, { status: 404 });
      if (registration.role !== 'customer') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }
    const result = await patchRegistrationMetadata({
      userId,
      patch: {
        lastReminderAt: new Date().toISOString(),
        lastReminderReason: payload.reason.trim(),
        lastReminderBy: actor.actorId,
        lastActionAt: new Date().toISOString(),
        lastActionBy: actor.actorId,
        lastActionType: 'record_reminder',
        lastActionReason: payload.reason.trim(),
      },
    });
    if (result.kind === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
    appendAuditLog({
      actor_id: actor.actorId,
      actor_role: actor.actorRole,
      action: 'auth.registration.reminder_recorded',
      entity_type: 'registration',
      entity_id: userId,
      previous_status: result.previous.status,
      new_status: result.registration.status,
      reason: payload.reason.trim(),
    });
    return createAdminRegistrationActionSuccessResponse();
  }

  if (isRbacActive() && !canManageRegistrationStatus(actor.actorRole)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (payload.action === 'set_status' && (payload.status === 'approved' || payload.status === 'active')) {
    const registration = await getRegistrationByUserId(userId);
    if (!registration) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const termType = registration.role === 'artist'
      ? 'artist_base'
      : registration.role === 'community_manager'
        ? 'industry_base'
        : registration.role === 'customer'
          ? 'consumer_base'
          : null;
    let currentTermsAccepted = false;
    if (termType) {
      try {
        currentTermsAccepted = await validateTermsAcceptance({ userId, termType });
      } catch {
        return NextResponse.json({ error: 'registration_validation_unavailable' }, { status: 503 });
      }
      if (!currentTermsAccepted) {
        return NextResponse.json(
          { error: 'validation_error', detail: 'terms_not_accepted', missingFields: ['termsAccepted'] },
          { status: 422 }
        );
      }
    }
    const source = {
      ...registration.metadata,
      name: registration.fullName,
      email: registration.email,
      termsAccepted: termType ? currentTermsAccepted : registration.metadata.termsAccepted,
    };
    const completion = evaluateRequiredFieldsCompletion(registration.role, source);
    if (!completion.complete) {
      return NextResponse.json(
        { error: 'validation_error', detail: 'registration_matrix_incomplete', missingFields: completion.missing },
        { status: 422 }
      );
    }
  }
  const result = await setRegistrationStatus({ userId, status: payload.status! });
  if (result.kind === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const patched = await patchRegistrationMetadata({
    userId,
    patch: {
      lastActionAt: new Date().toISOString(),
      lastActionBy: actor.actorId,
      lastActionType: 'set_status',
      lastActionReason: payload.reason.trim(),
    },
  });
  if (patched.kind === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  appendAuditLog({
    actor_id: actor.actorId,
    actor_role: actor.actorRole,
    action: 'auth.registration.status_changed',
    entity_type: 'registration',
    entity_id: userId,
    previous_status: result.previous.status,
    new_status: result.registration.status,
    reason: payload.reason.trim(),
  });
  return createAdminRegistrationActionSuccessResponse();
}
