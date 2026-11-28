import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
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
  'next/server': dataUrl('export const NextResponse = { json: (body, init) => Response.json(body, init) };'),
  '@/lib/access-control': dataUrl(`
    import { canAccessProductionWorkspace, canReadProductionOrder } from '${policyUrl}';
    export { canAccessProductionWorkspace, canReadProductionOrder };
    export const getActorFromRequest = () => globalThis.__productionJobDetailTest.actor;
  `),
  '@/lib/production-store': dataUrl(`export const getProductionJobById = async (id) => {
    const state = globalThis.__productionJobDetailTest;
    state.calls.push(['job', id]);
    return state.job;
  };`),
  '@/lib/order-store': dataUrl(`export const getOrder = async (id) => {
    const state = globalThis.__productionJobDetailTest;
    state.calls.push(['order', id]);
    return state.order;
  };`),
  '@/lib/supplier-dispatch-store': dataUrl(`export const getSupplierDispatchByProductionJobId = (id) => {
    globalThis.__productionJobDetailTest.calls.push(['dispatch', id]);
    return null;
  };`),
  '@/lib/supplier-dispatch-view': dataUrl('export const toSupplierDispatchSummary = () => null;'),
  '@/lib/http-cache': dataUrl("export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };"),
};
const routeSource = await readFile(resolve(root, 'app/api/production-jobs/[id]/route.ts'), 'utf8');
let routeCompiled = ts.transpileModule(routeSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
for (const [specifier, url] of Object.entries(mocks)) {
  routeCompiled = routeCompiled.replaceAll(`'${specifier}'`, `'${url}'`);
}
const { GET } = await import(dataUrl(routeCompiled));
after(() => { delete globalThis.__productionJobDetailTest; });

const job = { productionJobId: 'job-1', orderId: 'order-1', status: 'queued' };
const order = {
  orderId: 'order-1',
  items: [{ orderItemId: 'item-1', catalogItemId: 'catalog-1', variantId: 'variant-1', quantity: 1, supplierId: 'supplier-1', shippingAddress: { city: 'Fortaleza' } }],
};
async function invoke({ actor = { actorId: 'operator-1', actorRole: 'production_operator' }, currentJob = job, currentOrder = order } = {}) {
  const state = { actor, job: currentJob, order: currentOrder, calls: [] };
  globalThis.__productionJobDetailTest = state;
  const response = await GET(new Request('https://example.test/api/production-jobs/job-1'), { params: Promise.resolve({ id: 'job-1' }) });
  return { response, state };
}

test('anonymous and non-production roles cannot probe job existence', async () => {
  const anonymous = await invoke({ actor: null });
  assert.equal(anonymous.response.status, 401);
  assert.deepEqual(anonymous.state.calls, []);

  for (const currentJob of [null, job]) {
    const denied = await invoke({ actor: { actorId: 'customer-1', actorRole: 'customer' }, currentJob });
    assert.equal(denied.response.status, 403);
    assert.deepEqual(await denied.response.json(), { error: 'forbidden' });
    assert.deepEqual(denied.state.calls, []);
  }
});

test('allowed roles keep job and order scope checks', async () => {
  const missing = await invoke({ currentJob: null });
  assert.equal(missing.response.status, 404);
  assert.deepEqual(missing.state.calls, [['job', 'job-1']]);

  const foreignSupplier = await invoke({ actor: { actorId: 'supplier-2', actorRole: 'supplier' } });
  assert.equal(foreignSupplier.response.status, 403);
  assert.deepEqual(foreignSupplier.state.calls, [['job', 'job-1'], ['order', 'order-1']]);

  const owner = await invoke({ actor: { actorId: 'supplier-1', actorRole: 'supplier' } });
  assert.equal(owner.response.status, 200);
  assert.equal(owner.response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(owner.state.calls, [['job', 'job-1'], ['order', 'order-1'], ['dispatch', 'job-1']]);
  const body = await owner.response.json();
  assert.deepEqual(body.operationalContext.supplierIds, ['supplier-1']);
  assert.deepEqual(body.operationalContext.shippingAddress, { city: 'Fortaleza' });
});
