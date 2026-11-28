import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
async function loadTs(path) {
  const source = await readFile(resolve(libRoot, path), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}

const [{ createCampaignCancelHandler, createCampaignPauseHandler }, { readJsonRequest, jsonRequestErrorResponse }] =
  await Promise.all([loadTs('campaign-cancel-pause-handlers.ts'), loadTs('json-request.ts')]);
const NO_BODY = Symbol('no_body');

const admin = { actorId: 'admin-1', actorRole: 'platform_admin' };
const curator = { actorId: 'curator-1', actorRole: 'curator' };
const campaign = (status = 'active') => ({
  campaignId: 'campaign-1',
  organizationId: 'org-1',
  name: 'Campanha teste',
  description: 'Descricao da campanha',
  budget: 250,
  progressivePriceRule: 'regra de teste',
  status,
  createdBy: 'owner-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

function harness(options = {}) {
  const calls = [];
  const audits = [];
  const state = {
    actor: options.actor === undefined ? admin : options.actor,
    csrf: options.csrf ?? null,
    authorized: options.authorized ?? true,
    current: campaign(options.status ?? 'active'),
    transitionResult: options.transitionResult,
  };

  const common = {
    sameOriginMutationErrorResponse: () => {
      calls.push('csrf');
      return state.csrf;
    },
    getActor: () => {
      calls.push('actor');
      return state.actor;
    },
    updateCampaignStatus: async (input) => {
      calls.push(['transition', input]);
      if (state.transitionResult) return state.transitionResult;
      const previous = state.current;
      const allowed = input.to === 'cancelled'
        ? ['active', 'paused'].includes(previous.status)
        : input.to === 'paused' && previous.status === 'active';
      if (!allowed) return { kind: 'invalid_transition', campaign: previous };
      state.current = { ...previous, status: input.to };
      return { kind: 'updated', previous, campaign: state.current };
    },
    appendAuditLog: (entry) => {
      calls.push('audit');
      audits.push(entry);
    },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  };

  const cancel = createCampaignCancelHandler({
    ...common,
    readJsonRequest: async (...args) => {
      calls.push(['read-body', args[1]]);
      return readJsonRequest(...args);
    },
    jsonRequestErrorResponse,
  });
  const pause = createCampaignPauseHandler({
    ...common,
    canModerateCampaigns: (role) => state.authorized && ['platform_admin', 'curator'].includes(role),
    campaignStatusSuccessPayload: (record, actor) => {
      calls.push(['project-response', actor?.actorRole]);
      if (actor?.actorRole === 'platform_admin') return { ok: true, campaign: record };
      const { budget, ...visibleCampaign } = record;
      void budget;
      return { ok: true, campaign: visibleCampaign };
    },
  });

  const invoke = (handler, body = { reason: 'Motivo operacional real' }) => {
    const init = { method: 'POST' };
    if (body !== NO_BODY) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    const request = new Request('https://example.test/api/campaigns/campaign-1', init);
    return handler(request, { params: Promise.resolve({ id: 'campaign-1' }) });
  };

  return { cancel, pause, invoke, calls, audits, state };
}

test('cancel stops at CSRF, missing actor, or wrong role before reading body or changing state', async () => {
  const csrf = harness({ csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  const csrfResponse = await csrf.invoke(csrf.cancel);
  assert.equal(csrfResponse.status, 403);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = harness({ actor: null });
  assert.equal((await anonymous.invoke(anonymous.cancel)).status, 401);
  assert.deepEqual(anonymous.calls, ['csrf', 'actor']);

  const wrongRole = harness({ actor: curator });
  assert.equal((await wrongRole.invoke(wrongRole.cancel)).status, 403);
  assert.deepEqual(wrongRole.calls, ['csrf', 'actor']);
  assert.equal(wrongRole.audits.length, 0);
});

test('cancel rejects malformed, empty, blank-reason, and oversized JSON before transition or audit', async () => {
  for (const body of ['{', '', NO_BODY, {}, { reason: '  ' }, { reason: 9 }]) {
    const run = harness();
    const response = await run.invoke(run.cancel, body);
    assert.equal(response.status, 422);
    assert.equal(run.calls.some((call) => Array.isArray(call) && call[0] === 'transition'), false);
    assert.equal(run.audits.length, 0);
  }

  const oversized = harness();
  const oversizedResponse = await oversized.invoke(oversized.cancel, 'x'.repeat(32 * 1024 + 1));
  assert.equal(oversizedResponse.status, 413);
  assert.deepEqual(oversized.calls.find((call) => Array.isArray(call) && call[0] === 'read-body'), ['read-body', 32 * 1024]);
  assert.equal(oversized.audits.length, 0);
});

test('cancel allows active and paused states and audits the trimmed real reason', async () => {
  for (const startingStatus of ['active', 'paused']) {
    const run = harness({ status: startingStatus });
    const response = await run.invoke(run.cancel, { reason: '  Solicitacao operacional  ' });
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(payload, { ok: true, campaign: run.state.current });
    assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'transition')[1], {
      campaignId: 'campaign-1', from: ['active', 'paused'], to: 'cancelled',
    });
    assert.deepEqual(run.audits, [{
      actor_id: 'admin-1', actor_role: 'platform_admin', action: 'campaign.cancelled',
      entity_type: 'Campaign', entity_id: 'campaign-1', previous_status: startingStatus,
      new_status: 'cancelled', reason: 'Solicitacao operacional',
    }]);
  }
});

test('cancel maps missing or invalid transition outcomes without writing an audit entry', async () => {
  for (const [transitionResult, status, error] of [
    [{ kind: 'not_found' }, 404, 'not_found'],
    [{ kind: 'invalid_transition', campaign: campaign('draft') }, 409, 'invalid_transition'],
  ]) {
    const run = harness({ transitionResult });
    const response = await run.invoke(run.cancel);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
    assert.equal(run.audits.length, 0);
  }
});

test('pause stops at CSRF, missing actor, or disallowed role before transition or audit', async () => {
  const csrf = harness({ csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  assert.equal((await csrf.invoke(csrf.pause)).status, 403);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = harness({ actor: null });
  assert.equal((await anonymous.invoke(anonymous.pause)).status, 401);
  assert.deepEqual(anonymous.calls, ['csrf', 'actor']);

  const wrongRole = harness({ actor: { actorId: 'customer-1', actorRole: 'customer' }, authorized: false });
  assert.equal((await wrongRole.invoke(wrongRole.pause)).status, 403);
  assert.deepEqual(wrongRole.calls, ['csrf', 'actor']);
  assert.equal(wrongRole.audits.length, 0);
});

test('pause permits active campaigns only and audits successful transition', async () => {
  const active = harness({ actor: curator });
  const response = await active.invoke(active.pause);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(active.state.current.status, 'paused');
  assert.deepEqual(active.calls.find((call) => Array.isArray(call) && call[0] === 'transition')[1], {
    campaignId: 'campaign-1', from: ['active'], to: 'paused',
  });
  assert.deepEqual(active.audits, [{
    actor_id: 'curator-1', actor_role: 'curator', action: 'campaign.paused',
    entity_type: 'Campaign', entity_id: 'campaign-1', previous_status: 'active', new_status: 'paused',
  }]);

  const invalid = harness({ status: 'paused' });
  const invalidResponse = await invalid.invoke(invalid.pause);
  assert.equal(invalidResponse.status, 409);
  assert.deepEqual(await invalidResponse.json(), { error: 'invalid_transition' });
  assert.equal(invalid.audits.length, 0);
});

test('pause preserves actor-aware success projection for curator and platform_admin', async () => {
  for (const actor of [curator, admin]) {
    const run = harness({ actor });
    const response = await run.invoke(run.pause);
    const payload = await response.json();
    assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'project-response'), ['project-response', actor.actorRole]);
    assert.equal(payload.campaign.campaignId, 'campaign-1');
    assert.equal('budget' in payload.campaign, actor.actorRole === 'platform_admin');
  }
});

