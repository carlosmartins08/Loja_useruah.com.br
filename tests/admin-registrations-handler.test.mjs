import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');

function dataModule(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
}

const modules = {
  nextServer: dataModule(`
    export class NextResponse extends Response {
      static json(body, init = {}) {
        const headers = new Headers(init.headers);
        headers.set('Content-Type', 'application/json');
        return new NextResponse(JSON.stringify(body), { ...init, headers });
      }
    }
  `),
  authSession: dataModule(`
    const roles = new Set(['customer', 'artist', 'community_manager', 'supplier', 'production_operator', 'curator', 'support_agent', 'finance_admin', 'platform_admin', 'affiliate']);
    export function isUserRole(value) { return roles.has(value); }
  `),
  accessControl: dataModule(`
    export function getActorFromRequest() { throw new Error('default actor dependency should not be called'); }
    export function isRbacConfigured() { throw new Error('default RBAC dependency should not be called'); }
  `),
  registrationStore: dataModule(`
    export async function listRegistrationsPage() { throw new Error('default list dependency should not be called'); }
    export async function listRegistrations() { throw new Error('default export list dependency should not be called'); }
  `),
  auditLogStore: dataModule(`
    export function appendAuditLog() { throw new Error('default audit dependency should not be called'); }
  `),
  permissionMatrix: dataModule(`
    export function canReadRegistrationQueue(role) { return role === 'platform_admin'; }
  `),
  httpCache: dataModule(`
    export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };
  `),
};

let accessSource = await readFile(resolve(libRoot, 'admin-api/registration-queue-access.ts'), 'utf8');
accessSource = accessSource
  .replace("from 'next/server'", `from '${modules.nextServer}'`)
  .replace("from '@/lib/access-control'", `from '${modules.accessControl}'`)
  .replace("from '@/lib/role-matrix/permission-matrix'", `from '${modules.permissionMatrix}'`)
  .replace("from '@/lib/http-cache'", `from '${modules.httpCache}'`);
const accessCompiled = ts.transpileModule(accessSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const accessModuleUrl = dataModule(accessCompiled);
const { createRegistrationQueueAccessGuard } = await import(accessModuleUrl);

let source = await readFile(resolve(libRoot, 'admin-api/registrations.ts'), 'utf8');
source = source
  .replace("from 'next/server'", `from '${modules.nextServer}'`)
  .replace("from '@/lib/auth-session'", `from '${modules.authSession}'`)
  .replace("from '@/lib/registration-store'", `from '${modules.registrationStore}'`)
  .replace("from '@/lib/admin-api/registration-queue-access'", `from '${accessModuleUrl}'`)
  .replace("from '@/lib/http-cache'", `from '${modules.httpCache}'`);

const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = dataModule(compiled);
const { createAdminRegistrationsGetHandler } = await import(moduleUrl);

let exportSource = await readFile(resolve(libRoot, 'admin-api/registrations-export.ts'), 'utf8');
exportSource = exportSource
  .replace("from 'next/server'", `from '${modules.nextServer}'`)
  .replace("from '@/lib/audit-log-store'", `from '${modules.auditLogStore}'`)
  .replace("from '@/lib/auth-session'", `from '${modules.authSession}'`)
  .replace("from '@/lib/registration-store'", `from '${modules.registrationStore}'`)
  .replace("from '@/lib/http-cache'", `from '${modules.httpCache}'`)
  .replace("from '@/lib/admin-api/registration-queue-access'", `from '${accessModuleUrl}'`);
const exportCompiled = ts.transpileModule(exportSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exportModuleUrl = dataModule(exportCompiled);
const { createAdminRegistrationsExportGetHandler } = await import(exportModuleUrl);

function makeAuthorization({ configured = true, actor = null, calls = { actor: 0 } } = {}) {
  const authorize = createRegistrationQueueAccessGuard({
    isRbacConfigured: () => configured,
    getActorFromRequest: () => {
      calls.actor += 1;
      return actor;
    },
  });
  return { authorize, calls };
}

function makeHandler({ configured = true, actor = null, page } = {}) {
  const calls = { actor: 0, list: [] };
  const { authorize } = makeAuthorization({ configured, actor, calls });
  const handler = createAdminRegistrationsGetHandler({
    authorize,
    listRegistrationsPage: async (input) => {
      calls.list.push(input);
      return page ?? { rows: [], total: 0, limit: input.limit, offset: input.offset };
    },
  });
  return { handler, calls };
}

test('returns controlled private 503 and never reads registrations without RBAC configuration', async () => {
  const { handler, calls } = makeHandler({ configured: false });
  const response = await handler(new Request('https://example.test/api/admin/registrations'));

  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { error: 'service_unavailable' });
  assert.equal(calls.actor, 0);
  assert.deepEqual(calls.list, []);
});

test('returns 401 for missing actor before reading the queue', async () => {
  const { handler, calls } = makeHandler({ actor: null });
  const response = await handler(new Request('https://example.test/api/admin/registrations'));

  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { error: 'unauthorized' });
  assert.deepEqual(calls.list, []);
});

test('returns 403 for support_agent before reading the queue', async () => {
  const { handler, calls } = makeHandler({ actor: { actorId: 'support-1', actorRole: 'support_agent' } });
  const response = await handler(new Request('https://example.test/api/admin/registrations'));

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { error: 'forbidden' });
  assert.deepEqual(calls.list, []);
});

test('platform_admin receives bounded paging, recognized filters, and only allowlisted metadata', async () => {
  const registration = {
    userId: 'customer-1',
    fullName: 'Cliente Exemplo',
    email: 'cliente@example.test',
    metadata: {
      lastActionAt: '2026-10-31T10:00:00.000Z',
      lastActionReason: 'reviewed',
      privateNote: 'must not be exposed',
    },
  };
  const { handler, calls } = makeHandler({
    actor: { actorId: 'admin-1', actorRole: 'platform_admin' },
    page: { rows: [registration], total: 350, limit: 200, offset: 0 },
  });
  const response = await handler(new Request(
    'https://example.test/api/admin/registrations?status=pending_review&role=artist&limit=999&offset=-2',
  ));

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(calls.list, [{ status: 'pending_review', role: 'artist', limit: 200, offset: 0 }]);
  assert.deepEqual(await response.json(), {
    ok: true,
    registrations: [{
      ...registration,
      metadata: { lastActionAt: '2026-10-31T10:00:00.000Z', lastActionReason: 'reviewed' },
    }],
    pagination: { total: 350, limit: 200, offset: 0, hasNext: true, hasPrev: false },
  });
});

test('invalid status and role filters are ignored and fractional paging is normalized', async () => {
  const { handler, calls } = makeHandler({ actor: { actorId: 'admin-1', actorRole: 'platform_admin' } });
  const response = await handler(new Request(
    'https://example.test/api/admin/registrations?status=unknown&role=unknown&limit=1.6&offset=2.4',
  ));

  assert.equal(response.status, 200);
  assert.deepEqual(calls.list, [{ status: undefined, role: undefined, limit: 2, offset: 2 }]);
});

test('registration export fails closed before listing or auditing when the actor lacks queue permission', async () => {
  const calls = { actor: 0, list: [], audit: [] };
  const { authorize } = makeAuthorization({ actor: { actorId: 'support-1', actorRole: 'support_agent' }, calls });
  const handler = createAdminRegistrationsExportGetHandler({
    authorize,
    listRegistrations: async (input) => {
      calls.list.push(input);
      return [];
    },
    appendAuditLog: (event) => calls.audit.push(event),
  });
  const response = await handler(new Request('https://example.test/api/admin/registrations/export'));

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { error: 'forbidden' });
  assert.deepEqual(calls.list, []);
  assert.deepEqual(calls.audit, []);
});

test('registration export caps rows, filters critical registrations, neutralizes formulas, and audits only metadata', async () => {
  const old = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const rows = [
    {
      registrationId: 'reg-1', userId: 'customer-1', fullName: '=1+1', email: 'a,b@example.test',
      role: 'customer', persona: 'ALMA', status: 'incomplete', updatedAt: old, createdAt: old,
      metadata: { lastReminderAt: '+cmd', lastReminderBy: 'Ops "One"', lastActionType: 'set_status', lastActionReason: '＝1+1', privateNote: 'omit' },
    },
    {
      registrationId: 'reg-2', userId: 'customer-2', fullName: 'Recent', email: 'recent@example.test',
      role: 'customer', persona: 'ALMA', status: 'incomplete', updatedAt: recent, createdAt: old, metadata: {},
    },
    {
      registrationId: 'reg-3', userId: 'customer-3', fullName: 'Active', email: 'active@example.test',
      role: 'customer', persona: 'ALMA', status: 'active', updatedAt: old, createdAt: old, metadata: {},
    },
  ];
  const calls = { actor: 0, list: [], audit: [] };
  const { authorize } = makeAuthorization({ actor: { actorId: 'admin-1', actorRole: 'platform_admin' }, calls });
  const handler = createAdminRegistrationsExportGetHandler({
    authorize,
    listRegistrations: async (input) => {
      calls.list.push(input);
      return rows;
    },
    appendAuditLog: (event) => calls.audit.push(event),
  });
  const response = await handler(new Request(
    'https://example.test/api/admin/registrations/export?status=incomplete&role=customer&quick=critical&limit=9000',
  ));
  const csv = await response.text();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Content-Type'), 'text/csv; charset=utf-8');
  assert.match(response.headers.get('Content-Disposition') ?? '', /^attachment; filename="registrations_queue_\d{4}-\d{2}-\d{2}\.csv"$/);
  assert.deepEqual(calls.list, [{ status: 'incomplete', role: 'customer', limit: 2000 }]);
  assert.match(csv, /"\t=1\+1","a,b@example\.test"/);
  assert.match(csv, /"\t\+cmd","Ops ""One""","set_status","\t＝1\+1"/);
  assert.doesNotMatch(csv, /Recent|Active|privateNote/);
  assert.equal(calls.audit.length, 1);
  assert.deepEqual(calls.audit[0], {
    actor_id: 'admin-1',
    actor_role: 'platform_admin',
    action: 'auth.registration.queue_exported',
    entity_type: 'registration_queue',
    entity_id: 'filtered_export',
    previous_status: 'none',
    new_status: 'exported',
    reason: 'status:incomplete;role:customer;quick:critical;count:1;limit:2000',
  });
  assert.doesNotMatch(JSON.stringify(calls.audit), /customer-1|a,b@example\.test|=1\+1/);
});

test('registration export neutralizes each full-width formula prefix', async () => {
  const { authorize } = makeAuthorization({ actor: { actorId: 'admin-1', actorRole: 'platform_admin' } });
  const handler = createAdminRegistrationsExportGetHandler({
    authorize,
    listRegistrations: async () => [{
      registrationId: 'reg-fullwidth',
      userId: 'user-fullwidth',
      fullName: '＋SUM(A1:A2)',
      email: '－1+1',
      role: 'customer',
      persona: '＠SUM(A1:A2)',
      status: 'active',
      updatedAt: '2026-10-31T00:00:00.000Z',
      createdAt: '2026-10-30T00:00:00.000Z',
      metadata: { lastActionReason: '＝1+1' },
    }],
    appendAuditLog: () => undefined,
  });
  const response = await handler(new Request('https://example.test/api/admin/registrations/export'));
  const csv = await response.text();

  assert.equal(response.status, 200);
  assert.match(csv, /"\t＋SUM\(A1:A2\)"/);
  assert.match(csv, /"\t－1\+1"/);
  assert.match(csv, /"\t＠SUM\(A1:A2\)"/);
  assert.match(csv, /"\t＝1\+1"/);
});
