import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const environmentModuleSource = await readFile(new URL('../lib/runtime-environment.ts', import.meta.url), 'utf8');
const compilerOptions = {
  module: ts.ModuleKind.ESNext,
  target: ts.ScriptTarget.ES2022,
};

function transpile(source) {
  return ts.transpileModule(source, { compilerOptions }).outputText;
}

const environmentModuleUrl = `data:text/javascript;base64,${Buffer.from(transpile(environmentModuleSource)).toString('base64')}`;
const sessionModuleSource = await readFile(new URL('../lib/session-token.ts', import.meta.url), 'utf8');
const compiledSessionModule = transpile(sessionModuleSource).replace(
  /from\s+(['"])@\/lib\/runtime-environment\1/,
  `from "${environmentModuleUrl}"`
);

assert.equal(compiledSessionModule.includes('@/lib/runtime-environment'), false, 'resolve the runtime alias for this test');

const sessionModuleUrl = `data:text/javascript;base64,${Buffer.from(compiledSessionModule).toString('base64')}`;
const {
  AUTH_SESSION_TTL_SECONDS,
  decodeSessionToken,
  decodeSessionTokenClaims,
  encodeSessionToken,
  extractCookieValue,
  sessionCookieMaxAge,
} = await import(sessionModuleUrl);

const ENVIRONMENT_KEYS = [
  'AUTH_SESSION_SECRET',
  'NODE_ENV',
  'APP_ENV',
  'APP_ENVIRONMENT',
  'DEPLOY_ENV',
  'VERCEL_ENV',
  'HML_BASE_URL',
  'APP_BASE_URL',
  'PUBLIC_APP_URL',
];
const originalEnvironment = new Map(ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]));

for (const key of ENVIRONMENT_KEYS) delete process.env[key];
process.env.NODE_ENV = 'test';
process.env.AUTH_SESSION_SECRET = 'session-token-unit-test-secret';

const session = {
  userId: 'user-session-test',
  userName: 'Session Test',
  userEmail: 'session-test@example.com',
  userRole: 'customer',
  roles: ['customer'],
  activeRole: 'customer',
};

function createCurrentToken(options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const issuedAt = options.issuedAt ?? now - 10;
  return encodeSessionToken(session, {
    issuedAt,
    expiresAt: options.expiresAt ?? issuedAt + 300,
  });
}

test('session tokens enforce signed claims, time bounds and cookie parsing', async (t) => {
  t.after(() => {
    for (const [key, value] of originalEnvironment) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await t.test('round-trips a valid session and its signed claims', () => {
    const token = createCurrentToken();
    const decoded = decodeSessionTokenClaims(token);
    assert.ok(decoded);
    assert.deepEqual(decoded.session, session);
    assert.equal(decodeSessionToken(token)?.userId, session.userId);
  });

  await t.test('rejects expired and sufficiently future-dated claims', () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = encodeSessionToken(session, { issuedAt: now - 600, expiresAt: now - 1 });
    const future = encodeSessionToken(session, { issuedAt: now + 70, expiresAt: now + 370 });

    assert.equal(decodeSessionTokenClaims(expired), null);
    assert.equal(decodeSessionTokenClaims(future), null);
  });

  await t.test('enforces exact expiry and future-issue second boundaries', () => {
    const originalNow = Date.now;
    const now = 2_000_000_000;
    Date.now = () => now * 1000;
    try {
      const expiresNow = encodeSessionToken(session, { issuedAt: now - 10, expiresAt: now });
      const expiresNextSecond = encodeSessionToken(session, { issuedAt: now - 10, expiresAt: now + 1 });
      const issuedAtTolerance = encodeSessionToken(session, { issuedAt: now + 60, expiresAt: now + 61 });
      const issuedBeyondTolerance = encodeSessionToken(session, { issuedAt: now + 61, expiresAt: now + 62 });

      assert.equal(decodeSessionTokenClaims(expiresNow), null);
      assert.ok(decodeSessionTokenClaims(expiresNextSecond));
      assert.ok(decodeSessionTokenClaims(issuedAtTolerance));
      assert.equal(decodeSessionTokenClaims(issuedBeyondTolerance), null);
    } finally {
      Date.now = originalNow;
    }
  });

  await t.test('accepts an issued-at claim within the documented clock tolerance', () => {
    const now = Math.floor(Date.now() / 1000);
    const token = encodeSessionToken(session, { issuedAt: now + 30, expiresAt: now + 330 });
    assert.ok(decodeSessionTokenClaims(token));
  });

  await t.test('rejects payload and signature tampering', () => {
    const token = createCurrentToken();
    const envelope = JSON.parse(decodeURIComponent(token));
    envelope.payload.userRole = 'platform_admin';
    assert.equal(decodeSessionTokenClaims(encodeURIComponent(JSON.stringify(envelope))), null);

    const badSignature = JSON.parse(decodeURIComponent(token));
    badSignature.sig = `${badSignature.sig.startsWith('A') ? 'B' : 'A'}${badSignature.sig.slice(1)}`;
    assert.equal(decodeSessionTokenClaims(encodeURIComponent(JSON.stringify(badSignature))), null);
  });

  await t.test('enforces positive lifetime and the seven-day maximum', () => {
    const now = Math.floor(Date.now() / 1000);
    assert.throws(
      () => encodeSessionToken(session, { issuedAt: now, expiresAt: now }),
      /invalid_session_token_lifetime/
    );
    assert.throws(
      () => encodeSessionToken(session, { issuedAt: now, expiresAt: now + AUTH_SESSION_TTL_SECONDS + 1 }),
      /invalid_session_token_lifetime/
    );

    const maximumLifetime = encodeSessionToken(session, {
      issuedAt: now - 1,
      expiresAt: now + AUTH_SESSION_TTL_SECONDS - 1,
    });
    assert.ok(decodeSessionTokenClaims(maximumLifetime));
  });

  await t.test('rejects legacy envelopes without signed time claims', () => {
    const token = encodeURIComponent(JSON.stringify({ payload: session, version: 1, sig: 'legacy-signature' }));
    assert.equal(decodeSessionTokenClaims(token), null);
  });

  await t.test('accepts canonical and multiply encoded tokens', () => {
    const token = createCurrentToken();
    assert.ok(decodeSessionTokenClaims(token));
    assert.ok(decodeSessionTokenClaims(encodeURIComponent(encodeURIComponent(token))));
  });

  await t.test('extracts only the exact cookie name and computes nonnegative max age', () => {
    assert.equal(extractCookieValue('other_ruah_session=wrong; ruah_session=right', 'ruah_session'), 'right');
    assert.equal(extractCookieValue('ruah_session=', 'ruah_session'), '');
    assert.equal(extractCookieValue('other=1', 'ruah_session'), undefined);
    assert.equal(extractCookieValue(undefined, 'ruah_session'), undefined);
    const now = Math.floor(Date.now() / 1000);
    assert.ok(sessionCookieMaxAge(now + 60) > 0);
    assert.equal(sessionCookieMaxAge(now - 60), 0);
    assert.equal(sessionCookieMaxAge(0), 0);
  });

  await t.test('requires an explicit secret in production-like environments', () => {
    const savedEnvironment = new Map(ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]));
    try {
      for (const key of ENVIRONMENT_KEYS) delete process.env[key];
      process.env.NODE_ENV = 'production';
      assert.throws(() => encodeSessionToken(session), /AUTH_SESSION_SECRET is required/);
    } finally {
      for (const [key, value] of savedEnvironment) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  await t.test('requires an explicit secret in Vercel Preview', () => {
    const savedEnvironment = new Map(ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]));
    try {
      for (const key of ENVIRONMENT_KEYS) delete process.env[key];
      process.env.NODE_ENV = 'test';
      process.env.VERCEL_ENV = 'preview';
      assert.throws(() => encodeSessionToken(session), /AUTH_SESSION_SECRET is required/);
    } finally {
      for (const [key, value] of savedEnvironment) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
