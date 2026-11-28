import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
async function loadTs(path) {
  const source = await readFile(resolve(libRoot, path), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const [{ createTicketReplyHandler }, { readJsonRequest, jsonRequestErrorResponse }, { toTicketApiView }, { statusAfterTicketReply }] = await Promise.all([
  loadTs('ticket-reply-handler.ts'), loadTs('json-request.ts'), loadTs('ticket-api-view.ts'), loadTs('ticket-status.ts'),
]);
const customer = { actorId: 'customer-1', actorRole: 'customer' };
const ticket = (status = 'open', messages = []) => ({
  ticketId: 'ticket-1', orderId: 'order-1', customerId: 'customer-1', subject: 'Ajuda', status,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', messages,
});

function harness(options = {}) {
  const calls = [];
  const state = { actor: options.actor === undefined ? customer : options.actor, allowed: options.allowed ?? true, current: options.current === undefined ? ticket() : options.current, appended: options.appended, throwAt: options.throwAt, auditFails: options.auditFails ?? false, csrf: options.csrf ?? null };
  const handler = createTicketReplyHandler({
    sameOriginMutationErrorResponse: () => { calls.push('csrf'); return state.csrf; },
    getActor: () => { calls.push('actor'); return state.actor; },
    canReadTicketByCustomerId: () => { calls.push('scope'); return state.allowed; },
    getTicket: async (id) => { calls.push(['read', id]); if (state.throwAt === 'read') throw new Error('store unavailable'); return state.current; },
    readJsonRequest,
    jsonRequestErrorResponse,
    appendTicketReply: async (input) => {
      calls.push(['append', input]);
      if (state.throwAt === 'append') throw new Error('store unavailable');
      if (state.appended !== undefined) return state.appended;
      const now = '2026-01-02T00:00:00.000Z';
      let status = state.current.status;
      if (status === 'resolved' && input.actorRole === 'customer') status = 'open';
      else if (status === 'open' && ['support_agent', 'platform_admin'].includes(input.actorRole)) status = 'in_progress';
      state.current = { ...state.current, status, updatedAt: now, messages: [...state.current.messages, { id: 'message-1', actorId: input.actorId, actorRole: input.actorRole, message: input.message, createdAt: now }] };
      return state.current;
    },
    appendAuditLog: (entry) => { calls.push(['audit', entry]); if (state.auditFails || state.throwAt === 'audit') throw new Error('audit unavailable'); },
    toTicketApiView,
    json: (body, init) => Response.json(body, init), privateNoStoreHeaders: { 'Cache-Control': 'private, no-store' },
  });
  const invoke = (payload = { message: 'Minha resposta' }) => handler(new Request('https://example.test/api/tickets/ticket-1/reply', {
    method: 'POST', body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  }), { params: Promise.resolve({ id: 'ticket-1' }) });
  return { calls, state, invoke };
}

test('CSRF, actor and ticket ownership stop before body parsing or mutation', async () => {
  const csrf = harness({ csrf: Response.json({ error: 'csrf_rejected' }, { status: 403 }) });
  const csrfResponse = await csrf.invoke();
  assert.equal(csrfResponse.status, 403);
  assert.equal(csrfResponse.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(csrf.calls, ['csrf']);

  const anonymous = harness({ actor: null });
  assert.equal((await anonymous.invoke()).status, 401);
  assert.deepEqual(anonymous.calls, ['csrf', 'actor']);

  const foreign = harness({ allowed: false });
  assert.equal((await foreign.invoke()).status, 404);
  assert.deepEqual(foreign.calls.map((call) => Array.isArray(call) ? call[0] : call), ['csrf', 'actor', 'read', 'scope']);
});

test('missing tickets, invalid JSON, invalid messages and oversized payloads do not append or audit', async () => {
  const missing = harness({ current: null });
  assert.equal((await missing.invoke()).status, 404);
  for (const payload of ['{', '[]', {}, { message: '  ' }, { message: 42 }]) {
    const invalid = harness();
    assert.equal((await invalid.invoke(payload)).status, 422);
    assert.equal(invalid.calls.some((call) => Array.isArray(call) && ['append', 'audit'].includes(call[0])), false);
  }
  const oversized = harness();
  assert.equal((await oversized.invoke({ message: 'x'.repeat(16 * 1024) })).status, 413);
});

test('reply preserves actor scope, returns role projection, and audits one successful append', async () => {
  const run = harness({ current: ticket('resolved') });
  const response = await run.invoke({ message: '  Reabrindo com mais detalhes  ' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const body = await response.json();
  assert.equal(body.ticket.status, 'open');
  assert.equal(body.ticket.customerId, undefined);
  assert.equal(body.ticket.messages.at(-1).actorId, undefined);
  assert.deepEqual(run.calls.find((call) => Array.isArray(call) && call[0] === 'append')[1], {
    ticketId: 'ticket-1', actorId: 'customer-1', actorRole: 'customer', message: '  Reabrindo com mais detalhes  ',
  });
  assert.equal(run.calls.find((call) => Array.isArray(call) && call[0] === 'audit')[1].previous_status, 'resolved');
  assert.equal(run.calls.filter((call) => Array.isArray(call) && call[0] === 'audit').length, 1);
});

test('support reply keeps resolved status while admin projection remains explicit', async () => {
  const support = harness({ actor: { actorId: 'support-1', actorRole: 'support_agent' }, current: ticket('resolved') });
  const response = await support.invoke();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ticket.status, 'resolved');

  const admin = harness({ actor: { actorId: 'admin-1', actorRole: 'platform_admin' } });
  const adminBody = await (await admin.invoke()).json();
  assert.equal(adminBody.ticket.customerId, 'customer-1');
  assert.equal(adminBody.ticket.messages.at(-1).actorId, 'admin-1');
});

test('store and audit errors return controlled 503; audit failure may follow a committed reply', async () => {
  for (const throwAt of ['read', 'append']) {
    const failed = harness({ throwAt });
    const response = await failed.invoke();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  const partial = harness({ auditFails: true });
  const response = await partial.invoke();
  assert.equal(response.status, 503);
  assert.equal(partial.state.current.messages.length, 1);
  assert.equal(partial.state.current.messages[0].message, 'Minha resposta');
});

test('production ticket reply transition policy preserves approved status semantics', () => {
  assert.equal(statusAfterTicketReply('resolved', 'customer'), 'open');
  assert.equal(statusAfterTicketReply('open', 'support_agent'), 'in_progress');
  assert.equal(statusAfterTicketReply('open', 'platform_admin'), 'in_progress');
  assert.equal(statusAfterTicketReply('resolved', 'support_agent'), 'resolved');
  assert.equal(statusAfterTicketReply('resolved', 'platform_admin'), 'resolved');
  assert.equal(statusAfterTicketReply('in_progress', 'customer'), 'in_progress');
});
