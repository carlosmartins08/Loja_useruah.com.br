import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const dataModule = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const modules = {
  nextServer: dataModule(`export class NextResponse extends Response { static json(body, init = {}) { const headers = new Headers(init.headers); headers.set('Content-Type', 'application/json'); return new NextResponse(JSON.stringify(body), { ...init, headers }); } }`),
  accessControl: dataModule(`export function getActorFromRequest() { throw new Error('unexpected production dependency'); } export function isRbacConfigured() { throw new Error('unexpected production dependency'); }`),
  supplierIntelligence: dataModule(`export async function buildSupplierIntelligence() { throw new Error('unexpected production dependency'); }`),
  httpCache: dataModule(`export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };`),
};

let source = await readFile(resolve(libRoot, 'admin-api/supplier-intelligence.ts'), 'utf8');
source = source
  .replace("from 'next/server'", `from '${modules.nextServer}'`)
  .replace("from '@/lib/access-control'", `from '${modules.accessControl}'`)
  .replace("from '@/lib/supplier-intelligence'", `from '${modules.supplierIntelligence}'`)
  .replace("from '@/lib/http-cache'", `from '${modules.httpCache}'`);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createAdminSupplierIntelligenceGetHandler } = await import(dataModule(compiled));

const rows = [{
  supplierId: 'supplier-1',
  orders: 4,
  totalGross: 1200,
  avgTicket: 300,
  avgLeadTimeDays: 5,
  onTimeRate: 0.9,
  competitivenessScore: 82,
  alerts: ['late_dispatch'],
}];

function harness({ configured = true, actor = { actorId: 'admin-1', actorRole: 'platform_admin' } } = {}) {
  const calls = { actor: 0, build: [] };
  const handler = createAdminSupplierIntelligenceGetHandler({
    isRbacConfigured: () => configured,
    getActorFromRequest: () => { calls.actor += 1; return actor; },
    buildSupplierIntelligence: async supplierId => { calls.build.push(supplierId); return rows; },
  });
  return { handler, calls };
}

const request = (query = '') => new Request(`https://example.test/api/admin/suppliers/intelligence${query}`);

test('RBAC and actor guards return private no-store responses before aggregation', async () => {
  const cases = [
    { options: { configured: false }, status: 503, error: 'service_unavailable', actorCalls: 0 },
    { options: { actor: null }, status: 401, error: 'unauthorized', actorCalls: 1 },
    { options: { actor: { actorId: 'support-1', actorRole: 'support_agent' } }, status: 403, error: 'forbidden', actorCalls: 1 },
  ];
  for (const { options, status, error, actorCalls } of cases) {
    const { handler, calls } = harness(options);
    const response = await handler(request());
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(calls.actor, actorCalls);
    assert.deepEqual(calls.build, []);
  }
});

test('finance sees financial metrics only; platform admin also sees operational metrics', async () => {
  const finance = harness({ actor: { actorId: 'finance-1', actorRole: 'finance_admin' } });
  const financeResponse = await finance.handler(request('?supplierId=%20supplier-1%20'));
  assert.equal(financeResponse.status, 200);
  assert.equal(financeResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await financeResponse.json(), {
    ok: true,
    suppliers: [{
      supplierId: 'supplier-1',
      lineItemCount: 4,
      grossItemValueAcrossAllOrderStates: 1200,
      averageLineItemGrossAcrossAllOrderStates: 300,
    }],
  });
  assert.deepEqual(finance.calls.build, ['supplier-1']);

  const admin = harness();
  const adminResponse = await admin.handler(request());
  assert.equal(adminResponse.status, 200);
  assert.equal(adminResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await adminResponse.json(), {
    ok: true,
    suppliers: [{
      supplierId: 'supplier-1',
      lineItemCount: 4,
      grossItemValueAcrossAllOrderStates: 1200,
      averageLineItemGrossAcrossAllOrderStates: 300,
      avgLeadTimeDays: 5,
      onTimeRate: 0.9,
      competitivenessScore: 82,
      alerts: ['late_dispatch'],
    }],
  });
  assert.deepEqual(admin.calls.build, [undefined]);
});
