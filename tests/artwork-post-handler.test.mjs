import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const originalRbacActive = process.env.RBAC_ACTIVE;
process.env.RBAC_ACTIVE = 'true';
after(() => {
  if (originalRbacActive === undefined) delete process.env.RBAC_ACTIVE;
  else process.env.RBAC_ACTIVE = originalRbacActive;
});

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const compiledModules = new Map();

async function loadTypeScriptModule(relativePath) {
  const modulePath = resolve(libRoot, relativePath);
  if (compiledModules.has(modulePath)) return compiledModules.get(modulePath);

  const loading = (async () => {
    const source = await readFile(modulePath, 'utf8');
    let compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const aliases = [...compiled.matchAll(/from\s+['"]@\/lib\/([^'"]+)['"]/g)];
    for (const [, aliasPath] of aliases) {
      const dependencyUrl = await loadTypeScriptModule(`${aliasPath}.ts`);
      compiled = compiled.replaceAll(`'@/lib/${aliasPath}'`, `'${dependencyUrl}'`);
      compiled = compiled.replaceAll(`"@/lib/${aliasPath}"`, `'${dependencyUrl}'`);
    }
    return `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
  })();

  compiledModules.set(modulePath, loading);
  try {
    const moduleUrl = await loading;
    compiledModules.set(modulePath, moduleUrl);
    return moduleUrl;
  } catch (error) {
    compiledModules.delete(modulePath);
    throw error;
  }
}

const [handlerUrl, accessControlUrl] = await Promise.all([
  loadTypeScriptModule('artwork-post-handler.ts'),
  loadTypeScriptModule('access-control.ts'),
]);
const { createArtworkPostHandler } = await import(handlerUrl);
const { canCreateArtwork } = await import(accessControlUrl);

const payload = {
  sourceAsset: 'https://assets.example.test/artwork/design.png',
  metadata: { theme: 'Nature', category: 'Illustration', tags: ['botanical'] },
};

function makeHandler(overrides = {}) {
  const calls = { registrationValidation: 0, readJsonRequest: 0, createArtwork: 0, appendAuditLog: 0 };
  const createdInputs = [];
  const deps = {
    sameOriginMutationErrorResponse: () => null,
    getActor: () => ({ actorId: 'artist-session-1', actorRole: 'artist' }),
    isArtistTermPublished: () => true,
    canCreateArtwork,
    registrationActionErrorResponse: async () => {
      calls.registrationValidation += 1;
      return null;
    },
    readJsonRequest: async (request) => {
      calls.readJsonRequest += 1;
      return { ok: true, value: await request.json() };
    },
    jsonRequestErrorResponse: (reason) => ({ error: reason === 'payload_too_large' ? 'payload_too_large' : 'validation_error', status: reason === 'payload_too_large' ? 413 : 422 }),
    createArtwork: async (input) => {
      calls.createArtwork += 1;
      createdInputs.push(input);
      return {
        artworkId: 'artwork-1',
        authorId: input.authorId,
        status: 'submitted',
        sourceAsset: input.sourceAsset,
        metadata: input.metadata,
        submittedAt: '2026-01-01T00:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
    },
    appendAuditLog: () => {
      calls.appendAuditLog += 1;
    },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
    ...overrides,
  };
  return { handler: createArtworkPostHandler(deps), calls, createdInputs };
}

function makeRequest(body = payload) {
  return new Request('https://shop.test/api/artworks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('same-origin rejection and missing session stop before body parsing', async () => {
  let actorReads = 0;
  const csrfCase = makeHandler({
    getActor: () => {
      actorReads += 1;
      return null;
    },
    sameOriginMutationErrorResponse: () => Response.json({ error: 'cross_origin_request' }, { status: 403 }),
  });
  assert.equal((await csrfCase.handler(makeRequest())).status, 403);
  assert.equal(actorReads, 0);
  assert.equal(csrfCase.calls.readJsonRequest, 0);
  assert.equal(csrfCase.calls.createArtwork, 0);

  const unauthenticatedCase = makeHandler({ getActor: () => null });
  assert.equal((await unauthenticatedCase.handler(makeRequest())).status, 401);
  assert.equal(unauthenticatedCase.calls.readJsonRequest, 0);
  assert.equal(unauthenticatedCase.calls.createArtwork, 0);
});

test('roles without artwork creation permission are denied before reading the body', async () => {
  const { handler, calls } = makeHandler({ getActor: () => ({ actorId: 'customer-1', actorRole: 'customer' }) });
  const response = await handler(makeRequest());

  assert.equal(response.status, 403);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('registration eligibility rejection prevents artwork creation', async () => {
  const eligibilityError = Response.json({ error: 'term_not_published' }, { status: 403 });
  const { handler, calls } = makeHandler({ registrationActionErrorResponse: async () => eligibilityError });
  const response = await handler(makeRequest());

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'term_not_published' });
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('unpublished artist term blocks artist submissions before validation or body parsing', async () => {
  const { handler, calls } = makeHandler({
    getActor: () => ({ actorId: 'artist-1', actorRole: 'artist' }),
    isArtistTermPublished: () => false,
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'term_not_published' });
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(calls.registrationValidation, 0);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('artist acceptance is checked after publication', async () => {
  const eligibilityError = Response.json({ error: 'terms_not_accepted' }, { status: 403 });
  const { handler, calls } = makeHandler({
    getActor: () => ({ actorId: 'artist-1', actorRole: 'artist' }),
    isArtistTermPublished: () => true,
    registrationActionErrorResponse: async () => {
      calls.registrationValidation += 1;
      return eligibilityError;
    },
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'terms_not_accepted' });
  assert.equal(calls.registrationValidation, 1);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('anonymous artwork creation is denied', async () => {
  const { handler, calls } = makeHandler({
    getActor: () => null,
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 401);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('artwork creation is restricted to creator roles', async () => {
  const { handler, calls } = makeHandler({
    getActor: () => ({ actorId: 'customer-1', actorRole: 'customer' }),
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 403);
  assert.equal(calls.registrationValidation, 0);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('community-manager registration eligibility is checked', async () => {
  const { handler, calls } = makeHandler({
    getActor: () => ({ actorId: 'community-1', actorRole: 'community_manager' }),
    registrationActionErrorResponse: async () => {
      calls.registrationValidation += 1;
      return Response.json({ error: 'terms_not_accepted' }, { status: 403 });
    },
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 403);
  assert.equal(calls.registrationValidation, 1);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.createArtwork, 0);
});

test('platform admin can use the artwork endpoint without the artist-specific term', async () => {
  const { handler, calls } = makeHandler({
    getActor: () => ({ actorId: 'admin-1', actorRole: 'platform_admin' }),
    isArtistTermPublished: () => false,
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 201);
  assert.equal(calls.createArtwork, 1);
});

test('client-supplied authorId is rejected and cannot reach artwork creation', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler(makeRequest({ ...payload, authorId: 'attacker-id' }));

  assert.equal(response.status, 422);
  assert.equal(calls.createArtwork, 0);
  assert.equal(calls.appendAuditLog, 0);
});

test('invalid HTTPS asset input is rejected before artwork creation', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler(makeRequest({
    ...payload,
    sourceAsset: 'https://localhost/private.png',
  }));

  assert.equal(response.status, 422);
  assert.equal(calls.createArtwork, 0);
  assert.equal(calls.appendAuditLog, 0);
});

test('oversized request rejection is preserved before artwork creation', async () => {
  const { handler, calls } = makeHandler({
    readJsonRequest: async () => ({ ok: false, reason: 'payload_too_large' }),
  });
  const response = await handler(makeRequest());
  const body = await response.json();

  assert.equal(response.status, 413);
  assert.equal(body.error, 'payload_too_large');
  assert.equal(calls.createArtwork, 0);
});

test('valid submission derives authorId from the authenticated actor and returns private no-store', async () => {
  const { handler, calls, createdInputs } = makeHandler();
  const response = await handler(makeRequest());
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(calls.createArtwork, 1);
  assert.equal(calls.appendAuditLog, 1);
  assert.equal(createdInputs[0].authorId, 'artist-session-1');
  assert.equal(body.artwork.authorId, 'artist-session-1');
  assert.equal(body.artwork.sourceAsset, payload.sourceAsset);
});

test('creation failure returns 503 without appending a success audit event', async () => {
  const { handler, calls } = makeHandler({
    createArtwork: async () => {
      calls.createArtwork += 1;
      throw new Error('synthetic storage failure');
    },
  });
  const response = await handler(makeRequest());
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error, 'artwork_persistence_unavailable');
  assert.equal(calls.createArtwork, 1);
  assert.equal(calls.appendAuditLog, 0);
});
