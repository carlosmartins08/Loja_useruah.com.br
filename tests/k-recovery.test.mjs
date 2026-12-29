import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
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
  const state = new Map();
  const writes = [];
  let queue = Promise.resolve();
  let held;
  const locks = {
    request(name, fn) {
      const result = queue.then(() => {
        held = name;
        try { return fn(); } finally { held = undefined; }
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  const localStorage = {
    getItem: name => state.get(name) ?? null,
    setItem(name, value) {
      writes.push({ name, held });
      state.set(name, value);
    },
  };
  const window = { navigator: { locks }, localStorage };
  const tab = () => {
    const api = {};
    load(api, () => h1, window);
    return api;
  };
  return { ...tab(), tab, state, window, writes, localStorage };
}

const account = 'ruah-k:user:A:v1';
const empty = { lines: [], quote: null, revision: 'empty' };

function interrupt(b, step, unconfirmed = false) {
  const { setItem, getItem } = b.localStorage;
  let writes = 0;
  b.localStorage.setItem = (name, value) => {
    if (++writes === step) {
      b.localStorage.setItem = setItem;
      if (!unconfirmed) throw new Error('quota');
      b.localStorage.getItem = () => {
        b.localStorage.getItem = getItem;
        throw new Error('read-back failed');
      };
    }
    setItem(name, value);
  };
}

test('K2 serializes competing claims, merges by SKU and rejects stale tabs', async () => {
  const b = browser();
  const a = await b.saveKCart('A', 'empty', 'a', [line], 'old');
  const visitor = await b.saveKCart(null, 'empty', 'v', [line, other], 'new');
  const [first, second] = await Promise.all([b.recoverKCart('A'), b.tab().recoverKCart('B')]);
  assert.deepEqual(first.lines, [{ ...line, quantity: 2 }, other]);
  assert.equal(first.quote, null);
  assert.deepEqual(second, empty);
  assert.deepEqual(await b.tab().recoverKCart('A'), first);
  assert.deepEqual(b.writes.slice(2).map(w => w.name), [key, account, key]);
  assert.ok(b.writes.every(w => w.held === 'ruah-k:cart:v1'));
  await assert.rejects(b.saveKCart(null, visitor.revision, 'stale', [line], null), /K_REVISION_CONFLICT/);
  await assert.rejects(b.saveKCart('A', a.revision, 'stale', [], null), /K_REVISION_CONFLICT/);
  await assert.rejects(b.recoverKCart(null), /K_OWNER_INVALID/);
  await assert.rejects(b.recoverKCart('C'), /K_OWNER_INVALID/);
});

for (const [step, label] of [[1, 'reservation'], [2, 'account'], [3, 'cleanup']]) {
  for (const uncertain of [false, true]) {
    test('K2 recovers once after ' + (uncertain ? 'unconfirmed ' : 'failed ') + label, async () => {
      const b = browser();
      const visitor = await b.saveKCart(null, 'empty', 'v', [line], 'proof');
      interrupt(b, step, uncertain);
      await assert.rejects(b.recoverKCart('A'), uncertain ? /K_WRITE_UNCONFIRMED/ : /K_WRITE_FAILED/);
      if (step === 1 && !uncertain) {
        assert.deepEqual(await b.readKCart(null), visitor);
        assert.deepEqual(await b.readKCart('A'), empty);
      } else {
        assert.deepEqual(await b.tab().recoverKCart('B'), empty);
        assert.deepEqual((await b.readKCart(null)).lines, []);
      }
      const result = await b.tab().recoverKCart('A');
      assert.deepEqual(result.lines, [line]);
      assert.equal(result.quote, 'proof');
      assert.deepEqual(await b.tab().recoverKCart('A'), result);
      assert.equal(b.writes.filter(w => w.name === account).length, 1);
    });
  }
}

test('K2 preserves the account receipt through edits while cleanup is pending', async () => {
  const b = browser();
  await b.saveKCart(null, 'empty', 'v', [line], null);
  interrupt(b, 3);
  await assert.rejects(b.recoverKCart('A'), /K_WRITE_FAILED/);
  const before = await b.readKCart('A');
  const cleared = await b.saveKCart('A', before.revision, 'clear', [], null);
  assert.deepEqual(await b.tab().recoverKCart('A'), cleared);
});

for (const next of ['A', 'B']) {
  test('K2 preserves a newer revision for ' + next + ' across interrupted account reads', async () => {
    const b = browser();
    const prior = await b.saveKCart('A', 'empty', 'a', [line], 'proof');
    await b.saveKCart(null, 'empty', 'v1', [line], 'proof');
    const get = b.localStorage.getItem;
    b.localStorage.getItem = name => {
      if (name === account) throw new Error('unavailable');
      return get(name);
    };
    await assert.rejects(b.recoverKCart('A'), /K_STORAGE_UNAVAILABLE/);
    b.localStorage.getItem = get;
    assert.deepEqual(await b.readKCart('A'), prior);
    const fresh = await b.readKCart(null);
    await b.saveKCart(null, fresh.revision, 'v2', [other], 'proof');
    const result = await b.tab().recoverKCart(next);
    const merged = { ...line, quantity: 2 };
    assert.deepEqual(result.lines, next === 'A' ? [merged, other] : [other]);
    assert.deepEqual((await b.tab().recoverKCart('A')).lines, next === 'A' ? [merged, other] : [merged]);
  });
}

test('K2 reads only the account when exclusive locking is unavailable', async () => {
  const b = browser();
  const before = await b.saveKCart('A', 'empty', 'a', [line], null);
  b.window.navigator.locks = undefined;
  b.state.set(key, '{');
  assert.deepEqual(await b.recoverKCart('A'), before);
  await assert.rejects(b.saveKCart('A', before.revision, 'edit', [], null), /K_LOCK_UNAVAILABLE/);
  assert.equal(b.writes.length, 1);
});

test('K2 refuses malformed reservations, mismatched identities and unsafe sums', async () => {
  for (const item of [{ ...line, quantity: Number.MAX_SAFE_INTEGER }, { ...line, sku: 'wrong' },
    { ...line, variantId: 'wrong' }]) {
    const b = browser();
    const before = await b.saveKCart('A', 'empty', 'a', [line], null);
    await b.saveKCart(null, 'empty', 'v', [item], null);
    await assert.rejects(b.recoverKCart('A'), /K_MERGE_INVALID/);
    assert.deepEqual(await b.readKCart('A'), before);
    assert.deepEqual(await b.recoverKCart('B'), empty);
    const row = JSON.parse(b.state.get(key));
    assert.deepEqual(row.reserved.A.items, [item]);
    row.reserved.B = row.reserved.A;
    b.state.set(key, JSON.stringify(row));
    await assert.rejects(b.recoverKCart('B'), /K_STORAGE_INVALID/);
    assert.equal(b.writes.length, 3);
  }
});

test('K2 reserves before login and isolates interrupted claims before the cookie is set', async () => {
  const b = browser();
  await b.saveKCart(null,'empty','v',[line],'original');
  interrupt(b,1);
  await assert.rejects(b.reserveGuest('A',Date.now()+60000), /K_WRITE_FAILED/);
  assert.deepEqual((await b.readKCart(null)).lines,[line]);
  await b.reserveGuest('A',Date.now()+60000);
  assert.deepEqual((await b.recoverKCart('B')).lines,[]);
  assert.deepEqual((await b.recoverKCart('A')).lines,[line]);
});

test('K2 refuses expired writes inside the lock, including recovery', async () => {
  const b = browser();
  await assert.rejects(b.saveKCart('A','empty','test',[line],null,Date.now()-1), /K_SESSION/);
  await assert.rejects(b.recoverKCart('A',Date.now()-1), /K_SESSION/);
  assert.equal(b.writes.length,0);
});
