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
  integrationLog: dataModule(`export async function appendIntegrationLog() { throw new Error('unexpected production dependency'); }`),
  dimonaClient: dataModule(`export async function dimonaPing() { throw new Error('unexpected production dependency'); }`),
  httpCache: dataModule(`export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };`),
};

let source = await readFile(resolve(libRoot, 'admin-api/supplier-integrations.ts'), 'utf8');
source = source
  .replace("from 'next/server'", `from '${modules.nextServer}'`)
  .replace("from '@/lib/access-control'", `from '${modules.accessControl}'`)
  .replace("from '@/lib/integration-log-store'", `from '${modules.integrationLog}'`)
  .replace("from '@/lib/dimona-client'", `from '${modules.dimonaClient}'`)
  .replace("from '@/lib/http-cache'", `from '${modules.httpCache}'`);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createAdminSupplierDimonaTestHandler } = await import(dataModule(compiled));

function harness({ configured = true, actor = { actorId: 'admin-1', actorRole: 'platform_admin' }, ping = { ok: true, status: 200, payload: { result: 'ok' } } } = {}) {
  const calls = { actor: 0, ping: 0, audit: [] };
  const handler = createAdminSupplierDimonaTestHandler({
    isRbacConfigured: () => configured,
    getActorFromRequest: () => { calls.actor += 1; return actor; },
    dimonaPing: async () => { calls.ping += 1; return ping; },
    appendIntegrationLog: async entry => { calls.audit.push(entry); },
  });
  return { handler, calls };
}

const request = () => new Request('https://example.test/api/admin/suppliers/integrations/dimona/test', { method: 'POST' });

test('RBAC and actor guards return private no-store responses before ping', async () => {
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
    assert.equal(calls.ping, 0);
    assert.equal(calls.audit.length, 0);
  }
});

test('platform admin ping success and failure are audited and private no-store', async () => {
  const success = harness();
  const successResponse = await success.handler(request());
  assert.equal(successResponse.status, 200);
  assert.deepEqual(await successResponse.json(), { ok: true });
  assert.equal(successResponse.headers.get('cache-control'), 'private, no-store');
  assert.equal(success.calls.ping, 1);
  assert.deepEqual(success.calls.audit, [{ provider: 'dimona', action: 'connectivity.ping', requestPayload: null, responsePayload: { result: 'ok' }, statusCode: 200, success: true, errorMessage: undefined }]);

  const failure = harness({ ping: { ok: false, status: 503, payload: { message: 'provider_unavailable' } } });
  const failureResponse = await failure.handler(request());
  assert.equal(failureResponse.status, 502);
  assert.deepEqual(await failureResponse.json(), { ok: false, error: 'integration_unavailable' });
  assert.equal(failureResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(failure.calls.audit, [{ provider: 'dimona', action: 'connectivity.ping', requestPayload: null, responsePayload: { message: 'provider_unavailable' }, statusCode: 503, success: false, errorMessage: 'dimona_ping_failed' }]);
});
