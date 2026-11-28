import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const previousRbac = process.env.RBAC_ACTIVE;
after(() => {
  if (previousRbac === undefined) delete process.env.RBAC_ACTIVE;
  else process.env.RBAC_ACTIVE = previousRbac;
  delete globalThis.__matrixAuditTest;
});
const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const nextUrl = dataUrl('export const NextResponse = { json: (body, init) => Response.json(body, init) };');
const loaded = new Map();

async function loadLib(name) {
  if (loaded.has(name)) return loaded.get(name);
  const source = await readFile(resolve(root, 'lib', `${name}.ts`), 'utf8');
  let compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [, alias] of [...compiled.matchAll(/from ['"]@\/lib\/([^'"]+)['"]/g)]) {
    const url = await loadLib(alias);
    compiled = compiled.replaceAll(`'@/lib/${alias}'`, `'${url}'`);
    compiled = compiled.replaceAll(`"@/lib/${alias}"`, `'${url}'`);
  }
  const url = dataUrl(compiled);
  loaded.set(name, url);
  return url;
}

const policyUrl = await loadLib('access-control');
const mocks = {
  'next/server': nextUrl,
  '@/lib/access-control': dataUrl(`
    import { isRbacConfigured } from '${policyUrl}';
    export { isRbacConfigured };
    export const getActorFromRequest = () => {
      globalThis.__matrixAuditTest.calls.push('actor');
      return globalThis.__matrixAuditTest.actor;
    };
  `),
  '@/lib/registration-store': dataUrl(`export const listRegistrations = async (query) => {
    const state = globalThis.__matrixAuditTest;
    state.calls.push(['registrations', query]);
    return state.registrations;
  };`),
  '@/lib/role-matrix/registration-matrix': dataUrl(`export const evaluateRequiredFieldsCompletion = (_role, source) => ({
    complete: !source.missingFieldsForTest,
    missing: source.missingFieldsForTest ?? [],
  });`),
  '@/lib/catalog-item-store': dataUrl(`export const listCatalogItems = async () => {
    const state = globalThis.__matrixAuditTest;
    state.calls.push('catalog');
    return state.items;
  };`),
  '@/lib/http-cache': dataUrl("export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };"),
};
const handlerSource = await readFile(resolve(root, 'lib/admin-api/matrix-audit.ts'), 'utf8');
let handlerCompiled = ts.transpileModule(handlerSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
for (const [specifier, url] of Object.entries(mocks)) {
  handlerCompiled = handlerCompiled.replaceAll(`'${specifier}'`, `'${url}'`);
}
const handlerUrl = dataUrl(handlerCompiled);
const routeSource = await readFile(resolve(root, 'app/api/admin/matrix-audit/route.ts'), 'utf8');
const routeCompiled = ts.transpileModule(routeSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText.replaceAll("'@/lib/admin-api/matrix-audit'", `'${handlerUrl}'`);
const { GET } = await import(dataUrl(routeCompiled));

const registrations = [{
  userId: 'user-secret', role: 'customer', status: 'incomplete', fullName: 'Private Name', email: 'private@example.test',
  metadata: { missingFieldsForTest: ['phone'] },
}];
const items = [
  { catalogItemId: 'item-drift', publicationStatus: 'ready', price: 40, pricingPolicy: { minPrice: 50, promoPriceFloor: 45 } },
  { catalogItemId: 'item-valid', publicationStatus: 'published', price: 100, pricingPolicy: { minPrice: 50, promoPriceFloor: 50 } },
];
async function invoke({ configured = true, actor = { actorId: 'admin-1', actorRole: 'platform_admin' } } = {}) {
  process.env.RBAC_ACTIVE = configured ? 'true' : 'false';
  const state = { actor, calls: [], registrations, items };
  globalThis.__matrixAuditTest = state;
  const response = await GET(new Request('https://example.test/api/admin/matrix-audit'));
  return { response, state };
}

test('RBAC, authentication and role denials stop before source reads', async () => {
  const disabled = await invoke({ configured: false });
  assert.equal(disabled.response.status, 503);
  assert.deepEqual(disabled.state.calls, []);

  const anonymous = await invoke({ actor: null });
  assert.equal(anonymous.response.status, 401);
  assert.deepEqual(anonymous.state.calls, ['actor']);

  for (const role of ['support_agent', 'finance_admin', 'customer']) {
    const denied = await invoke({ actor: { actorId: `${role}-1`, actorRole: role } });
    assert.equal(denied.response.status, 403, role);
    assert.deepEqual(denied.state.calls, ['actor'], role);
  }
});

test('curator sees catalog drift without querying or receiving registration data', async () => {
  const { response, state } = await invoke({ actor: { actorId: 'curator-1', actorRole: 'curator' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(state.calls, ['actor', 'catalog']);
  const body = await response.json();
  assert.deepEqual(body.summary, { catalogInconsistencies: 1 });
  assert.equal(Object.hasOwn(body, 'registrationDrift'), false);
  assert.equal(JSON.stringify(body).includes('user-secret'), false);
  assert.deepEqual(body.catalogDrift, [{ catalogItemId: 'item-drift', publicationStatus: 'ready', missing: ['promoFloorBelowMin', 'priceBelowMin'] }]);
});

test('platform admin gets both minimal drift projections', async () => {
  const { response, state } = await invoke();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(state.calls, ['actor', ['registrations', { limit: 500 }], 'catalog']);
  const body = await response.json();
  assert.deepEqual(body.summary, { catalogInconsistencies: 1, registrationInconsistencies: 1 });
  assert.deepEqual(body.registrationDrift, [{
    userId: 'user-secret', role: 'customer', status: 'incomplete', complete: false, missingFields: ['phone'],
  }]);
  assert.equal(JSON.stringify(body).includes('private@example.test'), false);
});
