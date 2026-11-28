import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/campaign-approve-submit-handlers.ts');
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createCampaignApproveHandler, createCampaignSubmitHandler } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

const curator = { actorId: 'curator-1', actorRole: 'curator' };
const owner = { actorId: 'owner-1', actorRole: 'community_manager' };
const campaign = (status = 'pending_review') => ({
  campaignId: 'campaign-1',
  organizationId: 'org-1',
  name: 'Campaign',
  description: 'Description',
  budget: 500,
  progressivePriceRule: 'rule',
  status,
  createdBy: 'owner-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
});
const review = (status = 'pending_review') => ({
  reviewId: 'review-1',
  entityType: 'Campaign',
  entityId: 'campaign-1',
  status,
  dueAt: '2026-01-03T00:00:00.000Z',
});

function makeApprove(options = {}) {
  const calls = [];
  const current = options.current === undefined ? campaign() : options.current;
  const actor = options.actor === undefined ? curator : options.actor;
  const deps = {
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return options.csrf ?? null; },
    getActor: () => { calls.push('actor'); return actor; },
    canModerateCampaigns: (role) => { calls.push(['moderate', role]); return options.moderated ?? (role === 'curator' || role === 'platform_admin'); },
    getCampaign: async (id) => { calls.push(['campaign', id]); return current; },
    isCampaignActivationStatus: (status) => { calls.push(['activation-status', status]); return status === 'pending_review' || status === 'paused'; },
    getPendingImpactReviewByEntity: async (type, id) => { calls.push(['pending-review', type, id]); return options.pendingReview ?? null; },
    getLatestImpactReviewByEntity: async (type, id) => { calls.push(['latest-review', type, id]); return options.latestReview === undefined ? review('approved') : options.latestReview; },
    requirePublishedCampaignProduct: async (input) => { calls.push(['product-gate', input]); return options.productError ?? null; },
    updateCampaignStatus: async (input) => {
      calls.push(['update', input]);
      if (options.result) return options.result;
      const previous = current;
      return { kind: 'updated', previous, campaign: campaign('active') };
    },
    appendAuditLog: (input) => { calls.push(['audit', input]); },
    campaignStatusSuccessPayload: (value, actorValue) => {
      calls.push(['project', value, actorValue]);
      return { ok: true, campaign: { campaignId: value.campaignId, status: value.status, ...(actorValue.actorRole === 'platform_admin' ? { budget: value.budget } : {}) } };
    },
    json: (body, init) => { calls.push(['json', body, init]); return Response.json(body, init); },
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  };
  return { handler: createCampaignApproveHandler(deps), calls, deps };
}

function makeSubmit(options = {}) {
  const calls = [];
  const current = options.current === undefined ? campaign('draft') : options.current;
  const actor = options.actor === undefined ? owner : options.actor;
  const nextCampaign = campaign('pending_review');
  const deps = {
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return options.csrf ?? null; },
    getActor: () => { calls.push('actor'); return actor; },
    getCampaign: async (id) => { calls.push(['campaign', id]); return current; },
    canMutateOwnedCampaign: (value, actorValue) => { calls.push(['owner', value, actorValue]); return options.owns ?? (actorValue.actorRole === 'platform_admin' || (actorValue.actorRole === 'community_manager' && value.createdBy === actorValue.actorId)); },
    registrationActionErrorResponse: async (...args) => { calls.push(['eligibility', ...args]); return options.eligibilityError ?? null; },
    requirePublishedCampaignProduct: async (input) => { calls.push(['product-gate', input]); return options.productError ?? null; },
    updateCampaignStatus: async (input) => {
      calls.push(['update', input]);
      if (options.result) return options.result;
      return { kind: 'updated', previous: current, campaign: nextCampaign };
    },
    createImpactReview: async (input) => { calls.push(['create-review', input]); return options.impactReview ?? { created: true, review: review() }; },
    notifyImpactReviewEvent: async (input) => { calls.push(['notify', input]); },
    appendAuditLog: (input) => { calls.push(['audit', input]); },
    json: (body, init) => { calls.push(['json', body, init]); return Response.json(body, init); },
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  };
  return { handler: createCampaignSubmitHandler(deps), calls, deps, nextCampaign };
}

const request = (path) => new Request(`https://example.test/api/campaigns/campaign-1/${path}`, { method: 'POST' });
const context = { params: Promise.resolve({ id: 'campaign-1' }) };

test('approve rejects CSRF, anonymous, and unauthorized actors before campaign reads', async () => {
  const csrfResponse = Response.json({ error: 'csrf_rejected' }, { status: 403 });
  const csrf = makeApprove({ csrf: csrfResponse });
  assert.equal(await csrf.handler(request('approve'), context), csrfResponse);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = makeApprove({ actor: null });
  assert.equal((await anonymous.handler(request('approve'), context)).status, 401);
  assert.equal(anonymous.calls.some((call) => Array.isArray(call) && call[0] === 'campaign'), false);

  const denied = makeApprove({ actor: { actorId: 'support-1', actorRole: 'support_agent' }, moderated: false });
  assert.equal((await denied.handler(request('approve'), context)).status, 403);
  assert.equal(denied.calls.some((call) => Array.isArray(call) && call[0] === 'campaign'), false);
});

test('approve checks existence and activation state before impact-review and product reads', async () => {
  const missing = makeApprove({ current: null });
  assert.equal((await missing.handler(request('approve'), context)).status, 404);
  assert.equal(missing.calls.some((call) => Array.isArray(call) && call[0] === 'pending-review'), false);

  const invalid = makeApprove({ current: campaign('draft') });
  assert.equal((await invalid.handler(request('approve'), context)).status, 409);
  assert.equal(invalid.calls.some((call) => Array.isArray(call) && ['pending-review', 'product-gate'].includes(call[0])), false);
});

test('approve blocks pending or rejected impact review before product readiness or mutation', async () => {
  const pending = makeApprove({ pendingReview: review() });
  const pendingResponse = await pending.handler(request('approve'), context);
  assert.equal(pendingResponse.status, 409);
  assert.deepEqual(await pendingResponse.json(), { error: 'invalid_transition', detail: 'impact_review_pending', reviewId: 'review-1' });
  assert.equal(pending.calls.some((call) => Array.isArray(call) && ['product-gate', 'update', 'audit'].includes(call[0])), false);

  const rejected = makeApprove({ latestReview: review('rejected') });
  const rejectedResponse = await rejected.handler(request('approve'), context);
  assert.equal(rejectedResponse.status, 409);
  assert.deepEqual(await rejectedResponse.json(), { error: 'invalid_transition', detail: 'impact_review_rejected', reviewId: 'review-1' });
  assert.equal(rejected.calls.some((call) => Array.isArray(call) && ['product-gate', 'update', 'audit'].includes(call[0])), false);
});

test('approve requires an approved review for initial activation and reactivation', async () => {
  for (const status of ['pending_review', 'paused']) {
    const missing = makeApprove({ current: campaign(status), latestReview: null });
    const response = await missing.handler(request('approve'), context);
    assert.equal(response.status, 409, status);
    assert.deepEqual(await response.json(), { error: 'invalid_transition', detail: 'impact_review_required' }, status);
    assert.equal(missing.calls.some(call => Array.isArray(call) && ['product-gate', 'update', 'audit'].includes(call[0])), false, status);
  }

  const unresolved = makeApprove({ latestReview: review('pending_review') });
  const response = await unresolved.handler(request('approve'), context);
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'invalid_transition', detail: 'impact_review_pending', reviewId: 'review-1' });
  assert.equal(unresolved.calls.some(call => Array.isArray(call) && ['product-gate', 'update', 'audit'].includes(call[0])), false);
});

test('approve forwards published-product denial and maps transition conflicts without auditing', async () => {
  const productDenial = Response.json({ error: 'invalid_transition', detail: 'campaign_requires_published_product' }, { status: 409 });
  const gated = makeApprove({ productError: productDenial });
  assert.equal(await gated.handler(request('approve'), context), productDenial);
  assert.deepEqual(gated.calls.find((call) => Array.isArray(call) && call[0] === 'product-gate'), ['product-gate', { campaignId: 'campaign-1', action: 'activate', campaignStatus: 'pending_review' }]);
  assert.equal(gated.calls.some((call) => Array.isArray(call) && ['update', 'audit'].includes(call[0])), false);

  for (const [result, expected] of [[{ kind: 'not_found' }, 404], [{ kind: 'invalid_transition' }, 409]]) {
    const raced = makeApprove({ result });
    assert.equal((await raced.handler(request('approve'), context)).status, expected);
    assert.equal(raced.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
  }
});

test('approve reactivates paused campaigns with actor projection, cache headers, and audit', async () => {
  const run = makeApprove({ current: campaign('paused'), actor: curator, latestReview: review('approved') });
  const response = await run.handler(request('approve'), context);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { ok: true, campaign: { campaignId: 'campaign-1', status: 'active' } });
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'update'), ['update', { campaignId: 'campaign-1', from: ['pending_review', 'paused'], to: 'active' }]);
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'product-gate'), ['product-gate', { campaignId: 'campaign-1', action: 'activate', campaignStatus: 'paused' }]);
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'audit')[1], {
    actor_id: 'curator-1', actor_role: 'curator', action: 'campaign.reactivated', entity_type: 'Campaign', entity_id: 'campaign-1',
    previous_status: 'paused', new_status: 'active', reason: 'curator_approval',
  });
  assert.equal(run.calls.some((call) => Array.isArray(call) && call[0] === 'project'), true);
});

test('submit enforces actor and campaign ownership before eligibility, product checks, or mutation', async () => {
  const csrfResponse = Response.json({ error: 'csrf_rejected' }, { status: 403 });
  const csrf = makeSubmit({ csrf: csrfResponse });
  assert.equal(await csrf.handler(request('submit'), context), csrfResponse);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = makeSubmit({ actor: null });
  assert.equal((await anonymous.handler(request('submit'), context)).status, 401);
  assert.equal(anonymous.calls.some((call) => Array.isArray(call) && call[0] === 'campaign'), false);

  const missing = makeSubmit({ current: null });
  assert.equal((await missing.handler(request('submit'), context)).status, 404);
  assert.equal(missing.calls.some((call) => Array.isArray(call) && call[0] === 'owner'), false);

  const denied = makeSubmit({ owns: false });
  assert.equal((await denied.handler(request('submit'), context)).status, 403);
  assert.equal(denied.calls.some((call) => Array.isArray(call) && ['eligibility', 'product-gate', 'update'].includes(call[0])), false);
});

test('submit runs community-manager eligibility before published-product readiness', async () => {
  const eligibilityResponse = Response.json({ error: 'registration_incomplete' }, { status: 409 });
  const ineligible = makeSubmit({ eligibilityError: eligibilityResponse });
  assert.equal(await ineligible.handler(request('submit'), context), eligibilityResponse);
  assert.deepEqual(ineligible.calls.find((call) => Array.isArray(call) && call[0] === 'eligibility'), ['eligibility', 'owner-1', 'community_manager', 'submit_campaign']);
  assert.equal(ineligible.calls.some((call) => Array.isArray(call) && ['product-gate', 'update'].includes(call[0])), false);

  const productResponse = Response.json({ error: 'invalid_transition', detail: 'campaign_requires_published_product' }, { status: 409 });
  const noPublishedProduct = makeSubmit({ productError: productResponse });
  assert.equal(await noPublishedProduct.handler(request('submit'), context), productResponse);
  assert.deepEqual(noPublishedProduct.calls.find((call) => Array.isArray(call) && call[0] === 'product-gate'), ['product-gate', { campaignId: 'campaign-1', action: 'submit', campaignStatus: 'draft' }]);
  assert.equal(noPublishedProduct.calls.some((call) => Array.isArray(call) && ['update', 'create-review', 'audit'].includes(call[0])), false);
});

test('submit maps transition outcomes before creating a review or audit entry', async () => {
  for (const [result, expected] of [[{ kind: 'invalid_transition' }, 409], [{ kind: 'not_found' }, 404]]) {
    const run = makeSubmit({ result });
    assert.equal((await run.handler(request('submit'), context)).status, expected);
    assert.equal(run.calls.some((call) => Array.isArray(call) && ['create-review', 'notify', 'audit'].includes(call[0])), false);
  }
});

test('submit creates impact review, notifies when newly created, audits and returns the original campaign projection', async () => {
  const run = makeSubmit();
  const response = await run.handler(request('submit'), context);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { ok: true, campaign: run.nextCampaign });
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'update'), ['update', { campaignId: 'campaign-1', from: ['draft', 'rejected'], to: 'pending_review' }]);
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'create-review')[1], {
    domain: 'campaign_growth', entityType: 'Campaign', entityId: 'campaign-1', sensitiveFields: ['campaignBudget', 'progressivePriceRule'],
    requestedBy: 'owner-1', priority: 'high', slaHours: 2,
  });
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'notify')[1], {
    event: 'created_pending', reviewId: 'review-1', entityId: 'campaign-1', actorId: 'owner-1', actorRole: 'community_manager', dueAt: '2026-01-03T00:00:00.000Z',
  });
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'audit')[1], {
    actor_id: 'owner-1', actor_role: 'community_manager', action: 'campaign.submitted', entity_type: 'Campaign', entity_id: 'campaign-1',
    previous_status: 'draft', new_status: 'pending_review',
  });

  const reusedReview = makeSubmit({ impactReview: { created: false, review: review() } });
  assert.equal((await reusedReview.handler(request('submit'), context)).status, 200);
  assert.equal(reusedReview.calls.some((call) => Array.isArray(call) && call[0] === 'notify'), false);
  assert.equal(reusedReview.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), true);
});
