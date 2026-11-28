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
const [{ createCampaignRejectHandler }, { readJsonRequest, jsonRequestErrorResponse }] = await Promise.all([
  loadTs('campaign-reject-handler.ts'), loadTs('json-request.ts'),
]);
const actor = { actorId: 'curator-1', actorRole: 'curator' };
const campaign = (status = 'pending_review') => ({ campaignId: 'campaign-1', organizationId: 'org-1', name: 'Teste', description: 'Teste', budget: 100, progressivePriceRule: 'regra', status, createdBy: 'owner-1', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });

function harness(options = {}) {
  const calls = [];
  const state = { actor: options.actor === undefined ? actor : options.actor, authorized: options.authorized ?? true, current: options.current === undefined ? campaign() : options.current, pendingReview: options.pendingReview ?? null, result: options.result, throwAt: options.throwAt, auditFails: options.auditFails ?? false, csrf: options.csrf ?? null };
  const handler = createCampaignRejectHandler({
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return state.csrf; },
    getActor: () => { calls.push('actor'); return state.actor; }, canModerateCampaigns: (role) => state.authorized && role === 'curator',
    readJsonRequest, jsonRequestErrorResponse,
    getCampaign: async (id) => { calls.push(['campaign', id]); if (state.throwAt === 'campaign') throw new Error('campaign unavailable'); return state.current; },
    getPendingImpactReviewByEntity: async (type, id) => { calls.push(['review', type, id]); if (state.throwAt === 'review') throw new Error('review unavailable'); return state.pendingReview; },
    updateCampaignStatus: async (input) => {
      calls.push(['update', input]);
      if (state.throwAt === 'update') throw new Error('update unavailable');
      if (state.result) return state.result;
      const previous = state.current;
      if (!previous || previous.status !== 'pending_review') return { kind: 'invalid_transition', campaign: previous ?? undefined };
      state.current = { ...previous, status: 'rejected' };
      return { kind: 'updated', previous, campaign: state.current };
    },
    appendAuditLog: (entry) => { calls.push(['audit', entry]); if (state.auditFails || state.throwAt === 'audit') throw new Error('audit unavailable'); },
    campaignStatusSuccessPayload: (value, currentActor) => {
      calls.push(['project', value, currentActor]);
      return { ok: true, campaign: { campaignId: value.campaignId, status: value.status } };
    },
    json: (body, init) => Response.json(body, init), privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  const invoke = (payload = { reason: 'Não atende aos critérios editoriais' }) => handler(new Request('https://example.test/api/campaigns/campaign-1/reject', {
    method: 'POST', body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  }), { params: Promise.resolve({ id: 'campaign-1' }) });
  return { calls, state, invoke };
}

test('CSRF, actor, role and invalid body stop before campaign or review reads', async () => {
  const csrf = harness({ csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  const csrfResponse = await csrf.invoke();
  assert.equal(csrfResponse.status, 403);
  assert.equal(csrfResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(csrf.calls, ['csrf']);
  assert.equal((await harness({ actor: null }).invoke().then((response) => response.status)), 401);
  assert.equal((await harness({ authorized: false }).invoke()).status, 403);
  for (const payload of ['{', '[]', {}, { reason: '  ' }, { reason: 1 }]) assert.equal((await harness().invoke(payload)).status, 422);
});

test('missing and ineligible campaigns resolve before the pending review lookup', async () => {
  const missing = harness({ current: null, pendingReview: { reviewId: 'orphan' } });
  assert.equal((await missing.invoke()).status, 404);
  assert.equal(missing.calls.some((call) => Array.isArray(call) && call[0] === 'review'), false);
  const active = harness({ current: campaign('active') });
  assert.equal((await active.invoke()).status, 409);
  assert.equal(active.calls.some((call) => Array.isArray(call) && call[0] === 'review'), false);
});

test('a pending impact review blocks direct rejection before campaign mutation or audit', async () => {
  const run = harness({ pendingReview: { reviewId: 'review-1' } });
  const response = await run.invoke();
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'invalid_transition', detail: 'impact_review_pending', reviewId: 'review-1' });
  assert.equal(run.calls.some((call) => Array.isArray(call) && ['update', 'audit'].includes(call[0])), false);
});

test('a campaign without pending impact review is rejected and audited with operator reason', async () => {
  const run = harness();
  const response = await run.invoke({ reason: '  conteúdo incompatível com a campanha  ' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { ok: true, campaign: { campaignId: 'campaign-1', status: 'rejected' } });
  assert.equal(run.calls.some((call) => Array.isArray(call) && call[0] === 'project' && call[2].actorRole === 'curator'), true);
  assert.equal(run.state.current.status, 'rejected');
  assert.equal(run.calls.find((call) => Array.isArray(call) && call[0] === 'audit')[1].reason, 'conteúdo incompatível com a campanha');
});

test('store race outcomes map to 404 or 409 without a success audit', async () => {
  for (const [result, expectedStatus] of [[{ kind: 'not_found' }, 404], [{ kind: 'invalid_transition', campaign: campaign('active') }, 409]]) {
    const run = harness({ result });
    const response = await run.invoke();
    assert.equal(response.status, expectedStatus);
    assert.equal(run.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
  }
});

test('store and review source failures return private 503; audit failure remains an explicit partial result', async () => {
  for (const throwAt of ['campaign', 'review', 'update']) {
    const run = harness({ throwAt });
    const response = await run.invoke();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  const partial = harness({ auditFails: true });
  const response = await partial.invoke();
  assert.equal(response.status, 503);
  assert.equal(partial.state.current.status, 'rejected');
});
