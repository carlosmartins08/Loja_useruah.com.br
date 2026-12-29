import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

async function compile(filename) {
  const source = await readFile(new URL('../lib/' + filename, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return compileFunction(outputText, ['exports', 'require', 'window'], { filename });
}

const h1 = {};
(await compile('cart-storage.ts'))(h1);
const load = await compile('k-storage.ts');
const key = 'ruah-k:guest:v1';
const line = { variantId: 'black-M', sku: 'M-B', quantity: 1 };
const other = { variantId: 'black-G', sku: 'G-B', quantity: 2 };

function browser() {
  let queue = Promise.resolve();
  let held;
  const locks = {
    request(name, callback) {
      const result = queue.then(async () => {
        held = name;
        try { return await callback(); } finally { held = undefined; }
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  const state = new Map([[h1.ACTIVE_GUEST_KEY, 'untouched']]);
  const writes = [];
  const localStorage = {
    getItem: name => state.get(name) ?? null,
    setItem(name, value) {
      writes.push({ name, held });
      state.set(name, value);
    },
  };
  const window = { navigator: { locks }, localStorage };
  function tab() {
    const api = {};
    load(api, name => {
      assert.equal(name, './cart-storage');
      return h1;
    }, window);
    return api;
  }
  return { tab, window, state, writes, localStorage, ...tab() };
}

test('K1 keeps variants separate, isolates H1, and retains a revision after removal', async () => {
  const b = browser();
  assert.deepEqual(await b.readKCart(null), { lines: [], quote: null, revision: 'empty' });
  const lines = [line, other];
  const saved = await b.saveKCart(null, 'empty', 'a', lines, 'proof');
  assert.deepEqual(saved.lines, lines);
  assert.equal(saved.quote, 'proof');
  assert.deepEqual(await b.tab().readKCart(null), saved);
  const cleared = await b.saveKCart(null, saved.revision, 'b', [], null);
  assert.notEqual(cleared.revision, 'empty');
  assert.deepEqual(await b.readKCart(null), cleared);
  assert.equal(b.state.get(h1.ACTIVE_GUEST_KEY), 'untouched');
  assert.deepEqual(b.writes, Array(2).fill({ name: key, held: 'ruah-k:cart:v1' }));
});

test('K1 serializes writers, captures intent at call time and rejects stale or conflicting operations', async () => {
  const b = browser();
  const mutable = [{ ...line }];
  const first = b.saveKCart(null, 'empty', 'a', mutable, null);
  mutable[0].quantity = 3;
  const second = b.tab().saveKCart(null, 'empty', 'b', [other], null);
  const saved = await first;
  assert.deepEqual(saved.lines, [line]);
  await assert.rejects(second, /K_REVISION_CONFLICT/);
  await assert.rejects(b.saveKCart(null, 'empty', 'a', mutable, null), /K_OPERATION_CONFLICT/);
  const latest = await b.saveKCart(null, saved.revision, 'b', [other], null);
  await assert.rejects(b.saveKCart(null, latest.revision, 'a', [line], null), /K_OPERATION_CONFLICT/);
  assert.deepEqual(await b.readKCart(null), latest);
  assert.equal(b.writes.length, 2);
});

test('K1 fails closed without a lock or trusted read', async () => {
  const b = browser();
  const save = () => b.saveKCart(null, 'empty', 'a', [line], null);
  const locks = b.window.navigator.locks;
  b.window.navigator.locks = undefined;
  await assert.rejects(save(), /K_LOCK_UNAVAILABLE/);
  b.window.navigator.locks = { request: async () => { throw new Error('denied'); } };
  await assert.rejects(save(), /K_LOCK_UNAVAILABLE/);
  b.window.navigator.locks = locks;
  b.localStorage.getItem = () => { throw new Error('blocked'); };
  await assert.rejects(b.readKCart(null), /K_STORAGE_UNAVAILABLE/);
  await assert.rejects(save(), /K_STORAGE_UNAVAILABLE/);
  assert.equal(b.writes.length, 0);
});

test('K1 protects malformed snapshots and rejects duplicate identities or client pricing', async () => {
  const b = browser();
  await assert.rejects(b.readKCart('A'), /K_OWNER_INVALID/);
  await assert.rejects(b.saveKCart('A', 'empty', 'a', [], null), /K_OWNER_INVALID/);
  for (const lines of [[line, line], [line, { ...other, sku: line.sku }], [{ ...line, price: 1 }],
    [{ ...line, quantity: 1.5 }], [{ ...line, quantity: 0 }], [null]]) {
    await assert.rejects(b.saveKCart(null, 'empty', 'a', lines, null), /K_INPUT_INVALID/);
  }
  await assert.rejects(b.saveKCart(null, 'empty', 'a', [line], { price: 1 }), /K_INPUT_INVALID/);
  const saved = await b.saveKCart(null, 'empty', 'a', [line], null);
  const valid = JSON.parse(b.state.get(key));
  for (const raw of ['{', 'null', ...[{ version: 2 }, { items: [line, line] }, { quote: 1 },
    { operations: [] }].map(patch => JSON.stringify({ ...valid, ...patch }))]) {
    b.state.set(key, raw);
    await assert.rejects(b.readKCart(null), /K_STORAGE_INVALID/);
    await assert.rejects(b.saveKCart(null, saved.revision, 'b', [], null), /K_STORAGE_INVALID/);
    assert.equal(b.state.get(key), raw);
  }
  assert.equal(b.writes.length, 1);
});

test('K1 distinguishes quota failures from uncertain writes and safely retries after reload', async () => {
  const b = browser();
  const save = () => b.tab().saveKCart(null, 'empty', 'a', [line], 'proof');
  const { setItem, getItem } = b.localStorage;
  b.localStorage.setItem = () => { throw new Error('quota'); };
  await assert.rejects(save(), /K_WRITE_FAILED/);
  b.localStorage.setItem = () => {};
  await assert.rejects(save(), /K_WRITE_UNCONFIRMED/);
  assert.equal(b.state.has(key), false);
  b.localStorage.setItem = setItem;
  b.localStorage.getItem = name => {
    if (b.writes.length) throw new Error('cannot confirm');
    return getItem(name);
  };
  await assert.rejects(save(), /K_WRITE_UNCONFIRMED/);
  b.localStorage.getItem = getItem;
  const actual = await b.readKCart(null);
  assert.deepEqual(await save(), actual);
  assert.equal(b.writes.length, 1);
});
