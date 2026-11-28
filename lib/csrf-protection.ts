import { NextResponse } from 'next/server';
import { extractCookieValue } from '@/lib/session-token';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function sameOriginMutationErrorResponse(request: Request, options?: { requireOrigin?: boolean }) {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return null;

  const hasSessionCookie = Boolean(extractCookieValue(request.headers.get('cookie'), 'ruah_session'));
  if (!hasSessionCookie && !options?.requireOrigin) return null;

  try {
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: 'csrf_rejected' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: 'csrf_rejected' }, { status: 403 });
  }

  const fetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin') {
    return NextResponse.json({ error: 'csrf_rejected' }, { status: 403 });
  }

  return null;
}
