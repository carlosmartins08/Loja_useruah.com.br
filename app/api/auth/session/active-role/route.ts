import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { isUserRole, normalizeAuthSession } from '@/lib/auth-session';
import { assertRoleScopePolicy } from '@/lib/role-scope';
import {
  decodeSessionTokenClaims,
  encodeSessionToken,
  isProductionLikeSessionEnvironment,
  sessionCookieMaxAge,
  shouldUseSecureSessionCookie,
} from '@/lib/session-token';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

const MAX_ACTIVE_ROLE_BODY_BYTES = 2 * 1024;

interface ActiveRolePayload {
  activeRole: string;
}

function isValidPayload(payload: unknown): payload is ActiveRolePayload {
  if (!payload || typeof payload !== 'object') return false;
  const row = payload as Record<string, unknown>;
  return typeof row.activeRole === 'string' && row.activeRole.trim().length > 0;
}

export async function PATCH(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  assertRoleScopePolicy();
  const body = await readJsonRequest(request, MAX_ACTIVE_ROLE_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const nextRole = payload.activeRole.trim();
  if (!isUserRole(nextRole)) {
    return NextResponse.json({ error: 'validation_error', detail: 'invalid_role' }, { status: 422 });
  }

  const store = await cookies();
  const token = store.get('ruah_session')?.value;
  const claims = decodeSessionTokenClaims(token);
  const current = normalizeAuthSession(claims?.session ?? null);
  if (!claims || !current) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!current.roles.includes(nextRole)) {
    return NextResponse.json({ error: 'forbidden', detail: 'role_not_in_session_scope' }, { status: 403 });
  }
  if (isProductionLikeSessionEnvironment() && current.userRole !== nextRole) {
    return NextResponse.json({ error: 'forbidden', detail: 'role_switch_disabled_in_production' }, { status: 403 });
  }
  if (current.activeRole === nextRole) {
    return NextResponse.json({ ok: true, session: current, changed: false }, { headers: PRIVATE_NO_STORE_HEADERS });
  }

  const updatedSession = {
    ...current,
    activeRole: nextRole,
    userRole: nextRole,
  };

  const response = NextResponse.json({ ok: true, session: updatedSession, changed: true }, { headers: PRIVATE_NO_STORE_HEADERS });
  response.cookies.set(
    'ruah_session',
    encodeSessionToken(updatedSession, { issuedAt: claims.issuedAt, expiresAt: claims.expiresAt }),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: shouldUseSecureSessionCookie(),
      path: '/',
      maxAge: sessionCookieMaxAge(claims.expiresAt),
    }
  );

  appendAuditLog({
    actor_id: current.userId,
    actor_role: current.activeRole,
    action: 'auth.active_role_switched',
    entity_type: 'AuthSession',
    entity_id: current.userId,
    previous_status: current.activeRole,
    new_status: nextRole,
    reason: 'user_context_switch',
  });

  return response;
}
