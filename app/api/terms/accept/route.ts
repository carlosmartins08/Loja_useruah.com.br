import { NextResponse } from 'next/server';
import { registerTermsAcceptance } from '@/lib/terms-acceptance-store';
import { getActorFromRequest } from '@/lib/access-control';
import { normalizeTermVersion } from '@/lib/registration-flow';
import type { UserRole } from '@/lib/auth-session';
import type { TermType } from '@/lib/terms-acceptance-store';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { isTermPublished } from '@/lib/term-publication';

const MAX_TERMS_ACCEPT_BODY_BYTES = 2 * 1024;

const TERMS_BY_ROLE: Partial<Record<UserRole, { entityType: 'industry' | 'artist' | 'consumer'; termType: TermType }>> = {
  customer: { entityType: 'consumer', termType: 'consumer_base' },
  community_manager: { entityType: 'industry', termType: 'industry_base' },
  artist: { entityType: 'artist', termType: 'artist_base' },
};

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const body = await readJsonRequest(request, MAX_TERMS_ACCEPT_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  if (!body.value || typeof body.value !== 'object' || Array.isArray(body.value) || Object.keys(body.value).length > 0) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const terms = TERMS_BY_ROLE[actor.actorRole];
  if (!terms) return NextResponse.json({ error: 'forbidden_role_context' }, { status: 403 });
  if (!isTermPublished(terms.termType)) {
    return NextResponse.json({ error: 'term_not_published' }, { status: 409, headers: PRIVATE_NO_STORE_HEADERS });
  }

  const accepted = await registerTermsAcceptance({
    userId: actor.actorId,
    entityType: terms.entityType,
    entityId: actor.actorId,
    termType: terms.termType,
    termVersion: normalizeTermVersion(terms.termType),
    ipAddress: request.headers.get('x-forwarded-for') ?? undefined,
    userAgent: request.headers.get('user-agent') ?? undefined,
  });

  return NextResponse.json({ ok: true, acceptance: accepted }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS });
}
