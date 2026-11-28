import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
async function loadTs(path) {
  const source = await readFile(resolve(root, path), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const [{ createCatalogItemReopenHandler }, { readJsonRequest, jsonRequestErrorResponse }] = await Promise.all([
  loadTs('catalog-item-reopen-handler.ts'), loadTs('json-request.ts'),
]);
const actor = { actorId: 'curator-1', actorRole: 'curator' };
const item = (publicationStatus) => ({ catalogItemId: 'item-1', publicationStatus, publicationReason: null });

function harness(options = {}) {
  const calls = [];
  const state = { current: item(options.status ?? 'archived'), actor: options.actor === undefined ? actor : options.actor, authorized: options.authorized ?? true, csrf: options.csrf ?? null, auditFails: options.auditFails ?? false, transitionResult: options.transitionResult };
  const handler = createCatalogItemReopenHandler({
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return state.csrf; },
    getActor: () => { calls.push('actor'); return state.actor; }, canManageCatalog: () => state.authorized,
    readJsonRequest, jsonRequestErrorResponse,
    getCatalogItem: async () => { calls.push('read'); return state.current; },
    reopenCatalogItem: async ({ catalogItemId, reason }) => {
      calls.push(['reopen', catalogItemId, reason]);
      if (state.transitionResult) return state.transitionResult;
      const previous = state.current;
      state.current = { ...previous, publicationStatus: 'draft', publicationReason: reason };
      return { kind: 'updated', previous, item: state.current };
    },
    appendAuditLog: (entry) => { calls.push(['audit', entry]); if (state.auditFails) throw new Error('audit unavailable'); },
    json: (body, init) => Response.json(body, init), privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  const invoke = (payload = { reason: 'Correção solicitada pela curadoria' }) => handler(
    new Request('https://example.test/api/catalog-items/item-1/reopen', { method: 'POST', body: typeof payload === 'string' ? payload : JSON.stringify(payload) }),
    { params: Promise.resolve({ id: 'item-1' }) },
  );
  return { calls, state, invoke };
}

test('CSRF, authentication, authorization and invalid payloads stop before item reads', async () => {
  const csrf = harness({ csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  assert.equal((await csrf.invoke()).status, 403);
  assert.deepEqual(csrf.calls, ['csrf']);
  assert.equal((await harness({ actor: null }).invoke()).status, 401);
  assert.equal((await harness({ authorized: false }).invoke()).status, 403);
  for (const payload of ['{', '[]', { reason: '   ' }, { reason: 42 }]) assert.equal((await harness().invoke(payload)).status, 422);
  assert.equal((await harness().invoke({ reason: 'x'.repeat(16 * 1024) })).status, 413);
});

test('only archived items transition to draft and the audit receives operator justification', async () => {
  const run = harness();
  const response = await run.invoke({ reason: 'Reabertura autorizada após correção de fotos' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(run.state.current.publicationStatus, 'draft');
  assert.equal(run.calls.find((call) => Array.isArray(call) && call[0] === 'audit')[1].reason, 'Reabertura autorizada após correção de fotos');
  for (const status of ['ready', 'published', 'pending_review']) assert.equal((await harness({ status }).invoke()).status, 409);
  assert.equal((await harness({ status: 'draft' }).invoke()).status, 200);
});

test('retry after state update returns idempotent draft success without duplicating audit', async () => {
  const run = harness();
  await run.invoke();
  const retry = await run.invoke();
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  assert.equal(run.calls.filter((call) => Array.isArray(call) && call[0] === 'audit').length, 1);
});

test('store race outcomes map to not-found, validation, or conflict without auditing', async () => {
  for (const [kind, expectedStatus] of [['not_found', 404], ['missing_reason', 422], ['invalid_transition', 409]]) {
    const run = harness({ transitionResult: { kind, item: item('archived') } });
    const response = await run.invoke();
    assert.equal(response.status, expectedStatus);
    assert.equal(run.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
  }
});

test('audit failure returns a generic unavailable response; retry does not repeat the transition', async () => {
  const run = harness({ auditFails: true });
  const response = await run.invoke();
  assert.equal(response.status, 503);
  assert.equal(run.state.current.publicationStatus, 'draft');
  assert.equal((await run.invoke()).status, 200);
  assert.equal(run.calls.filter((call) => Array.isArray(call) && call[0] === 'reopen').length, 1);
});
