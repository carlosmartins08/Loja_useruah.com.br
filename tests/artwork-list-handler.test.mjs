import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/artwork-list-handler.ts');
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createArtworkListHandler } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const actor = (actorRole, actorId = `${actorRole}-1`) => ({ actorId, actorRole });
const canReview = (value) => value?.actorRole === 'curator' || value?.actorRole === 'platform_admin';
const sampleArtwork = { artworkId: 'art-1', authorId: 'artist-1', status: 'submitted' };

function harness({ currentActor = actor('customer', 'customer-1'), rows = [sampleArtwork], throwOnList = false } = {}) {
  const calls = [];
  const handler = createArtworkListHandler({
    getActor: (request) => { calls.push(['actor', request.url]); return currentActor; },
    canReviewArtwork: canReview,
    listArtworks: async (input) => {
      calls.push(['list', input]);
      if (throwOnList) throw new Error('list unavailable');
      return rows;
    },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  return { calls, handler };
}

function request(query = '') {
  return new Request(`https://shop.test/api/artworks${query}`);
}

test('anonymous callers are rejected before listing regardless of RBAC environment', async () => {
  const { handler, calls } = harness({ currentActor: null });
  const response = await handler(request());

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'unauthorized' });
  assert.deepEqual(calls.map(([kind]) => kind), ['actor']);
});

test('non-review roles are limited to their own author ID and cannot override it', async () => {
  for (const role of ['customer', 'supplier', 'support_agent', 'production_operator', 'finance_admin', 'artist', 'community_manager', 'affiliate']) {
    const own = harness({ currentActor: actor(role, `${role}-1`) });
    const ownResponse = await own.handler(request(`?authorId=${role}-1&status=submitted`));
    assert.equal(ownResponse.status, 200, role);
    assert.equal(ownResponse.headers.get('Cache-Control'), 'private, no-store', role);
    assert.deepEqual(own.calls[1], ['list', { status: 'submitted', authorId: `${role}-1`, submittedFrom: undefined, submittedTo: undefined }], role);
  }

  const foreign = harness({ currentActor: actor('artist', 'artist-1') });
  const foreignResponse = await foreign.handler(request('?authorId=artist-2'));
  assert.equal(foreignResponse.status, 403);
  assert.deepEqual(await foreignResponse.json(), { error: 'forbidden' });
  assert.deepEqual(foreign.calls.map(([kind]) => kind), ['actor']);
});

test('curator and platform_admin can read the queue and apply author/date/status filters', async () => {
  for (const currentActor of [actor('curator'), actor('platform_admin')]) {
    const { handler, calls } = harness({ currentActor, rows: [sampleArtwork] });
    const response = await handler(request('?authorId=artist-8&status=approved&submittedFrom=2026-01-01&submittedTo=2026-02-01'));

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, artworks: [sampleArtwork] });
    assert.deepEqual(calls[1], ['list', {
      status: 'approved',
      authorId: 'artist-8',
      submittedFrom: '2026-01-01',
      submittedTo: '2026-02-01',
    }]);
  }

  const { handler, calls } = harness({ currentActor: actor('curator') });
  assert.equal((await handler(request('?status=invalid'))).status, 200);
  assert.deepEqual(calls[1], ['list', { status: undefined, authorId: undefined, submittedFrom: undefined, submittedTo: undefined }]);
});

test('list failures retain the established 503 error response', async () => {
  const { handler, calls } = harness({ throwOnList: true });
  const response = await handler(request());

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'artwork_persistence_unavailable' });
  assert.deepEqual(calls.map(([kind]) => kind), ['actor', 'list']);
});
