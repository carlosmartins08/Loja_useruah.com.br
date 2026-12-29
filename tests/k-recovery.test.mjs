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

const live = Date.now() + 60000;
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
  const a = await b.saveKCart('A', 'empty', 'a', [line], 'old', live);
  const visitor = await b.saveKCart(null, 'empty', 'v', [line, other], 'new');
  const [first, second] = await Promise.all([b.recoverKCart('A', live), b.tab().recoverKCart('B', live)]);
  assert.deepEqual(first.lines, [{ ...line, quantity: 2 }, other]);
  assert.equal(first.quote, null);
  assert.deepEqual(second, empty);
  assert.deepEqual(await b.tab().recoverKCart('A', live), first);
  assert.deepEqual(b.writes.slice(2).map(w => w.name), [key, account, key]);
  assert.ok(b.writes.every(w => w.held === 'ruah-k:cart:v1'));
  await assert.rejects(b.saveKCart(null, visitor.revision, 'stale', [line], null), /K_REVISION_CONFLICT/);
  await assert.rejects(b.saveKCart('A', a.revision, 'stale', [], null, live), /K_REVISION_CONFLICT/);
  await assert.rejects(b.recoverKCart(null), /K_OWNER_INVALID/);
  await assert.rejects(b.recoverKCart('C'), /K_OWNER_INVALID/);
});

for (const [step, label] of [[1, 'reservation'], [2, 'account'], [3, 'cleanup']]) {
  for (const uncertain of [false, true]) {
    test('K2 recovers once after ' + (uncertain ? 'unconfirmed ' : 'failed ') + label, async () => {
      const b = browser();
      const visitor = await b.saveKCart(null, 'empty', 'v', [line], 'proof');
      interrupt(b, step, uncertain);
      await assert.rejects(b.recoverKCart('A', live), uncertain ? /K_WRITE_UNCONFIRMED/ : /K_WRITE_FAILED/);
      if (step === 1 && !uncertain) {
        assert.deepEqual(await b.readKCart(null), visitor);
        assert.deepEqual(await b.readKCart('A'), empty);
      } else {
        assert.deepEqual(await b.tab().recoverKCart('B', live), empty);
        assert.deepEqual((await b.readKCart(null)).lines, []);
      }
      const result = await b.tab().recoverKCart('A', live);
      assert.deepEqual(result.lines, [line]);
      assert.equal(result.quote, 'proof');
      assert.deepEqual(await b.tab().recoverKCart('A', live), result);
      assert.equal(b.writes.filter(w => w.name === account).length, 1);
    });
  }
}

test('K2 preserves the account receipt through edits while cleanup is pending', async () => {
  const b = browser();
  await b.saveKCart(null, 'empty', 'v', [line], null);
  interrupt(b, 3);
  await assert.rejects(b.recoverKCart('A', live), /K_WRITE_FAILED/);
  const before = await b.readKCart('A');
  const cleared = await b.saveKCart('A', before.revision, 'clear', [], null, live);
  assert.deepEqual(await b.tab().recoverKCart('A', live), cleared);
});

for (const next of ['A', 'B']) {
  test('K2 preserves a newer revision for ' + next + ' across interrupted account reads', async () => {
    const b = browser();
    const prior = await b.saveKCart('A', 'empty', 'a', [line], 'proof', live);
    await b.saveKCart(null, 'empty', 'v1', [line], 'proof');
    const get = b.localStorage.getItem;
    b.localStorage.getItem = name => {
      if (name === account) throw new Error('unavailable');
      return get(name);
    };
    await assert.rejects(b.recoverKCart('A', live), /K_STORAGE_UNAVAILABLE/);
    b.localStorage.getItem = get;
    assert.deepEqual(await b.readKCart('A'), prior);
    const fresh = await b.readKCart(null);
    await b.saveKCart(null, fresh.revision, 'v2', [other], 'proof');
    const result = await b.tab().recoverKCart(next, live);
    const merged = { ...line, quantity: 2 };
    assert.deepEqual(result.lines, next === 'A' ? [merged, other] : [other]);
    assert.deepEqual((await b.tab().recoverKCart('A', live)).lines, next === 'A' ? [merged, other] : [merged]);
  });
}

test('K2 reads only the account when exclusive locking is unavailable', async () => {
  const b = browser();
  const before = await b.saveKCart('A', 'empty', 'a', [line], null, live);
  b.window.navigator.locks = undefined;
  b.state.set(key, '{');
  assert.deepEqual(await b.recoverKCart('A', live), before);
  await assert.rejects(b.saveKCart('A', before.revision, 'edit', [], null, live), /K_LOCK_UNAVAILABLE/);
  assert.equal(b.writes.length, 1);
});

test('K2 refuses malformed reservations, mismatched identities and unsafe sums', async () => {
  for (const item of [{ ...line, quantity: Number.MAX_SAFE_INTEGER }, { ...line, sku: 'wrong' },
    { ...line, variantId: 'wrong' }]) {
    const b = browser();
    const before = await b.saveKCart('A', 'empty', 'a', [line], null, live);
    await b.saveKCart(null, 'empty', 'v', [item], null);
    await assert.rejects(b.recoverKCart('A', live), /K_MERGE_INVALID/);
    assert.deepEqual(await b.readKCart('A'), before);
    assert.deepEqual(await b.recoverKCart('B', live), empty);
    const row = JSON.parse(b.state.get(key));
    assert.deepEqual(row.reserved.A.items, [item]);
    row.reserved.B = row.reserved.A;
    b.state.set(key, JSON.stringify(row));
    await assert.rejects(b.recoverKCart('B', live), /K_STORAGE_INVALID/);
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
  assert.deepEqual((await b.recoverKCart('B', live)).lines,[]);
  assert.deepEqual((await b.recoverKCart('A', live)).lines,[line]);
});

test('K2 refuses expired writes inside the lock, including recovery', async () => {
  const b = browser();
  await assert.rejects(b.saveKCart('A','empty','test',[line],null,Date.now()-1), /K_SESSION/);
  await assert.rejects(b.recoverKCart('A',Date.now()-1), /K_SESSION/);
  assert.equal(b.writes.length,0);
});

test('K2 queues interrupted reservations without accessing the account before login', async () => {
  const b = browser();
  const prior = await b.saveKCart('A', 'empty', 'prior', [line], 'old', live);
  const get = b.localStorage.getItem;
  b.localStorage.getItem = name => {
    assert.equal(name, key);
    return get(name);
  };
  for (const [i, item] of [other, line, line].entries()) {
    const visitor = await b.readKCart(null);
    await b.saveKCart(null, visitor.revision, 'v' + i, [item], 'new');
    interrupt(b, 1, true);
    await assert.rejects(b.reserveGuest('A', live), /K_WRITE_UNCONFIRMED/);
    assert.deepEqual((await b.readKCart(null)).lines, []);
  }
  b.localStorage.getItem = get;
  assert.deepEqual(await b.readKCart('A'), prior);
  assert.deepEqual(await b.tab().recoverKCart('B', live), empty);
  const queued = b.state.get(key);
  const row = JSON.parse(queued);
  row.reserved.B = row.reserved.A[1];
  b.state.set(key, JSON.stringify(row));
  await assert.rejects(b.recoverKCart('B', live), /K_STORAGE_INVALID/);
  b.state.set(key, queued);

  interrupt(b, 2);
  await assert.rejects(b.recoverKCart('A', live), /K_WRITE_FAILED/);
  const visitor = await b.readKCart(null);
  await b.saveKCart(null, visitor.revision, 'v3', [other], 'new');
  await b.reserveGuest('A', live);
  assert.equal(b.writes.filter(w => w.name === account).length, 2);
  const [first, second] = await Promise.all([b.recoverKCart('A', live), b.tab().recoverKCart('A', live)]);
  assert.deepEqual(first.lines, [{ ...line, quantity: 3 }, { ...other, quantity: 4 }]);
  assert.equal(first.quote, null);
  assert.deepEqual(first, second);
  assert.equal(b.writes.filter(w => w.name === account).length, 5);
});

test('K2 rejects missing session deadlines and rechecks validity even without Web Locks', async () => {
  const b = browser();
  await b.saveKCart(null, 'empty', 'v', [line], null);
  for (const expires of [undefined, null, NaN, Infinity]) {
    await assert.rejects(b.reserveGuest('A', expires), /K_SESSION/);
    await assert.rejects(b.recoverKCart('A', expires), /K_SESSION/);
    await assert.rejects(b.saveKCart('A', 'empty', 'a', [], null, expires), /K_SESSION/);
  }
  b.window.navigator.locks = undefined;
  await assert.rejects(b.recoverKCart('A', live, () => false), /K_SESSION/);
  assert.equal(b.writes.length, 1);
});

test('K2 vetoes revoked writes under lock and resumes once after expiry during recovery', async t => {
  const b = browser();
  await b.saveKCart(null, 'empty', 'v', [line], null);
  let current = true;
  const pending = b.saveKCart('A', 'empty', 'a', [other], null, live, () => current);
  current = false;
  await assert.rejects(pending, /K_SESSION/);
  t.mock.method(Date, 'now', () => live - 1);
  const set = b.localStorage.setItem;
  b.localStorage.setItem = (name, value) => {
    set(name, value);
    Date.now.mock.mockImplementation(() => live);
  };
  await assert.rejects(b.recoverKCart('A', live), /K_SESSION/);
  assert.deepEqual(await b.readKCart('A'), empty);
  assert.deepEqual(await b.recoverKCart('B', live + 1), empty);
  assert.deepEqual((await b.recoverKCart('A', live + 1)).lines, [line]);
});


test('K2 keeps the receipt when the session expires during the account write', async t => {
  const b = browser();
  await b.saveKCart(null, 'empty', 'v', [line], null);
  await b.reserveGuest('A', live);
  t.mock.method(Date, 'now', () => live - 1);
  const set = b.localStorage.setItem;
  b.localStorage.setItem = (name, value) => {
    set(name, value);
    Date.now.mock.mockImplementation(() => live);
  };
  await assert.rejects(b.recoverKCart('A', live), /K_SESSION/);
  assert.equal(b.writes.at(-1).name, account);
  assert.deepEqual(await b.tab().recoverKCart('B', live + 1), empty);
  assert.deepEqual((await b.tab().recoverKCart('A', live + 1)).lines, [line]);
  assert.equal(b.writes.filter(w => w.name === account).length, 1);
});
