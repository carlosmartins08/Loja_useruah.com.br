import { createHmac, timingSafeEqual } from 'crypto';
import type { AuthSession } from '@/lib/auth-session';
import { isProductionLikeSessionEnvironment } from '@/lib/runtime-environment';

export { isProductionLikeSessionEnvironment };

interface SessionEnvelope {
  payload: AuthSession;
  version: 1;
  issuedAt: number;
  expiresAt: number;
  sig: string;
}

export const AUTH_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

// Contract for ruah_session:
// - Canonical token format at the application boundary:
//   encodeURIComponent(JSON.stringify({ payload, version, issuedAt, expiresAt, sig })).
// - When this token is written through Next's cookies API, the HTTP Set-Cookie
//   header may escape the token one extra time on the wire.
// - Readers accept the canonical token plus legacy over-escaped variants only to
//   avoid breaking active sessions during rollout. Tokens without signed expiry
//   claims are rejected because their age cannot be established safely.
// - New writers must always emit the canonical token through encodeSessionToken;
//   no module should manually add extra encoding layers.

function parseSessionEnvelope(raw: string): SessionEnvelope | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SessionEnvelope>;
    if (
      !parsed ||
      !parsed.payload ||
      parsed.version !== 1 ||
      !Number.isSafeInteger(parsed.issuedAt) ||
      !Number.isSafeInteger(parsed.expiresAt) ||
      typeof parsed.sig !== 'string'
    ) {
      return null;
    }
    return parsed as SessionEnvelope;
  } catch {
    return null;
  }
}

function decodeCandidates(token: string) {
  const candidates = [token];
  let current = token;
  for (let index = 0; index < 3; index += 1) {
    try {
      const next = decodeURIComponent(current);
      if (!next || next === current) break;
      candidates.push(next);
      current = next;
    } catch {
      break;
    }
  }
  return candidates;
}

function getSecret() {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (process.env.USERUAH_C2 === '1' && (!configured || configured.length < 32)) {
    throw new Error('c2_session_secret_required');
  }
  if (configured) return configured;
  if (isProductionLikeSessionEnvironment()) {
    throw new Error('AUTH_SESSION_SECRET is required in production-like environments');
  }
  return 'dev-insecure-session-secret-change-me';
}

export function shouldUseSecureSessionCookie() {
  return isProductionLikeSessionEnvironment();
}

function signPayload(raw: string) {
  return createHmac('sha256', getSecret()).update(raw).digest('base64url');
}

function signedEnvelopePayload(envelope: Omit<SessionEnvelope, 'sig'>) {
  return JSON.stringify({
    payload: envelope.payload,
    version: envelope.version,
    issuedAt: envelope.issuedAt,
    expiresAt: envelope.expiresAt,
  });
}

export function encodeSessionToken(
  payload: AuthSession,
  options: { issuedAt?: number; expiresAt?: number } = {}
) {
  const issuedAt = options.issuedAt ?? Math.floor(Date.now() / 1000);
  const expiresAt = options.expiresAt ?? issuedAt + AUTH_SESSION_TTL_SECONDS;
  if (
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= issuedAt ||
    expiresAt - issuedAt > AUTH_SESSION_TTL_SECONDS
  ) {
    throw new Error('invalid_session_token_lifetime');
  }

  const unsignedEnvelope = { payload, version: 1 as const, issuedAt, expiresAt };
  const sig = signPayload(signedEnvelopePayload(unsignedEnvelope));
  const envelope: SessionEnvelope = { ...unsignedEnvelope, sig };
  return encodeURIComponent(JSON.stringify(envelope));
}

export function extractCookieValue(cookieHeader: string | undefined | null, cookieName: string) {
  return cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.slice(`${cookieName}=`.length);
}

export function decodeSessionTokenClaims(
  token: string | undefined
): { session: AuthSession; issuedAt: number; expiresAt: number } | null {
  if (!token) return null;
  for (const candidate of decodeCandidates(token)) {
    const envelope = parseSessionEnvelope(candidate);
    if (!envelope) continue;
    const now = Math.floor(Date.now() / 1000);
    if (
      envelope.issuedAt > now + 60 ||
      envelope.expiresAt <= now ||
      envelope.expiresAt <= envelope.issuedAt ||
      envelope.expiresAt - envelope.issuedAt > AUTH_SESSION_TTL_SECONDS
    ) {
      continue;
    }

    const expectedSig = signPayload(signedEnvelopePayload(envelope));
    try {
      const valid = timingSafeEqual(Buffer.from(envelope.sig), Buffer.from(expectedSig));
      if (!valid) continue;
      return { session: envelope.payload, issuedAt: envelope.issuedAt, expiresAt: envelope.expiresAt };
    } catch {
      continue;
    }
  }
  return null;
}

export function decodeSessionToken(token: string | undefined): AuthSession | null {
  return decodeSessionTokenClaims(token)?.session ?? null;
}

export function sessionCookieMaxAge(expiresAt: number) {
  return Math.max(0, expiresAt - Math.floor(Date.now() / 1000));
}
