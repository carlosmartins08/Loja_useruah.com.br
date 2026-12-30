import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

function compile(name, dependencies, window) {
  const source = readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } });
  const exports = {};
  compileFunction(outputText, ['exports', 'require', 'window'])(exports, () => dependencies, window);
  return exports;
}

const { resolveAttempt } = compile('p04-attempt');
const original = { key: crypto.randomUUID() };
const order = { orderId: crypto.randomUUID() };
test('04B requires two authoritative misses for retry and never settles another winner', async () => {
  const calls = [];
  const absent = await resolveAttempt(original, async attempt => { calls.push(attempt); return null; });
  assert.deepEqual(calls, [original, undefined]);
  assert.equal(absent.kind, 'absent');
  const other = await resolveAttempt(original, async attempt => attempt ? null : order);
  assert.deepEqual(other, {kind: 'other', receipt: order});
  const matched = await resolveAttempt(original, async () => order);
  assert.deepEqual(matched, {kind: 'matched', receipt: order});
});

test('04B treats failed and inconsistent lookups as uncertain', async () => {
  for (const failKey of [true, false]) {
    await assert.rejects(resolveAttempt(original, async attempt => {
      if (Boolean(attempt) === failKey) throw Error('unavailable');
      return null;
    }), /unavailable/);
  }
  for (const owned of [null, { orderId: 'another' }]) {
    await assert.rejects(resolveAttempt(original, async attempt => attempt ? order : owned), /UNCERTAIN/);
  }
});

test('04B rechecks the verified revision under lock and preserves later additions across repeated settlement', async () => {
  const values = new Map();
  const window = {
    navigator: { locks: { request: (_name, run) => run() } },
    localStorage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) },
  };
  const storage = compile('k-storage', compile('cart-storage'), window);
  const { prepareAttempt, reconcileAttempt } = compile('p04-attempt', storage, window);
  const line = { variantId: 'v1', sku: 'one', quantity: 1 };
  const save = (revision, quantity) => storage.saveKCart('A', revision, crypto.randomUUID(),
    [{ ...line, quantity }], 'proof', Date.now() + 60000);
  const { revision } = await save('empty', 1);
  const { key } = await prepareAttempt('A', revision, {
    revision, intentions: [line], proof: 'proof', acceptanceId: 'ok', confirmed: true, conditions: {},
  }, () => true);
  const next = await save(revision, 2);
  const settle = (rev, live = true) => reconcileAttempt('A', key, { ...order, lines: [line] }, () => live, rev);
  const before = new Map(values);
  await assert.rejects(settle(next.revision), /CONFLICT/);
  await assert.rejects(settle(revision, false), /SESSION/);
  assert.deepEqual(values, before);
  const first = await settle(revision);
  assert.deepEqual(first.cart.lines, [line]);
  assert.deepEqual(await settle(revision), first);
  assert.equal(storage.readKOperations('A').filter(op => op.startsWith('p04:')).length, 1);
});
