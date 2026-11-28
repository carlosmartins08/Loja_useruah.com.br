import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
async function loadTs(path) {
  const source = await readFile(resolve(libRoot, path), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const [{ createArtworkReviewHandler }, { readJsonRequest, jsonRequestErrorResponse }] = await Promise.all([
  loadTs('artwork-review-handler.ts'), loadTs('json-request.ts'),
]);
const ACTOR = { actorId: 'curator-1', actorRole: 'curator' };
function artwork(status, reviewReason) {
  return { artworkId: 'art-1', authorId: 'artist-1', status, sourceAsset: 'https://example.test/art.png', metadata: { theme: 'Test', category: 'test', tags: [] }, submittedAt: '2026-01-01T00:00:00.000Z', reviewReason, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
}

function harness(action, options = {}) {
  const calls = [];
  const state = { actor: options.actor === undefined ? ACTOR : options.actor, authorized: options.authorized ?? true, current: artwork(options.status ?? (action === 'start-review' ? 'submitted' : 'under_review'), options.reviewReason), result: options.result, throwStore: options.throwStore ?? false, auditFails: options.auditFails ?? false, csrf: options.csrf ?? null };
  const transition = async (nextStatus, reason) => {
    calls.push(['transition', action, reason]);
    if (state.throwStore) throw new Error('store failure');
    if (state.result) return state.result;
    const previous = state.current;
    if (previous.status !== (action === 'start-review' ? 'submitted' : 'under_review')) return { kind: 'invalid_transition', current: previous };
    state.current = artwork(nextStatus, reason ?? previous.reviewReason);
    return { kind: 'updated', previous, artwork: state.current };
  };
  const handler = createArtworkReviewHandler({
    action,
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return state.csrf; },
    getActor: () => { calls.push('actor'); return state.actor; },
    canReviewArtwork: () => state.authorized,
    readJsonRequest: async (...args) => { calls.push('body'); return readJsonRequest(...args); },
    jsonRequestErrorResponse,
    startArtworkReview: async () => transition('under_review'),
    updateArtworkReview: async ({ action: updateAction, reason }) => transition(updateAction === 'approve' ? 'approved' : 'rejected', reason),
    appendAuditLog: (entry) => { calls.push(['audit', entry]); if (state.auditFails) throw new Error('audit unavailable'); },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  const invoke = (payload) => handler(new Request('https://example.test/api/artworks/art-1/action', {
    method: 'POST', ...(payload === undefined ? {} : { body: typeof payload === 'string' ? payload : JSON.stringify(payload) }),
  }), { params: Promise.resolve({ id: 'art-1' }) });
  return { calls, state, invoke };
}

test('CSRF, authentication and authorization stop every decision before transition', async () => {
  const csrf = harness('approve', { csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  const csrfResponse = await csrf.invoke();
  assert.equal(csrfResponse.status, 403);
  assert.equal(csrfResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(csrf.calls, ['csrf']);
  for (const action of ['start-review', 'approve', 'reject']) {
    const anonymous = harness(action, { actor: null });
    assert.equal((await anonymous.invoke(action === 'reject' ? { reason: 'reason' } : undefined)).status, 401);
    assert.deepEqual(anonymous.calls, ['csrf', 'actor']);

    const unauthorized = harness(action, {
      actor: { actorId: 'artist-1', actorRole: 'artist' },
      authorized: false,
    });
    assert.equal((await unauthorized.invoke(action === 'reject' ? { reason: 'reason' } : undefined)).status, 403);
    assert.deepEqual(unauthorized.calls, ['csrf', 'actor']);
  }
});

test('reject validates bounded object payload and trimmed reason before transition', async () => {
  for (const body of ['{', '[]', {}, { reason: '  ' }, { reason: 1 }]) {
    const response = await harness('reject').invoke(body);
    assert.equal(response.status, 422);
  }
  assert.equal((await harness('reject').invoke({ reason: 'x'.repeat(16 * 1024) })).status, 413);
  const success = harness('reject');
  await success.invoke({ reason: '  precisa adequar a arte  ' });
  assert.deepEqual(success.calls.find((entry) => Array.isArray(entry) && entry[0] === 'transition'), ['transition', 'reject', 'precisa adequar a arte']);
});

test('each action allows only its documented source state and audits a successful transition once', async () => {
  for (const [action, source, target] of [['start-review', 'submitted', 'under_review'], ['approve', 'under_review', 'approved'], ['reject', 'under_review', 'rejected']]) {
    const run = harness(action, { status: source });
    const response = await run.invoke(action === 'reject' ? { reason: 'adequacao' } : undefined);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(run.state.current.status, target);
    assert.equal(run.calls.filter((entry) => Array.isArray(entry) && entry[0] === 'audit').length, 1);
  }
});

test('same-target retry succeeds without a duplicate audit; opposite target remains a conflict', async () => {
  for (const [action, currentStatus, payload] of [['start-review', 'under_review'], ['approve', 'approved'], ['reject', 'rejected', { reason: 'mesmo motivo' }]]) {
    const run = harness(action, { status: currentStatus });
    const response = await run.invoke(payload);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reused, true);
    assert.equal(run.calls.some((entry) => Array.isArray(entry) && entry[0] === 'audit'), false);
  }
  const conflict = harness('approve', { status: 'rejected' });
  assert.equal((await conflict.invoke()).status, 409);
  assert.equal((await (await conflict.invoke()).json()).currentStatus, 'rejected');
});

test('store race and persistence failures do not emit success audits', async () => {
  for (const [result, status] of [[{ kind: 'not_found' }, 404], [{ kind: 'invalid_transition', current: artwork('approved') }, 200]]) {
    const run = harness('approve', { result });
    assert.equal((await run.invoke()).status, status);
    assert.equal(run.calls.some((entry) => Array.isArray(entry) && entry[0] === 'audit'), false);
  }
  const failed = harness('start-review', { throwStore: true });
  assert.equal((await failed.invoke()).status, 503);
  assert.equal(failed.calls.some((entry) => Array.isArray(entry) && entry[0] === 'audit'), false);
});

test('audit failure returns controlled 503 after mutation and target retry does not repair the event', async () => {
  const run = harness('approve', { auditFails: true });
  const first = await run.invoke();
  assert.equal(first.status, 503);
  assert.equal(first.headers.get('cache-control'), 'private, no-store');
  assert.equal(run.state.current.status, 'approved');
  const retry = await run.invoke();
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  assert.equal(run.calls.filter((entry) => Array.isArray(entry) && entry[0] === 'audit').length, 1);
});
