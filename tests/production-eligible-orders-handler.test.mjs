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
    import { hasGlobalProductionScope } from '${policyUrl}';
    export { hasGlobalProductionScope };
    export const getActorFromRequest = () => globalThis.__productionEligibleOrdersTest.actor;
  `),
  '@/lib/order-store': dataUrl(`export const listOrders = async () => {
    const state = globalThis.__productionEligibleOrdersTest;
    state.calls.push(['orders']);
    return state.orders;
  };`),
  '@/lib/production-store': dataUrl(`export const getProductionJobByOrderId = async (orderId) => {
    const state = globalThis.__productionEligibleOrdersTest;
    state.calls.push(['job', orderId]);
    return state.jobs[orderId] ?? null;
  };`),
  '@/lib/http-cache': dataUrl("export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };"),
};
const routeSource = await readFile(resolve(root, 'app/api/production-jobs/eligible-orders/route.ts'), 'utf8');
let routeCompiled = ts.transpileModule(routeSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
for (const [specifier, url] of Object.entries(mocks)) {
  routeCompiled = routeCompiled.replaceAll(`'${specifier}'`, `'${url}'`);
}
const { GET } = await import(dataUrl(routeCompiled));
after(() => { delete globalThis.__productionEligibleOrdersTest; });

const orders = [
  { orderId: 'paid-new', createdAt: '2026-11-11T10:00:00Z', status: 'paid', customerId: 'private-1', total: 100, items: [{ shippingAddress: { street: 'Private' } }] },
  { orderId: 'paid-queued', createdAt: '2026-11-11T09:00:00Z', status: 'paid', customerId: 'private-2', items: [{}, {}] },
  { orderId: 'placed', createdAt: '2026-11-11T08:00:00Z', status: 'placed', customerId: 'private-3', items: [{}] },
];

async function invoke(actor) {
  const state = { actor, orders, jobs: { 'paid-queued': { productionJobId: 'job-1' } }, calls: [] };
  globalThis.__productionEligibleOrdersTest = state;
  const response = await GET(new Request('https://example.test/api/production-jobs/eligible-orders'));
  return { response, state };
}

test('denies anonymous and non-global roles before reading orders', async () => {
  const anonymous = await invoke(null);
  assert.equal(anonymous.response.status, 401);
  assert.deepEqual(anonymous.state.calls, []);

  for (const actorRole of ['customer', 'supplier', 'support_agent', 'finance_admin']) {
    const denied = await invoke({ actorId: `${actorRole}-1`, actorRole });
    assert.equal(denied.response.status, 403);
    assert.deepEqual(await denied.response.json(), { error: 'forbidden' });
    assert.deepEqual(denied.state.calls, []);
  }
});

test('operator and admin receive only paid orders without jobs and a minimal no-store projection', async () => {
  for (const actorRole of ['production_operator', 'platform_admin']) {
    const { response, state } = await invoke({ actorId: `${actorRole}-1`, actorRole });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), {
      ok: true,
      orders: [{ orderId: 'paid-new', createdAt: '2026-11-11T10:00:00Z', itemCount: 1 }],
    });
    assert.deepEqual(state.calls, [['orders'], ['job', 'paid-new'], ['job', 'paid-queued']]);
  }
});
