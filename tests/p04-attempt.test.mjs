import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

function compile(name) {
  const source = readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } });
  return compileFunction(outputText, ['exports', 'require', 'window']);
}

const h1 = {}, storage = compile('k-storage'), attempts = compile('p04-attempt');
compile('cart-storage')(h1);
const live = () => true;
const item = { variantId: 'v1', sku: 'red', quantity: 2 };
const extra = { variantId: 'v2', sku: 'blue', quantity: 1 };
const receipt = { orderId: 'order-1', lines: [item] };

async function setup() {
  const state = new Map();
  let queue = Promise.resolve(), held = false;
  const window = {
    navigator: { locks: { request(name, fn) {
      assert.equal(name, 'ruah-k:cart:v1');
      const result = queue.then(async () => {
        held = true;
        try { return await fn(); } finally { held = false; }
      });
      queue = result.catch(() => {});
      return result;
    } } },
    localStorage: {
      getItem: k => state.get(k) ?? null,
      setItem(k, v) { assert.ok(held); state.set(k, v); },
      removeItem(k) { assert.ok(held); state.delete(k); },
    },
  };
  function tab() {
    const k = {}, p = {};
    storage(k, () => h1, window);
    attempts(p, () => k, window);
    return { ...k, ...p };
  }
  const api = tab();
  const save = (rev, lines) => api.saveKCart('A', rev, crypto.randomUUID(), lines, 'proof', Date.now() + 60000);
  const { revision } = await save('empty', [item]);
  const body = { revision, intentions: [item], proof: 'proof', acceptanceId: 'accept', confirmed: true, conditions: {} };
  const prepare = (t = api) => t.prepareAttempt('A', revision, body, live);
  return { api, tab, save, body, revision, prepare, window, state };
}

test('P04 serializes tabs and never replaces a pending key on a cart edit', async () => {
  const { api, tab, prepare, save, revision, body } = await setup();
  const [first, second] = await Promise.all([prepare(), prepare(tab())]);
  assert.deepEqual(first, second);
  assert.deepEqual(tab().readAttempt('A'), first);
  assert.throws(() => api.readAttempt('B'), /OWNER/);
  const next = await save(revision, [extra]);
  await assert.rejects(api.prepareAttempt('A', next.revision, { ...body, revision: next.revision, intentions: [extra] }, live), /PENDING/);
  await assert.rejects(api.rejectAttempt('A', 'wrong', live), /CONFLICT/);
  await api.rejectAttempt('A', first.key, live);
  assert.equal(api.readAttempt('A'), null);
});

test('P04 checks proof, lines, lock, session and durability before returning a key', async () => {
  const { api, revision, body, window, prepare } = await setup();
  for (const patch of [{ proof: 'other' }, { intentions: [extra] }, { revision: 'other' }]) {
    await assert.rejects(api.prepareAttempt('A', revision, { ...body, ...patch }, live), /CONFLICT/);
  }
  await assert.rejects(api.prepareAttempt('A', revision, body, () => false), /SESSION/);
  window.localStorage.setItem = () => {};
  await assert.rejects(prepare(), /UNCONFIRMED/);
  window.navigator.locks = undefined;
  await assert.rejects(prepare(), /LOCK_UNAVAILABLE/);
  assert.equal(api.readAttempt('A'), null);
});

test('P04 preserves additions and records a receipt once even across concurrent tabs', async () => {
  const { api, tab, prepare, save, revision } = await setup();
  const { key } = await prepare();
  const next = await save(revision, [{ ...item, quantity: 4 }]);
  await save(next.revision, [{ ...item, quantity: 4 }, extra]);
  await assert.rejects(api.reconcileAttempt('A', key, { ...receipt, lines: [extra] }, live), /CONFLICT/);
  const [a,b] = await Promise.all([api, tab()].map(t => t.reconcileAttempt('A', key, receipt, live)));
  assert.deepEqual(a, b);
  assert.deepEqual(a.cart.lines, [item, extra]);
  assert.equal(a.preserved, false);
  assert.equal(a.cart.quote, null);
  assert.equal(tab().readAttempt('A').orderId, receipt.orderId);
  await assert.rejects(api.rejectAttempt('A', key, live), /CONFLICT/);
  await assert.rejects(prepare(), /DEMONSTRATION_COMPLETE/);
  assert.equal(tab().readAttempt('A').orderId, receipt.orderId);
});

test('P04 preserves uncertain removal and re-addition', async () => {
  const { api, prepare, save, revision } = await setup();
  const { key } = await prepare();
  const next = await save(revision, []);
  await save(next.revision, [item]);
  const result = await api.reconcileAttempt('A', key, receipt, live);
  assert.equal(result.preserved, true);
  assert.deepEqual(result.cart.lines, [item]);
});

test('P04 resumes both ambiguous writes with the same key and no duplicate deduction', async () => {
  const { api, tab, window, prepare } = await setup();
  const write = window.localStorage.setItem;
  window.localStorage.setItem = (...args) => { write(...args); throw Error('interrupted'); };
  await assert.rejects(prepare(), /WRITE_FAILED/);
  const { key } = tab().readAttempt('A');
  assert.equal((await prepare()).key, key);
  await assert.rejects(api.reconcileAttempt('A', key, receipt, live), /WRITE_FAILED/);
  const result = await tab().reconcileAttempt('A', key, receipt, live);
  assert.deepEqual(result.cart.lines, []);
  assert.equal(api.readKOperations('A').filter(op => op.includes(receipt.orderId)).length, 1);
});
