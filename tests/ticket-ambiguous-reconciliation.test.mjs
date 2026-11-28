import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const modulePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/ticket-ambiguous-reconciliation.ts');
const source = await readFile(modulePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { findMatchingNewTicket, hasMatchingNewCustomerReply, reconcilePendingTicketReplies } = await import(moduleUrl);

function ticket(overrides = {}) {
  return {
    ticketId: 'ticket-2',
    orderId: 'order-1',
    subject: 'Entrega',
    messages: [{ id: 'message-2', actorRole: 'customer', message: 'Ainda não recebi' }],
    ...overrides,
  };
}

test('creation reconciliation finds an exact matching ticket that was absent from the baseline', () => {
  const baselineTicket = ticket({ ticketId: 'ticket-1' });
  const createdTicket = ticket();

  assert.equal(findMatchingNewTicket([baselineTicket, createdTicket], {
    orderId: 'order-1',
    subject: 'Entrega',
    message: 'Ainda não recebi',
    baselineTicketIds: ['ticket-1'],
  }), createdTicket);
});

test('creation reconciliation does not match a prior or incomplete-baseline ticket', () => {
  const existing = ticket();

  assert.equal(findMatchingNewTicket([existing], {
    orderId: 'order-1', subject: 'Entrega', message: 'Ainda não recebi', baselineTicketIds: ['ticket-2'],
  }), null);
  assert.equal(findMatchingNewTicket([existing], {
    orderId: 'order-1', subject: 'Entrega', message: 'Ainda não recebi', baselineTicketIds: null,
  }), null);
});

test('creation reconciliation requires order, subject and customer message to match', () => {
  assert.equal(findMatchingNewTicket([ticket({ subject: 'Outro assunto' })], {
    orderId: 'order-1', subject: 'Entrega', message: 'Ainda não recebi', baselineTicketIds: [],
  }), null);
});

test('reply reconciliation matches only an identical new customer message', () => {
  const refreshed = ticket({ messages: [
    { id: 'old-customer-message', actorRole: 'customer', message: 'Ainda não recebi' },
    { id: 'new-customer-message', actorRole: 'customer', message: 'Ainda não recebi' },
  ] });

  assert.equal(hasMatchingNewCustomerReply([refreshed], {
    ticketId: 'ticket-2', message: 'Ainda não recebi', baselineMessageIds: ['old-customer-message'],
  }), true);
  assert.equal(hasMatchingNewCustomerReply([refreshed], {
    ticketId: 'ticket-2', message: 'Ainda não recebi', baselineMessageIds: ['old-customer-message', 'new-customer-message'],
  }), false);
});

test('reply reconciliation preserves independent ambiguous attempts by ticket', () => {
  const first = {
    ticketId: 'ticket-2', message: 'Ainda não recebi', baselineMessageIds: ['old'], refreshSucceeded: false,
  };
  const second = {
    ticketId: 'ticket-3', message: 'Obrigado', baselineMessageIds: ['before'], refreshSucceeded: false,
  };
  const refreshed = [
    ticket({ ticketId: 'ticket-2', messages: [
      { id: 'old', actorRole: 'customer', message: 'Ainda não recebi' },
      { id: 'new', actorRole: 'customer', message: 'Ainda não recebi' },
    ] }),
    ticket({ ticketId: 'ticket-3', messages: [
      { id: 'before', actorRole: 'customer', message: 'Obrigado' },
    ] }),
  ];

  const result = reconcilePendingTicketReplies(refreshed, { 'ticket-2': first, 'ticket-3': second });
  assert.deepEqual(result.matchedTicketIds, ['ticket-2']);
  assert.deepEqual(result.pending, { 'ticket-3': { ...second, refreshSucceeded: true } });
});
