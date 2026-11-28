import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { normalizeAuthSession } from '@/lib/auth-session';
import { decodeSessionTokenClaims, sessionCookieMaxAge, shouldUseSecureSessionCookie } from '@/lib/session-token';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';

export async function GET() {
  const store = await cookies();
  const claims = decodeSessionTokenClaims(store.get('ruah_session')?.value);
  const session = normalizeAuthSession(claims?.session ?? null);
  if (!claims || !session) {
    return NextResponse.json({ ok: true, authenticated: false, session: null }, { headers: PRIVATE_NO_STORE_HEADERS });
  }
  return NextResponse.json(
    { ok: true, authenticated: true, session, expiresInSeconds: sessionCookieMaxAge(claims.expiresAt) },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function DELETE(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const response = NextResponse.json({ ok: true });
  response.cookies.set('ruah_session', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureSessionCookie(),
    path: '/',
    maxAge: 0,
  });
  return response;
}
