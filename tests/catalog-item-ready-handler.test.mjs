import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const guardSource = await readFile(resolve(libRoot, 'catalog-impact-review-guard.ts'), 'utf8');
const guardCompiled = ts.transpileModule(guardSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const guardUrl = `data:text/javascript;base64,${Buffer.from(guardCompiled).toString('base64')}`;
const objectValidationSource = await readFile(resolve(libRoot, 'object-validation.ts'), 'utf8');
const objectValidationCompiled = ts.transpileModule(objectValidationSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const objectValidationUrl = `data:text/javascript;base64,${Buffer.from(objectValidationCompiled).toString('base64')}`;
const source = (await readFile(resolve(libRoot, 'catalog-item-ready-handler.ts'), 'utf8')).replace(
  "from '@/lib/catalog-impact-review-guard'",
  `from '${guardUrl}'`
).replace("from '@/lib/object-validation'", `from '${objectValidationUrl}'`);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { createCatalogItemReadyHandler } = await import(moduleUrl);
const jsonRequestSource = await readFile(resolve(libRoot, 'json-request.ts'), 'utf8');
const jsonRequestCompiled = ts.transpileModule(jsonRequestSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const jsonRequestModuleUrl = `data:text/javascript;base64,${Buffer.from(jsonRequestCompiled).toString('base64')}`;
const { jsonRequestErrorResponse, readJsonRequest } = await import(jsonRequestModuleUrl);

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };
const actor = { actorId: 'curator-1', actorRole: 'curator' };

function makeItem(overrides = {}) {
  return {
    catalogItemId: 'item-1',
    artworkId: 'art-1',
    productBaseId: 'tee',
    name: 'Camiseta teste',
    price: 100,
    image: '/item.webp',
    colorImages: {},
    fit: 'regular',
    fabric: 'cotton',
    printTypeDescription: 'screen print',
    washGuide: 'cold wash',
    installmentCount: 3,
    detailImages: [],
    modelMockups: [],
    variants: [],
    pricingPolicy: { minPrice: 80, suggestedPrice: 100, promoPriceFloor: 85 },
    publicationStatus: 'draft',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeHarness(options = {}) {
  const calls = [];
  const state = {
    actor: options.actor === undefined ? actor : options.actor,
    authorized: options.authorized ?? true,
    current: options.current === undefined ? makeItem() : options.current,
    pendingReview: options.pendingReview ?? null,
    latestReview: options.latestReview ?? null,
    readyResult: options.readyResult,
    csrfError: options.csrfError ?? null,
    thrownAt: options.thrownAt,
    auditFailure: options.auditFailure ?? false,
  };
  const deps = {
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return state.csrfError; },
    getActor: () => { calls.push('actor'); return state.actor; },
    canManageCatalog: () => { calls.push('authorize'); return state.authorized; },
    readJsonRequest: async (request, maxBytes, requestOptions) => {
      calls.push(['read-body', maxBytes, requestOptions]);
      if (state.thrownAt === 'readJsonRequest') throw new Error('body source failure');
      return readJsonRequest(request, maxBytes, requestOptions);
    },
    jsonRequestErrorResponse,
    getCatalogItem: async (id) => {
      calls.push(['item', id]);
      if (state.thrownAt === 'item') throw new Error('catalog read failure');
      return state.current;
    },
    getPendingImpactReviewByEntity: async (_type, id) => {
      calls.push(['pending-review', id]);
      if (state.thrownAt === 'pending-review') throw new Error('pending review read failure');
      return state.pendingReview;
    },
    getLatestImpactReviewByEntity: async (_type, id) => {
      calls.push(['latest-review', id]);
      if (state.thrownAt === 'latest-review') throw new Error('latest review read failure');
      return state.latestReview;
    },
    markCatalogItemReady: async (input) => {
      calls.push(['ready', input]);
      if (state.thrownAt === 'ready') throw new Error('catalog update failure');
      if (state.readyResult) return state.readyResult;
      const result = {
        kind: 'updated',
        previous: state.current,
        item: makeItem({ ...state.current, publicationStatus: 'ready', publicationReason: input.reason }),
      };
      state.current = result.item;
      return result;
    },
    appendAuditLog: (record) => {
      calls.push(['audit', record]);
      if (state.auditFailure || state.thrownAt === 'audit') throw new Error('audit write failure');
    },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: PRIVATE_HEADERS,
  };
  const handler = createCatalogItemReadyHandler(deps);
  const invoke = (body = '') => handler(
    new Request('https://example.test/api/catalog-items/item-1/ready', { method: 'POST', body }),
    { params: Promise.resolve({ id: 'item-1' }) }
  );
  return { calls, invoke };
}

test('CSRF, authentication, authorization and invalid bodies stop before catalog reads', async () => {
  const csrf = makeHarness({ csrfError: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  assert.equal((await csrf.invoke()).status, 403);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = makeHarness({ actor: null });
  assert.equal((await anonymous.invoke()).status, 401);
  assert.equal(anonymous.calls.some((call) => Array.isArray(call) && call[0] === 'item'), false);

  const forbidden = makeHarness({ authorized: false });
  assert.equal((await forbidden.invoke()).status, 403);
  assert.equal(forbidden.calls.some((call) => Array.isArray(call) && call[0] === 'item'), false);

  for (const [body, expectedStatus] of [
    ['{', 422],
    ['{"reason":42}', 422],
    ['{"reason":"reviewed","unexpected":true}', 422],
    ['null', 422],
    ['[]', 422],
    [`{"reason":"${'x'.repeat(16 * 1024)}"}`, 413],
  ]) {
    const invalid = makeHarness();
    assert.equal((await invalid.invoke(body)).status, expectedStatus);
    assert.equal(invalid.calls.some((call) => Array.isArray(call) && call[0] === 'item'), false);
  }
});

test('missing and ineligible items resolve before impact-review reads', async () => {
  const missing = makeHarness({
    current: null,
    pendingReview: { reviewId: 'orphan-review', dueAt: '2026-01-03T00:00:00.000Z' },
  });
  const missingResponse = await missing.invoke();
  assert.equal(missingResponse.status, 404);
  assert.equal(missingResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await missingResponse.json(), { error: 'not_found' });
  assert.deepEqual(missing.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);

  const published = makeHarness({ current: makeItem({ publicationStatus: 'published' }) });
  assert.equal((await published.invoke()).status, 409);
  assert.deepEqual(published.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);
});

test('already-ready retry is idempotent despite stale governance and does not audit twice', async () => {
  const harness = makeHarness({
    current: makeItem({ publicationStatus: 'ready' }),
    pendingReview: { reviewId: 'later-review', dueAt: '2026-01-03T00:00:00.000Z' },
  });
  const response = await harness.invoke();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal((await response.json()).reused, true);
  assert.deepEqual(harness.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);
});

test('pending and rejected impact reviews block draft and pending_review promotion', async () => {
  for (const publicationStatus of ['draft', 'pending_review']) {
    const pending = makeHarness({
      current: makeItem({ publicationStatus }),
      pendingReview: { reviewId: 'review-1', dueAt: '2026-01-03T00:00:00.000Z' },
    });
    const pendingResponse = await pending.invoke();
    assert.equal(pendingResponse.status, 409);
    assert.equal((await pendingResponse.json()).detail, 'impact_review_pending');
    assert.equal(pending.calls.some((call) => Array.isArray(call) && ['ready', 'audit'].includes(call[0])), false);

    const rejected = makeHarness({
      current: makeItem({ publicationStatus }),
      latestReview: { reviewId: 'review-2', status: 'rejected' },
    });
    const rejectedResponse = await rejected.invoke();
    assert.equal(rejectedResponse.status, 409);
    assert.equal((await rejectedResponse.json()).detail, 'impact_review_rejected');
    assert.equal(rejected.calls.some((call) => Array.isArray(call) && ['ready', 'audit'].includes(call[0])), false);
  }
});

test('draft and approved pending_review items can become ready with one audit event', async () => {
  for (const publicationStatus of ['draft', 'pending_review']) {
    const harness = makeHarness({
      current: makeItem({ publicationStatus }),
      latestReview: { reviewId: 'approved-review', status: 'approved' },
    });
    const response = await harness.invoke('{"reason":"catalog-approved"}');
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(body.item.publicationStatus, 'ready');
    const audits = harness.calls.filter((call) => Array.isArray(call) && call[0] === 'audit');
    assert.equal(audits.length, 1);
    assert.equal(audits[0][1].previous_status, publicationStatus);
    assert.equal(audits[0][1].new_status, 'ready');
  }
});

test('store race outcomes map to 404, 409 or idempotent success without duplicate audit', async () => {
  for (const [readyResult, expectedStatus, reused] of [
    [{ kind: 'not_found' }, 404, false],
    [{ kind: 'invalid_transition', item: makeItem({ publicationStatus: 'archived' }) }, 409, false],
    [{ kind: 'already_ready', item: makeItem({ publicationStatus: 'ready' }) }, 200, true],
  ]) {
    const harness = makeHarness({ readyResult });
    const response = await harness.invoke();
    assert.equal(response.status, expectedStatus);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    if (reused) assert.equal((await response.json()).reused, true);
    assert.equal(harness.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
  }
});

test('audit failure after successful ready transition leaves a partial result unrepaired by retry', async () => {
  const harness = makeHarness({ auditFailure: true });
  const first = await harness.invoke();
  assert.equal(first.status, 503);
  assert.equal((await first.json()).error, 'catalog_persistence_unavailable');

  const retry = await harness.invoke();
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  assert.equal(harness.calls.filter((call) => Array.isArray(call) && call[0] === 'ready').length, 1);
  assert.equal(harness.calls.filter((call) => Array.isArray(call) && call[0] === 'audit').length, 1);
});

test('source and transition failures return a generic no-store 503', async () => {
  for (const thrownAt of ['item', 'pending-review', 'latest-review', 'ready']) {
    const harness = makeHarness({ thrownAt });
    const response = await harness.invoke();
    assert.equal(response.status, 503, thrownAt);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { error: 'catalog_persistence_unavailable' });
  }
});
