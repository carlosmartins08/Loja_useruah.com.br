import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { decodeSessionToken } from '@/lib/session-token';
import { normalizeAuthSession } from '@/lib/auth-session';
import type { RegistrationPersona } from '@/lib/registration-persona';
import { getRegistrationByUserId, upsertRegistration } from '@/lib/registration-store';
import { hasAcceptedTerms, registerTermsAcceptance } from '@/lib/terms-acceptance-store';
import { normalizeTermVersion, PERSONA_ROLE, PERSONA_TERM, resolveRegistrationStatus } from '@/lib/registration-flow';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canonicalizeRegistrationDraft, isValidRegistrationUpdatePayload, MAX_REGISTRATION_BODY_BYTES, REGISTRATION_DRAFT_TEXT_FIELDS } from '@/lib/registration-contract';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { isTermPublished } from '@/lib/term-publication';

function mapEntityType(persona: RegistrationPersona): 'consumer' | 'industry' | 'artist' {
  if (persona === 'ALMA') return 'consumer';
  if (persona === 'FAROL') return 'industry';
  return 'artist';
}

function projectRegistrationDraft(metadata: Record<string, unknown>) {
  const projected: Record<string, string | boolean> = {};
  for (const field of REGISTRATION_DRAFT_TEXT_FIELDS) {
    if (typeof metadata[field] === 'string') projected[field] = metadata[field] as string;
  }
  if (typeof metadata.termsAccepted === 'boolean') projected.termsAccepted = metadata.termsAccepted;
  return projected;
}

export async function GET() {
  const store = await cookies();
  const rawToken = store.get('ruah_session')?.value;
  const session = normalizeAuthSession(decodeSessionToken(rawToken));
  if (!session) {
    return NextResponse.json({ ok: true, authenticated: false, registration: null }, { headers: PRIVATE_NO_STORE_HEADERS });
  }

  const registration = await getRegistrationByUserId(session.userId);
  return NextResponse.json(
    {
      ok: true,
      authenticated: true,
      registration: registration
        ? {
            registrationId: registration.registrationId,
            role: registration.role,
            persona: registration.persona,
            status: registration.status,
            fullName: registration.fullName,
            email: registration.email,
            metadata: projectRegistrationDraft(registration.metadata),
            createdAt: registration.createdAt,
            updatedAt: registration.updatedAt,
          }
        : null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function PATCH(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const store = await cookies();
  const rawToken = store.get('ruah_session')?.value;
  const session = normalizeAuthSession(decodeSessionToken(rawToken));
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await readJsonRequest(request, MAX_REGISTRATION_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidRegistrationUpdatePayload(payload)) return NextResponse.json({ error: 'validation_error' }, { status: 422 });

  const role = PERSONA_ROLE[payload.persona];
  if (session.activeRole !== role) {
    return NextResponse.json({ error: 'forbidden_role_context' }, { status: 403 });
  }

  const status = resolveRegistrationStatus({ ...payload, authenticatedAccount: true });
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (normalizedEmail !== session.userEmail.trim().toLowerCase()) {
    return NextResponse.json({ error: 'email_change_requires_verification' }, { status: 409 });
  }
  const previous = await getRegistrationByUserId(session.userId);
  const registration = await upsertRegistration({
    userId: session.userId,
    role,
    persona: payload.persona,
    status,
    fullName: payload.fullName.trim(),
    email: normalizedEmail,
    metadata: canonicalizeRegistrationDraft(payload.draft, payload.termsAccepted),
  });

  if (payload.termsAccepted) {
    const termType = PERSONA_TERM[payload.persona];
    if (isTermPublished(termType)) {
      const termVersion = normalizeTermVersion(termType);
      const alreadyAccepted = await hasAcceptedTerms({
        userId: session.userId,
        termType,
        termVersion,
      });
      if (!alreadyAccepted) {
        await registerTermsAcceptance({
          userId: session.userId,
          entityType: mapEntityType(payload.persona),
          entityId: session.userId,
          termType,
          termVersion,
          ipAddress: request.headers.get('x-forwarded-for') ?? undefined,
          userAgent: request.headers.get('user-agent') ?? undefined,
        });
      }
    }
  }

  if (!previous || previous.status !== registration.status) {
    appendAuditLog({
      actor_id: session.userId,
      actor_role: session.activeRole,
      action: 'auth.registration.updated',
      entity_type: 'registration',
      entity_id: session.userId,
      previous_status: previous?.status ?? 'none',
      new_status: registration.status,
      reason: `persona_${payload.persona.toLowerCase()}`,
    });
  }

  return NextResponse.json({
    ok: true,
    registration: {
      registrationId: registration.registrationId,
      role: registration.role,
      persona: registration.persona,
      status: registration.status,
      updatedAt: registration.updatedAt,
    },
  });
}
