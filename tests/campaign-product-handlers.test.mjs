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

const [handlerUrl, campaignAccessUrl, catalogPresentationUrl] = await Promise.all([
  loadTypeScriptModule('campaign-product-handlers.ts'),
  loadTypeScriptModule('campaign-access.ts'),
  loadTypeScriptModule('catalog-presentation.ts'),
]);
const { createCampaignProductPostHandler, createCampaignProductDeleteHandler } = await import(handlerUrl);
const { canManageCampaignProducts, isCampaignProductMutableStatus } = await import(campaignAccessUrl);
const { getCatalogDisplayPrice } = await import(catalogPresentationUrl);

const campaign = {
  campaignId: 'campaign-1',
  organizationId: 'org-1',
  name: 'Campaign',
  description: 'Description',
  budget: 1000,
  progressivePriceRule: 'fixed',
  status: 'draft',
  createdBy: 'owner-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const item = {
  catalogItemId: 'item-1',
  name: 'Product',
  price: 100,
  image: '/product.webp',
  variants: [{ inStock: true, price: 130 }],
  publicationStatus: 'published',
};

function makeHandler(overrides = {}) {
  const calls = { getCampaign: 0, getCatalogItem: 0, linkCampaignProduct: 0, appendAuditLog: 0 };
  const deps = {
    getActor: () => ({ actorId: 'owner-1', actorRole: 'community_manager' }),
    isRbacActive: () => true,
    sameOriginMutationErrorResponse: () => null,
    getCampaign: async () => {
      calls.getCampaign += 1;
      return campaign;
    },
    canManageCampaignProducts,
    registrationActionErrorResponse: async () => null,
    isCampaignProductMutableStatus,
    readJsonRequest: async (request) => ({ ok: true, value: await request.json() }),
    jsonRequestErrorResponse: (reason) => ({ error: reason, status: 422 }),
    getCatalogItem: async () => {
      calls.getCatalogItem += 1;
      return item;
    },
    linkCampaignProduct: async (input) => {
      calls.linkCampaignProduct += 1;
      return {
        reused: false,
        link: {
          campaignProductId: 'link-1',
          campaignId: input.campaignId,
          catalogItemId: input.catalogItemId,
          linkedBy: input.linkedBy,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      };
    },
    appendAuditLog: () => {
      calls.appendAuditLog += 1;
    },
    getCatalogDisplayPrice,
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
    ...overrides,
  };
  return { handler: createCampaignProductPostHandler(deps), calls };
}

function makeRequest(payload = { catalogItemId: 'item-1' }) {
  return new Request('https://shop.test/api/campaigns/campaign-1/products', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

function makeDeleteHandler(overrides = {}) {
  const calls = { getCampaign: 0, readJsonRequest: 0, unlinkCampaignProduct: 0, appendAuditLog: 0 };
  const unlinkInputs = [];
  const auditEntries = [];
  const deps = {
    getActor: () => ({ actorId: 'owner-1', actorRole: 'community_manager' }),
    isRbacActive: () => true,
    sameOriginMutationErrorResponse: () => null,
    getCampaign: async () => {
      calls.getCampaign += 1;
      return campaign;
    },
    canManageCampaignProducts,
    isCampaignProductMutableStatus,
    readJsonRequest: async (request) => {
      calls.readJsonRequest += 1;
      return { ok: true, value: await request.json() };
    },
    jsonRequestErrorResponse: (reason) => ({ error: reason, status: 422 }),
    unlinkCampaignProduct: async (input) => {
      calls.unlinkCampaignProduct += 1;
      unlinkInputs.push(input);
      return {
        removed: true,
        link: {
          campaignProductId: 'link-1',
          campaignId: input.campaignId,
          catalogItemId: input.catalogItemId,
          linkedBy: 'owner-1',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      };
    },
    appendAuditLog: (entry) => {
      calls.appendAuditLog += 1;
      auditEntries.push(entry);
    },
    json: (body, init) => Response.json(body, init),
    privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
    ...overrides,
  };
  return { handler: createCampaignProductDeleteHandler(deps), calls, unlinkInputs, auditEntries };
}

function makeDeleteRequest(payload = { catalogItemId: 'item-1' }) {
  return new Request('https://shop.test/api/campaigns/campaign-1/products', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

test('unauthenticated requests stop before campaign lookup', async () => {
  const { handler, calls } = makeHandler({ getActor: () => null });
  const response = await handler(makeRequest(), 'campaign-1');

  assert.equal(response.status, 401);
  assert.equal(calls.getCampaign, 0);
  assert.equal(calls.getCatalogItem, 0);
  assert.equal(calls.linkCampaignProduct, 0);
});

test('same-origin rejection stops before actor resolution or campaign lookup', async () => {
  let actorReads = 0;
  const { handler, calls } = makeHandler({
    getActor: () => {
      actorReads += 1;
      return { actorId: 'owner-1', actorRole: 'community_manager' };
    },
    sameOriginMutationErrorResponse: () => Response.json({ error: 'cross_origin_request' }, { status: 403 }),
  });
  const response = await handler(makeRequest(), 'campaign-1');
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.error, 'cross_origin_request');
  assert.equal(actorReads, 0);
  assert.equal(calls.getCampaign, 0);
  assert.equal(calls.linkCampaignProduct, 0);
});

test('a community manager without ownership is denied before catalog lookup or linking', async () => {
  const { handler, calls } = makeHandler({ getActor: () => ({ actorId: 'other-user', actorRole: 'community_manager' }) });
  const response = await handler(makeRequest(), 'campaign-1');

  assert.equal(response.status, 403);
  assert.equal(calls.getCampaign, 1);
  assert.equal(calls.getCatalogItem, 0);
  assert.equal(calls.linkCampaignProduct, 0);
  assert.equal(calls.appendAuditLog, 0);
});

test('incomplete registration blocks the owner before catalog lookup or linking', async () => {
  const eligibilityError = Response.json({ error: 'terms_not_accepted' }, { status: 403 });
  const { handler, calls } = makeHandler({ registrationActionErrorResponse: async () => eligibilityError });
  const response = await handler(makeRequest(), 'campaign-1');

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'terms_not_accepted' });
  assert.equal(calls.getCatalogItem, 0);
  assert.equal(calls.linkCampaignProduct, 0);
});

test('a locked campaign stops before the request body is read', async () => {
  const { handler, calls } = makeHandler({
    getCampaign: async () => ({ ...campaign, status: 'active' }),
    readJsonRequest: async () => {
      throw new Error('request body must not be read for locked campaign');
    },
  });
  const response = await handler(makeRequest(), 'campaign-1');
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.detail, 'campaign_products_locked');
  assert.equal(calls.getCatalogItem, 0);
  assert.equal(calls.linkCampaignProduct, 0);
});

test('the campaign owner links a published item and receives presentation price without changing base price', async () => {
  const { handler, calls } = makeHandler();
  const response = await handler(makeRequest(), 'campaign-1');
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(body.link.item.price, 100);
  assert.equal(body.link.item.displayPrice, 130);
  assert.equal(calls.getCatalogItem, 1);
  assert.equal(calls.linkCampaignProduct, 1);
  assert.equal(calls.appendAuditLog, 1);
});

test('reusing an existing link does not append a duplicate audit event', async () => {
  let linkCalls = 0;
  const { handler, calls } = makeHandler({
    linkCampaignProduct: async (input) => {
      linkCalls += 1;
      return {
        reused: true,
        link: {
          campaignProductId: 'link-1',
          campaignId: input.campaignId,
          catalogItemId: input.catalogItemId,
          linkedBy: input.linkedBy,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      };
    },
  });
  const response = await handler(makeRequest(), 'campaign-1');

  assert.equal(response.status, 200);
  assert.equal(linkCalls, 1);
  assert.equal(calls.appendAuditLog, 0);
});

test('DELETE CSRF rejection stops before actor resolution or campaign lookup', async () => {
  let actorReads = 0;
  const { handler, calls } = makeDeleteHandler({
    getActor: () => {
      actorReads += 1;
      return { actorId: 'owner-1', actorRole: 'community_manager' };
    },
    sameOriginMutationErrorResponse: () => Response.json({ error: 'cross_origin_request' }, { status: 403 }),
  });
  const response = await handler(makeDeleteRequest(), 'campaign-1');

  assert.equal(response.status, 403);
  assert.equal(actorReads, 0);
  assert.equal(calls.getCampaign, 0);
  assert.equal(calls.unlinkCampaignProduct, 0);
});

test('DELETE unauthenticated request stops before campaign lookup', async () => {
  const { handler, calls } = makeDeleteHandler({ getActor: () => null });
  const response = await handler(makeDeleteRequest(), 'campaign-1');

  assert.equal(response.status, 401);
  assert.equal(calls.getCampaign, 0);
  assert.equal(calls.unlinkCampaignProduct, 0);
});

test('DELETE denies a non-owner before parsing or unlinking', async () => {
  const { handler, calls } = makeDeleteHandler({ getActor: () => ({ actorId: 'other-user', actorRole: 'community_manager' }) });
  const response = await handler(makeDeleteRequest(), 'campaign-1');

  assert.equal(response.status, 403);
  assert.equal(calls.getCampaign, 1);
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.unlinkCampaignProduct, 0);
  assert.equal(calls.appendAuditLog, 0);
});

test('DELETE from a locked campaign stops before parsing or unlinking', async () => {
  const { handler, calls } = makeDeleteHandler({
    getCampaign: async () => {
      calls.getCampaign += 1;
      return { ...campaign, status: 'active' };
    },
    readJsonRequest: async () => {
      throw new Error('request body must not be read for locked campaign');
    },
  });
  const response = await handler(makeDeleteRequest(), 'campaign-1');
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.detail, 'campaign_products_locked');
  assert.equal(calls.readJsonRequest, 0);
  assert.equal(calls.unlinkCampaignProduct, 0);
});

test('DELETE invalid payload stops before unlinking', async () => {
  const { handler, calls } = makeDeleteHandler();
  const response = await handler(makeDeleteRequest({ catalogItemId: '   ' }), 'campaign-1');

  assert.equal(response.status, 422);
  assert.equal(calls.unlinkCampaignProduct, 0);
  assert.equal(calls.appendAuditLog, 0);
});

test('DELETE missing link returns 404 and does not append audit', async () => {
  const { handler, calls } = makeDeleteHandler({
    unlinkCampaignProduct: async () => {
      calls.unlinkCampaignProduct += 1;
      return { removed: false, link: null };
    },
  });
  const response = await handler(makeDeleteRequest(), 'campaign-1');

  assert.equal(response.status, 404);
  assert.equal(calls.unlinkCampaignProduct, 1);
  assert.equal(calls.appendAuditLog, 0);
});

test('DELETE unlinks only the requested item and writes audit after success', async () => {
  const { handler, calls, unlinkInputs, auditEntries } = makeDeleteHandler();
  const response = await handler(makeDeleteRequest({ catalogItemId: ' item-2 ' }), 'campaign-1');
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(unlinkInputs, [{ campaignId: 'campaign-1', catalogItemId: 'item-2' }]);
  assert.equal(body.link.catalogItemId, 'item-2');
  assert.equal(calls.appendAuditLog, 1);
  assert.equal(auditEntries[0].actor_id, 'owner-1');
  assert.equal(auditEntries[0].action, 'campaign.product_unlinked');
});
