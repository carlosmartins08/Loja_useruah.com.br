import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const reviewGuardSource = await readFile(resolve(libRoot, 'catalog-impact-review-guard.ts'), 'utf8');
const reviewGuardCompiled = ts.transpileModule(reviewGuardSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const reviewGuardUrl = `data:text/javascript;base64,${Buffer.from(reviewGuardCompiled).toString('base64')}`;
const objectValidationSource = await readFile(resolve(libRoot, 'object-validation.ts'), 'utf8');
const objectValidationCompiled = ts.transpileModule(objectValidationSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const objectValidationUrl = `data:text/javascript;base64,${Buffer.from(objectValidationCompiled).toString('base64')}`;
const source = (await readFile(resolve(libRoot, 'catalog-item-publish-handler.ts'), 'utf8')).replace(
  "from '@/lib/catalog-impact-review-guard'",
  `from '${reviewGuardUrl}'`
).replace("from '@/lib/object-validation'", `from '${objectValidationUrl}'`);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { createCatalogItemPublishHandler } = await import(moduleUrl);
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
    variants: [{ variantId: 'm', label: 'M', price: 100, image: '/m.webp', inStock: true }],
    pricingPolicy: { minPrice: 80, suggestedPrice: 100, promoPriceFloor: 85 },
    publicationStatus: 'ready',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeArtwork(overrides = {}) {
  return {
    artworkId: 'art-1',
    authorId: 'artist-1',
    status: 'approved',
    sourceAsset: '/art.webp',
    metadata: { theme: 'nature', category: 'poster', tags: [] },
    submittedAt: '2026-01-01T00:00:00.000Z',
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
    artwork: options.artwork === undefined ? makeArtwork() : options.artwork,
    pendingReview: options.pendingReview ?? null,
    latestReview: options.latestReview ?? null,
    businessIssues: options.businessIssues ?? [],
    publishResult: options.publishResult,
    auditFailure: options.auditFailure ?? false,
    csrfError: options.csrfError ?? null,
    thrownAt: options.thrownAt,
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
    getPendingImpactReviewByEntity: async (_type, id) => {
      calls.push(['pending-review', id]);
      if (state.thrownAt === 'pending-review') throw new Error('review source failure');
      return state.pendingReview;
    },
    getLatestImpactReviewByEntity: async (_type, id) => {
      calls.push(['latest-review', id]);
      if (state.thrownAt === 'latest-review') throw new Error('review source failure');
      return state.latestReview;
    },
    getCatalogItem: async (id) => {
      calls.push(['item', id]);
      if (state.thrownAt === 'item') throw new Error('catalog source failure');
      return state.current;
    },
    getArtwork: async (id) => {
      calls.push(['artwork', id]);
      if (state.thrownAt === 'artwork') throw new Error('artwork source failure');
      return state.artwork;
    },
    validateCatalogItemBusinessRules: (input) => { calls.push(['business-rules', input]); return state.businessIssues; },
    publishCatalogItem: async (input) => {
      calls.push(['publish', input]);
      if (state.thrownAt === 'publish') throw new Error('catalog write failure');
      if (state.publishResult) return state.publishResult;
      const result = {
        kind: 'updated',
        previous: state.current,
        item: makeItem({ publicationStatus: 'published', publishedAt: '2026-01-02T00:00:00.000Z', publicationReason: input.reason }),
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
  const handler = createCatalogItemPublishHandler(deps);
  const invoke = (body = '') => handler(
    new Request('https://example.test/api/catalog-items/item-1/publish', { method: 'POST', body }),
    { params: Promise.resolve({ id: 'item-1' }) }
  );
  return { calls, invoke };
}

test('CSRF, authentication, authorization and body validation stop before catalog reads', async () => {
  const csrf = makeHarness({ csrfError: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  assert.equal((await csrf.invoke()).status, 403);
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = makeHarness({ actor: null });
  assert.equal((await anonymous.invoke()).status, 401);
  assert.ok(!anonymous.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const forbidden = makeHarness({ authorized: false });
  assert.equal((await forbidden.invoke()).status, 403);
  assert.ok(!forbidden.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const tooLarge = makeHarness();
  assert.equal((await tooLarge.invoke(`{"reason":"${'x'.repeat(16 * 1024)}"}`)).status, 413);
  assert.ok(!tooLarge.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const malformed = makeHarness();
  assert.equal((await malformed.invoke('{')).status, 422);
  assert.ok(!malformed.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const invalidPayload = makeHarness();
  assert.equal((await invalidPayload.invoke('{"reason":42}')).status, 422);
  assert.ok(!invalidPayload.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const extraField = makeHarness();
  assert.equal((await extraField.invoke('{"reason":"reviewed","unexpected":true}')).status, 422);
  assert.ok(!extraField.calls.some((call) => Array.isArray(call) && call[0] === 'item'));

  const explicitNull = makeHarness();
  assert.equal((await explicitNull.invoke('null')).status, 422);
  assert.ok(!explicitNull.calls.some((call) => Array.isArray(call) && call[0] === 'item'));
});

test('missing and ineligible catalog items are resolved before governance and artwork reads', async () => {
  const missing = makeHarness({ current: null, pendingReview: { reviewId: 'stale', dueAt: '2026-01-03T00:00:00.000Z' } });
  const missingResponse = await missing.invoke();
  assert.equal(missingResponse.status, 404);
  assert.deepEqual(await missingResponse.json(), { error: 'not_found' });
  assert.deepEqual(missing.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);

  const draft = makeHarness({ current: makeItem({ publicationStatus: 'draft' }) });
  assert.equal((await draft.invoke()).status, 409);
  assert.deepEqual(draft.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);
});

test('already-published retry is idempotent even with a stale pending review and emits no duplicate audit', async () => {
  const harness = makeHarness({
    current: makeItem({ publicationStatus: 'published' }),
    pendingReview: { reviewId: 'review-1', dueAt: '2026-01-03T00:00:00.000Z' },
  });
  const response = await harness.invoke();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal((await response.json()).reused, true);
  assert.deepEqual(harness.calls.filter((call) => Array.isArray(call) && call[0] !== 'read-body').map((call) => call[0]), ['item']);
  assert.equal(harness.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
});

test('pending and rejected impact reviews block writes without audit', async () => {
  const pending = makeHarness({ pendingReview: { reviewId: 'review-1', dueAt: '2026-01-03T00:00:00.000Z' } });
  const pendingResponse = await pending.invoke();
  assert.equal(pendingResponse.status, 409);
  assert.deepEqual(await pendingResponse.json(), {
    error: 'invalid_transition', detail: 'impact_review_pending', reviewId: 'review-1', dueAt: '2026-01-03T00:00:00.000Z',
  });
  assert.equal(pending.calls.some((call) => Array.isArray(call) && ['publish', 'audit'].includes(call[0])), false);

  const rejected = makeHarness({ latestReview: { reviewId: 'review-2', status: 'rejected' } });
  const rejectedResponse = await rejected.invoke();
  assert.equal(rejectedResponse.status, 409);
  assert.equal((await rejectedResponse.json()).detail, 'impact_review_rejected');
  assert.equal(rejected.calls.some((call) => Array.isArray(call) && ['publish', 'audit'].includes(call[0])), false);
});

test('artwork approval and applicability are required before pricing and publication', async () => {
  for (const [artwork, detail] of [
    [null, 'artwork_not_found'],
    [makeArtwork({ status: 'rejected' }), 'rejected_artwork_cannot_be_published'],
    [makeArtwork({ status: 'under_review' }), 'artwork_must_be_approved'],
    [makeArtwork({ metadata: { ...makeArtwork().metadata, applicability: { allowedProductBaseIds: ['hoodie'] } } }), 'artwork_not_allowed_for_product_base'],
    [makeArtwork({ metadata: { ...makeArtwork().metadata, applicability: { blockedProductBaseIds: ['tee'] } } }), 'artwork_blocked_for_product_base'],
  ]) {
    const harness = makeHarness({ artwork });
    const response = await harness.invoke();
    assert.equal(response.status, detail === 'artwork_not_found' ? 404 : 409, detail);
    const body = await response.json();
    assert.equal(body.error, detail === 'artwork_not_found' ? 'artwork_not_found' : 'invalid_transition', detail);
    if (detail !== 'artwork_not_found') assert.equal(body.detail, detail, detail);
    assert.equal(harness.calls.some((call) => Array.isArray(call) && ['publish', 'audit'].includes(call[0])), false, detail);
  }
});

test('pricing and catalog business rules block publication with specific conflicts', async () => {
  for (const [item, detail] of [
    [makeItem({ pricingPolicy: undefined }), 'pricing_policy_required'],
    [makeItem({ pricingPolicy: { minPrice: 100, suggestedPrice: 100, promoPriceFloor: 90 } }), 'promo_floor_below_min_price'],
    [makeItem({ price: 70 }), 'catalog_price_below_min_price'],
    [makeItem({ variants: [{ variantId: 's', label: 'S', price: 70, image: '/s.webp', inStock: true }] }), 'variant_price_below_min_price'],
  ]) {
    const harness = makeHarness({ current: item });
    const response = await harness.invoke();
    assert.equal(response.status, 409, detail);
    assert.equal((await response.json()).detail, detail, detail);
    assert.equal(harness.calls.some((call) => Array.isArray(call) && ['publish', 'audit'].includes(call[0])), false, detail);
  }

  const invalidBusiness = makeHarness({ businessIssues: [{ code: 'minimum_installments_invalid' }] });
  const response = await invalidBusiness.invoke();
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.detail, 'catalog_business_rules_failed');
  assert.deepEqual(body.issues, [{ code: 'minimum_installments_invalid' }]);
  assert.equal(invalidBusiness.calls.some((call) => Array.isArray(call) && call[0] === 'publish'), false);
});

test('successful publication records one audit entry and returns a private no-store projection', async () => {
  const harness = makeHarness();
  const response = await harness.invoke('{"reason":"manual-review"}');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(body.item.publicationStatus, 'published');
  const auditCalls = harness.calls.filter((call) => Array.isArray(call) && call[0] === 'audit');
  assert.equal(auditCalls.length, 1);
  assert.deepEqual(auditCalls[0][1], {
    actor_id: 'curator-1',
    actor_role: 'curator',
    action: 'catalog_item_published',
    entity_type: 'CatalogItem',
    entity_id: 'item-1',
    previous_status: 'ready',
    new_status: 'published',
    reason: 'manual-review',
  });
});

test('store race results preserve 404/409/idempotent responses without duplicate audit', async () => {
  const published = makeItem({ publicationStatus: 'published' });
  for (const [publishResult, expectedStatus, expectedReused] of [
    [{ kind: 'not_found' }, 404, false],
    [{ kind: 'invalid_transition', item: makeItem({ publicationStatus: 'archived' }) }, 409, false],
    [{ kind: 'already_published', item: published }, 200, true],
  ]) {
    const harness = makeHarness({ publishResult });
    const response = await harness.invoke();
    assert.equal(response.status, expectedStatus);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    if (expectedReused) assert.equal((await response.json()).reused, true);
    assert.equal(harness.calls.some((call) => Array.isArray(call) && call[0] === 'audit'), false);
  }
});

test('audit failure after publication is an ambiguous partial result and retry cannot repair its audit', async () => {
  const harness = makeHarness({ auditFailure: true });
  const firstResponse = await harness.invoke();
  assert.equal(firstResponse.status, 503);
  assert.equal((await firstResponse.json()).error, 'catalog_persistence_unavailable');

  const retryResponse = await harness.invoke();
  assert.equal(retryResponse.status, 200);
  assert.equal((await retryResponse.json()).reused, true);
  assert.equal(harness.calls.filter((call) => Array.isArray(call) && call[0] === 'audit').length, 1);
  assert.equal(harness.calls.filter((call) => Array.isArray(call) && call[0] === 'publish').length, 1);
});

test('source or write failures return a generic no-store 503 without leaking details', async () => {
  for (const thrownAt of ['item', 'pending-review', 'latest-review', 'artwork', 'publish']) {
    const harness = makeHarness({ thrownAt });
    const response = await harness.invoke();
    assert.equal(response.status, 503, thrownAt);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const body = await response.json();
    assert.deepEqual(body, { error: 'catalog_persistence_unavailable' });
    assert.doesNotMatch(JSON.stringify(body), /source failure|write failure/);
  }
});
