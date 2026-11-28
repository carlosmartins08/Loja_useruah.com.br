import { NextResponse } from 'next/server';
import { AUTH_SESSION_TTL_SECONDS, encodeSessionToken, shouldUseSecureSessionCookie } from '@/lib/session-token';
import { isUserRole, type AuthSession, type UserRole } from '@/lib/auth-session';
import { registerUser } from '@/lib/user-identity-store';
import { registerTermsAcceptance } from '@/lib/terms-acceptance-store';
import type { RegistrationPersona } from '@/lib/registration-persona';
import { upsertRegistration } from '@/lib/registration-store';
import {
  evaluateRegistrationCompleteness,
  PERSONA_ROLE,
  PERSONA_TERM,
  normalizeTermVersion,
  resolveRegistrationStatus,
} from '@/lib/registration-flow';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canonicalizeRegistrationDraft, isValidRegistrationPayload, MAX_REGISTRATION_BODY_BYTES } from '@/lib/registration-contract';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { isTermPublished } from '@/lib/term-publication';

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request, { requireOrigin: true });
  if (csrfError) return csrfError;
  const body = await readJsonRequest(request, MAX_REGISTRATION_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidRegistrationPayload(payload)) return NextResponse.json({ error: 'validation_error' }, { status: 422 });

  const personaRole = PERSONA_ROLE[payload.persona];
  if (!isUserRole(personaRole)) return NextResponse.json({ error: 'invalid_role' }, { status: 422 });

  const status = resolveRegistrationStatus(payload);
  const completeness = evaluateRegistrationCompleteness(payload);
  const normalizedEmail = payload.email.trim().toLowerCase();
  let registration;
  try {
    registration = await registerUser({
      email: normalizedEmail,
      password: payload.password,
      userName: payload.fullName.trim(),
      userRole: personaRole,
    });
  } catch {
    return NextResponse.json({ error: 'auth_persistence_unavailable' }, { status: 503 });
  }
  if (!registration.created) {
    return NextResponse.json({ error: 'email_already_exists' }, { status: 409 });
  }
  const user = registration.user;

  await upsertRegistration({
    userId: user.userId,
    role: personaRole,
    persona: payload.persona,
    status,
    fullName: payload.fullName.trim(),
    email: normalizedEmail,
    metadata: {
      ...canonicalizeRegistrationDraft(payload.draft, payload.termsAccepted),
      matrixMissingFields: completeness.missing,
      matrixComplete: completeness.complete,
    },
  });

  appendAuditLog({
    actor_id: user.userId,
    actor_role: personaRole,
    action: 'auth.registration.created',
    entity_type: 'registration',
    entity_id: user.userId,
    previous_status: 'none',
    new_status: status,
    reason: `persona_${payload.persona.toLowerCase()}`,
  });

  if (payload.termsAccepted) {
    const termType = PERSONA_TERM[payload.persona];
    if (isTermPublished(termType)) {
      await registerTermsAcceptance({
        userId: user.userId,
        entityType: payload.persona === 'ALMA' ? 'consumer' : payload.persona === 'FAROL' ? 'industry' : 'artist',
        entityId: user.userId,
        termType,
        termVersion: normalizeTermVersion(termType),
        ipAddress: request.headers.get('x-forwarded-for') ?? undefined,
        userAgent: request.headers.get('user-agent') ?? undefined,
      });
    }
  }

  const session: AuthSession = {
    userId: user.userId,
    userName: user.userName,
    userEmail: normalizedEmail,
    userRole: personaRole,
    roles: [personaRole],
    activeRole: personaRole,
  };

  const response = NextResponse.json(
    { ok: true, status, session, matrix: { complete: completeness.complete, missingFields: completeness.missing } },
    { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
  );
  response.cookies.set('ruah_session', encodeSessionToken(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureSessionCookie(),
    path: '/',
    maxAge: AUTH_SESSION_TTL_SECONDS,
  });
  return response;
}
