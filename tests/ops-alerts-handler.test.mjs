import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
let scopeSource = await readFile(resolve(libRoot, 'ops-alert-scope.ts'), 'utf8');
const scopeUrl = dataModule(ts.transpileModule(scopeSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText);
const depsUrl = dataModule(`
  export const NextResponse = { json: (body, init = {}) => Response.json(body, init) };
  export const getActorFromRequest = () => null;
  export const isRbacConfigured = () => false;
  export const appendIntegrationLog = async () => {};
  export const listIntegrationLogs = () => [];
  export const emitOpsOverdueAlert = async () => {};
  export const isOpsAlertOverdue = () => false;
  export const readOpsAlertSla = () => ({ newHours: 2, inProgressHours: 8 });
  export const getOpsAlertState = () => null;
  export const listOpsAlertStates = () => ({});
  export const upsertOpsAlertState = () => ({});
  export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };
`);

let source = await readFile(resolve(libRoot, 'admin-api/ops-alerts.ts'), 'utf8');
for (const moduleName of [
  'next/server', '@/lib/access-control', '@/lib/integration-log-store', '@/lib/ops-alert-overdue-alerts',
  '@/lib/ops-alert-sla', '@/lib/ops-alert-state-store', '@/lib/http-cache',
]) source = source.replaceAll(`from '${moduleName}'`, `from '${depsUrl}'`);
source = source.replaceAll("from '@/lib/ops-alert-scope'", `from '${scopeUrl}'`);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createAdminOpsAlertsHandlers } = await import(dataModule(compiled));

const rows = [
  { id: 'impact-1', action: 'impact_review_notify.created_overdue', createdAt: '2026-01-03T00:00:00.000Z' },
  { id: 'payout-1', action: 'payout_batch_settlement.alert.at_risk', createdAt: '2026-01-02T00:00:00.000Z' },
  { id: 'payout-other', action: 'payout_batch_settlement.alert.at_risk.extra', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'overdue-1', action: 'ops_alerts.alert.overdue', createdAt: '2025-12-31T00:00:00.000Z' },
];

function harness({ configured = true, actor = { actorId: 'a1', actorRole: 'platform_admin' } } = {}) {
  const calls = { rbac: 0, actor: 0, list: [], stateRead: 0, stateList: 0, upsert: [], append: [], emit: [], parse: 0 };
  const handlers = createAdminOpsAlertsHandlers({
    isRbacConfigured: () => { calls.rbac += 1; return configured; },
    getActorFromRequest: () => { calls.actor += 1; return actor; },
    listIntegrationLogs: (filter) => { calls.list.push(filter); return rows.filter(row => row.action.startsWith(filter.actionPrefix)); },
    appendIntegrationLog: async input => { calls.append.push(input); },
    emitOpsOverdueAlert: async summary => { calls.emit.push(summary); },
    isOpsAlertOverdue: () => false,
    readOpsAlertSla: () => ({ newHours: 2, inProgressHours: 8 }),
    getOpsAlertState: id => { calls.stateRead += 1; return { alertId: id, workflowStatus: 'new', owner: '', updatedAt: 'now', updatedBy: 'system' }; },
    listOpsAlertStates: () => { calls.stateList += 1; return {}; },
    upsertOpsAlertState: input => { calls.upsert.push(input); return { ...input, updatedAt: 'now' }; },
  });
  return { ...handlers, calls };
}

const request = (url = 'https://example.test/api/admin/ops-alerts') => new Request(url);
const patchRequest = (body) => {
  const req = new Request('https://example.test/api/admin/ops-alerts/id', { method: 'PATCH' });
  req.json = async () => { throw new Error(`unexpected body read: ${body}`); };
  return req;
};
const validPatch = () => new Request('https://example.test/api/admin/ops-alerts/id', {
  method: 'PATCH', body: JSON.stringify({ workflowStatus: 'in_progress', owner: ' finance ', note: 'checking' }),
  headers: { 'Content-Type': 'application/json' },
});

test('RBAC configuration and actor checks happen before handlers touch data; errors are private no-store', async () => {
  const disabled = harness({ configured: false });
  const disabledResponse = await disabled.handleAdminOpsAlertsGet(request());
  assert.equal(disabledResponse.status, 503);
  assert.equal(disabledResponse.headers.get('cache-control'), 'private, no-store');
  assert.equal(disabled.calls.actor, 0);
  assert.equal(disabled.calls.list.length, 0);

  const anonymous = harness({ actor: null });
  const anonymousResponse = await anonymous.handleAdminOpsAlertsGet(request());
  assert.equal(anonymousResponse.status, 401);
  assert.equal(anonymousResponse.headers.get('cache-control'), 'private, no-store');
  assert.equal(anonymous.calls.list.length, 0);

  const forbidden = harness({ actor: { actorId: 'x', actorRole: 'support_agent' } });
  const forbiddenResponse = await forbidden.handleAdminOpsAlertPatch(patchRequest('ignored'), { params: Promise.resolve({ id: 'payout-1' }) });
  assert.equal(forbiddenResponse.status, 403);
  assert.equal(forbiddenResponse.headers.get('cache-control'), 'private, no-store');
  assert.equal(forbidden.calls.list.length, 0);
  assert.equal(forbidden.calls.stateRead, 0);
});

test('platform admin and finance GET project only their action domains with private cache', async () => {
  const admin = harness();
  const adminResponse = await admin.handleAdminOpsAlertsGet(request());
  const adminBody = await adminResponse.json();
  assert.equal(adminResponse.status, 200);
  assert.equal(adminResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(adminBody.alerts.map(row => row.id), ['impact-1', 'payout-1', 'overdue-1']);
  assert.deepEqual([adminBody.summary.impactAlerts, adminBody.summary.payoutRiskAlerts, adminBody.summary.overdueOpsAlerts], [1, 1, 1]);
  assert.equal(admin.calls.emit.length, 1);

  const finance = harness({ actor: { actorId: 'f1', actorRole: 'finance_admin' } });
  const financeResponse = await finance.handleAdminOpsAlertsGet(request());
  const financeBody = await financeResponse.json();
  assert.equal(financeResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(financeBody.alerts.map(row => row.id), ['payout-1']);
  assert.deepEqual([financeBody.summary.impactAlerts, financeBody.summary.payoutRiskAlerts, financeBody.summary.overdueOpsAlerts], [0, 1, 0]);
  assert.equal(finance.calls.emit.length, 0);
});

test('platform admin keeps full PATCH scope; finance can PATCH exact payout-risk IDs only', async () => {
  const admin = harness();
  const adminResponse = await admin.handleAdminOpsAlertPatch(validPatch(), { params: Promise.resolve({ id: 'any-admin-alert-id' }) });
  assert.equal(adminResponse.status, 200);
  assert.equal(admin.calls.upsert.length, 1);

  const finance = harness({ actor: { actorId: 'f1', actorRole: 'finance_admin' } });
  const allowed = await finance.handleAdminOpsAlertPatch(validPatch(), { params: Promise.resolve({ id: 'payout-1' }) });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('cache-control'), 'private, no-store');
  assert.equal(finance.calls.upsert.length, 1);
  assert.equal(finance.calls.upsert[0].owner, 'finance');
  assert.equal(finance.calls.append.length, 1);

  for (const id of ['impact-1', 'overdue-1', 'payout-other', 'missing']) {
    const denied = harness({ actor: { actorId: 'f1', actorRole: 'finance_admin' } });
    const response = await denied.handleAdminOpsAlertPatch(patchRequest('must not parse'), { params: Promise.resolve({ id }) });
    assert.equal(response.status, 404, id);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(denied.calls.stateRead, 0, id);
    assert.equal(denied.calls.upsert.length, 0, id);
    assert.equal(denied.calls.append.length, 0, id);
  }
});

test('invalid PATCH body for a visible finance alert returns 422 without writes and private no-store', async () => {
  const finance = harness({ actor: { actorId: 'f1', actorRole: 'finance_admin' } });
  const response = await finance.handleAdminOpsAlertPatch(new Request('https://example.test/api/admin/ops-alerts/id', {
    method: 'PATCH', body: JSON.stringify({ workflowStatus: 'bad', owner: '' }), headers: { 'Content-Type': 'application/json' },
  }), { params: Promise.resolve({ id: 'payout-1' }) });
  assert.equal(response.status, 422);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(finance.calls.stateRead, 0);
  assert.equal(finance.calls.upsert.length, 0);
  assert.equal(finance.calls.append.length, 0);
});
