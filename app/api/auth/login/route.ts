import { NextResponse } from 'next/server';
import { authenticateUser } from '@/lib/user-identity-store';
import { AUTH_SESSION_TTL_SECONDS, encodeSessionToken, shouldUseSecureSessionCookie } from '@/lib/session-token';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { isValidEmail } from '@/lib/registration-contract';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

const MAX_LOGIN_BODY_BYTES = 16 * 1024;
const MAX_LOGIN_PASSWORD_LENGTH = 1024;

interface LoginPayload {
  email: string;
  password: string;
}

function isValidPayload(payload: unknown): payload is LoginPayload {
  if (!payload || typeof payload !== 'object') return false;
  const body = payload as Record<string, unknown>;
  return (
    typeof body.email === 'string' &&
    body.email.trim().length > 3 &&
    body.email.trim().length <= 254 &&
    isValidEmail(body.email) &&
    typeof body.password === 'string' &&
    body.password.length >= 4 &&
    body.password.length <= MAX_LOGIN_PASSWORD_LENGTH
  );
}

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request, { requireOrigin: true });
  if (csrfError) return csrfError;
  const body = await readJsonRequest(request, MAX_LOGIN_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  let session;
  try {
    session = await authenticateUser(payload.email.trim(), payload.password);
  } catch {
    return NextResponse.json({ error: 'auth_persistence_unavailable' }, { status: 503 });
  }
  if (!session) {
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true, session }, { headers: PRIVATE_NO_STORE_HEADERS });
  response.cookies.set('ruah_session', encodeSessionToken(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureSessionCookie(),
    path: '/',
    maxAge: AUTH_SESSION_TTL_SECONDS,
  });
  return response;
}
