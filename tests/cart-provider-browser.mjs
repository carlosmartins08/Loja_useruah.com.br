// Run with node tests/cart-provider-browser.mjs. No app server, user profile or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const development = (pkg, name = pkg) =>
  readFileSync(join(dirname(require.resolve(pkg)), 'cjs', name + '.development.js'), 'utf8');
function compile(fileName) {
  return ts.transpileModule(readFileSync(new URL('../' + fileName, import.meta.url), 'utf8'), {
    fileName,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
}
const sources = {
  react: development('react'),
  'react/jsx-runtime': development('react', 'react-jsx-runtime'),
  scheduler: development('scheduler'),
  'react-dom': development('react-dom'),
  'react-dom/client': development('react-dom', 'react-dom-client'),
  '@/lib/campaign-pricing': compile('lib/campaign-pricing.ts'),
  '@/lib/cart-storage': compile('lib/cart-storage.ts'),
  provider: compile('context/CartContext.tsx'),
};

// Only the session is synthetic. Run the provider, effects, storage and lock queue in Chromium.
function install({ sources, seed, fault, noLocks }) {
  let session;
  const modules = { '@/context/UserContext': { useUser: () => session } };
  const load = (name) => {
    if (!Object.hasOwn(modules, name)) throw new Error('Missing browser module ' + name);
    return modules[name];
  };
  for (const [name, source] of Object.entries(sources)) {
    const exports = {};
    new Function('exports', 'require', 'process', source)(exports, load, { env: { NODE_ENV: 'development' } });
    modules[name] = exports;
  }
  const { getUserCartStorageKey, ACTIVE_GUEST_KEY, getPendingKey } = load('@/lib/cart-storage');
  const keys = { A: getUserCartStorageKey('A'), B: getUserCartStorageKey('B'), guest: ACTIVE_GUEST_KEY };
  keys.pending = getPendingKey(keys.A);
  const snapshot = (id, quantity = 1) => ({
    version: 1, revision: 'revision-' + id,
    items: [{ id, name: id, variantId: 'M', quantity, price: 10, basePrice: 10, image: '' }],
  });
  if (seed) {
    for (const owner of ['A', 'B']) localStorage.setItem(keys[owner], JSON.stringify(snapshot(owner)));
    if (seed === 'guest') {
      if (!keys.guest || !keys.pending) throw new Error('Missing active guest or pending key');
      localStorage.setItem(keys.guest, JSON.stringify({ version: 1, active: snapshot('G', 2), reserved: [] }));
    }
  }
  const read = Storage.prototype.getItem;
  const probe = window.probe = {
    commits: [], failures: 0, writes: [], locks: [],
    stored: (key) => JSON.parse(read.call(localStorage, keys[key])),
  };
  for (const method of ['getItem', 'setItem', 'removeItem']) {
    const original = Storage.prototype[method];
    Storage.prototype[method] = function (key, ...args) {
      if (method !== 'getItem') probe.writes.push(key);
      if (fault && method === fault.method && key === keys[fault.target]) {
        probe.failures++;
        throw new DOMException('Synthetic storage failure', 'SecurityError');
      }
      return original.call(this, key, ...args);
    };
  }
  if (noLocks) Object.defineProperty(navigator, 'locks', { value: undefined });
  else {
    const request = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = (name, ...args) => {
      probe.locks.push(name);
      return request(name, ...args);
    };
    probe.hold = (name) => new Promise((acquired) => {
      request(name, () => new Promise((release) => {
        probe.release = release;
        acquired();
      }));
    });
  }
  const React = load('react');
  const { CartProvider, useCart } = load('provider');
  const root = load('react-dom/client').createRoot(document.body.appendChild(document.createElement('div')));
  function Consumer() {
    const cart = useCart();
    React.useLayoutEffect(() => {
      probe.cart = cart;
      const { total, subtotal, discount, totalQuantity, gifting, isCartOpen } = cart;
      probe.commits.push({
        owner: session.isSessionReady ? session.userId || 'guest' : 'waiting',
        ids: cart.cart.map((item) => item.id).sort().join(''),
        total, subtotal, discount, totalQuantity, gifting, isCartOpen,
      });
    });
    return React.createElement('output', null, cart.totalQuantity);
  }
  probe.render = (owner) => {
    const isAuthenticated = owner === 'A' || owner === 'B';
    session = { isSessionReady: owner !== 'waiting', isAuthenticated, userId: isAuthenticated ? owner : '' };
    load('react-dom').flushSync(() => root.render(React.createElement(React.StrictMode, null,
      React.createElement(CartProvider, null, React.createElement(Consumer)))));
    return probe.commits.at(-1);
  };
}

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });
async function isolated(t, options) {
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  context.setDefaultTimeout(5000);
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await context.route('**/*', (route) => route.request().url() === 'https://cart.invalid/'
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' })
    : route.abort());
  context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
  const page = await context.newPage();
  await page.goto('https://cart.invalid/');
  await page.evaluate(install, { sources, ...options });
  return page;
}
const render = (page, owner) => page.evaluate((next) => window.probe.render(next), owner);
const stored = (page, key) => page.evaluate((name) => window.probe.stored(name), key);
async function visible(page, ids, quantity) {
  await page.waitForFunction(([expected, count]) => {
    const state = window.probe.commits.at(-1);
    return state.ids === expected && state.totalQuantity === count && state.total === count * 10;
  }, [ids, quantity]);
}
function assertHidden(state) {
  assert.deepEqual(state, {
    owner: state.owner, ids: '', totalQuantity: 0, total: 0, subtotal: 0, discount: 0, isCartOpen: false,
    gifting: { isGift: false, message: '', premiumPackage: false },
  });
}

test('each committed owner change hides previous items, totals, gifts and drawer', async (t) => {
  const page = await isolated(t, { seed: 'accounts' });
  await render(page, 'A');
  await visible(page, 'A', 1);
  await page.evaluate(() => {
    window.probe.cart.setGifting({ isGift: true, message: 'only A', premiumPackage: true });
    window.probe.cart.setIsCartOpen(true);
  });
  await page.waitForFunction(() => window.probe.cart.isCartOpen && window.probe.cart.gifting.isGift);
  assertHidden(await render(page, 'waiting'));
  assertHidden(await render(page, 'B'));
  await visible(page, 'B', 1);
  assertHidden(await render(page, 'guest'));
  for (const state of await page.evaluate(() => window.probe.commits)) {
    if (!state.ids) assertHidden(state);
    else assert.equal(state.ids, state.owner);
    if (state.owner !== 'A') {
      assert.equal(state.isCartOpen, false);
      assert.equal(state.gifting.message, '');
    }
  }
});

test('returning to A while B is queued cannot resurrect the previous session', async (t) => {
  const page = await isolated(t, { seed: 'accounts' });
  await render(page, 'A');
  await visible(page, 'A', 1);
  await page.evaluate(() => {
    window.probe.cart.setIsCartOpen(true);
    return window.probe.hold(window.probe.locks.at(-1));
  });
  await page.waitForFunction(() => window.probe.cart.isCartOpen);
  assertHidden(await render(page, 'B'));
  assertHidden(await render(page, 'A'));
  await page.evaluate(() => window.probe.release());
  await visible(page, 'A', 1);
  assert.equal(await page.evaluate(() => window.probe.cart.isCartOpen), false);
});

test('failed account read cannot replace the account or consume the guest', async (t) => {
  const page = await isolated(t, { seed: 'guest', fault: { method: 'getItem', target: 'A' } });
  const before = await Promise.all(['A', 'guest'].map((key) => stored(page, key)));
  await render(page, 'A');
  await page.waitForFunction(() => window.probe.failures > 0);
  await render(page, 'B');
  await visible(page, 'BG', 3);
  assert.deepEqual(await stored(page, 'A'), before[0]);
  assert.equal((await stored(page, 'B')).mergedGuestRevision, before[1].active.revision);
  for (const state of await page.evaluate(() => window.probe.commits.filter((entry) => entry.owner === 'A'))) assertHidden(state);
});

test('failed cleanup keeps the reservation private until reload, without duplicate quantities', async (t) => {
  const page = await isolated(t, { seed: 'guest', fault: { method: 'removeItem', target: 'guest' } });
  await render(page, 'A');
  await visible(page, 'AG', 3);
  assert.ok(await page.evaluate(() => window.probe.failures > 0));
  const envelope = await stored(page, 'guest');
  assert.equal(envelope.active, null);
  assert.equal(envelope.reserved.length, 1);
  assert.equal(envelope.reserved[0].token, (await stored(page, 'pending')).token);
  assert.equal((await stored(page, 'A')).mergedGuestRevision, envelope.reserved[0].snapshot.revision);
  await render(page, 'B');
  await visible(page, 'B', 1);
  await page.reload();
  await page.evaluate(install, { sources });
  await render(page, 'A');
  await visible(page, 'AG', 3);
  assert.equal(await stored(page, 'guest'), null);
  assert.equal(await stored(page, 'pending'), null);
});

test('without Web Locks only the account snapshot is visible and storage remains untouched', async (t) => {
  const page = await isolated(t, { seed: 'guest', noLocks: true });
  await render(page, 'A');
  await visible(page, 'A', 1);
  assert.deepEqual(await page.evaluate(() => window.probe.writes), []);
});

test('two tabs queued on the same Web Lock consume one guest revision exactly once', async (t) => {
  const first = await isolated(t, { seed: 'guest' });
  const second = await first.context().newPage();
  await second.goto(first.url());
  await second.evaluate(install, { sources });
  await render(first, 'guest');
  await visible(first, 'G', 2);
  const lock = await first.evaluate(() => window.probe.locks.at(-1));
  assert.ok(lock);
  await first.evaluate((name) => window.probe.hold(name), lock);
  await first.evaluate(() => { window.probe.locks.length = 0; });
  const tabs = [first, second];
  const states = await Promise.all([render(first, 'A'), render(second, 'B')]);
  states.forEach(assertHidden);
  await Promise.all(tabs.map((page) => page.waitForFunction((name) => window.probe.locks.includes(name), lock)));
  await first.evaluate(() => window.probe.release());
  await Promise.all(tabs.map((page) => page.waitForFunction(() => window.probe.cart.totalQuantity > 0)));
  const ids = await Promise.all(tabs.map((page) => page.evaluate(() => window.probe.commits.at(-1).ids)));
  assert.ok((ids[0] === 'AG' && ids[1] === 'B') || (ids[0] === 'A' && ids[1] === 'BG'), ids.join(','));
  const accounts = await Promise.all(['A', 'B'].map((key) => stored(first, key)));
  assert.equal(accounts.filter((cart) => cart.mergedGuestRevision === 'revision-G').length, 1);
  assert.equal(accounts.flatMap((cart) => cart.items).reduce((sum, item) => sum + item.quantity, 0), 4);
  assert.equal(await stored(first, 'guest'), null);
});

for (const failReceiptRead of [false, true]) {
  const scenario = failReceiptRead ? 'one failed read after a successful guest write' : 'normal guest write';
  test('a stale tab cannot transfer an item already claimed by A to B: ' + scenario, async (t) => {
    const visitor = await isolated(t, { seed: 'accounts' });
    const other = await visitor.context().newPage();
    await other.goto(visitor.url());
    await other.evaluate(install, { sources });
    await render(visitor, 'guest');
    await visitor.waitForFunction(() => window.probe.commits.length >= 2 && window.probe.locks.length > 0);

    // Fail only the first read-back. The data is already in the real origin storage.
    await visitor.evaluate((inject) => {
      const probe = window.probe;
      const write = Storage.prototype.setItem;
      const read = Storage.prototype.getItem;
      let writtenKey;
      probe.guestNotifications = 0;
      window.addEventListener('storage', (event) => {
        if (event.key === writtenKey) probe.guestNotifications++;
      });
      Storage.prototype.setItem = function (key, value) {
        const result = write.call(this, key, value);
        writtenKey = key;
        return result;
      };
      Storage.prototype.getItem = function (key) {
        if (inject && key === writtenKey && !probe.failures) {
          probe.failures++;
          throw new DOMException('Synthetic read-back failure', 'SecurityError');
        }
        return read.call(this, key);
      };
      probe.addItem = (id) => probe.cart.addToCart({
        id, name: id, quantity: 1, price: 10, basePrice: 10, image: '', variantId: 'M',
      });
      probe.addItem('X');
    }, failReceiptRead);
    await visitor.waitForFunction(() => window.probe.stored('guest')?.active?.items.some(i => i.id === 'X'));
    assert.equal(await visitor.evaluate(() => window.probe.failures), Number(failReceiptRead));

    await render(other, 'A');
    await visible(other, 'AX', 2);
    await visitor.waitForFunction(() => window.probe.guestNotifications > 0 && !window.probe.stored('guest')?.active);
    await visitor.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const afterImport = await visitor.evaluate(() => window.probe.commits.at(-1).ids);

    await visitor.evaluate(() => window.probe.addItem('Y'));
    await visitor.waitForFunction(() => window.probe.stored('guest')?.active?.items.some(i => i.id === 'Y'));
    const next = (await stored(visitor, 'guest')).active;
    await render(other, 'B');
    await other.waitForFunction(() => window.probe.commits.at(-1).ids.includes('Y'));
    const ids = snapshot => snapshot.items.map(i => i.id).sort().join('');
    const accountA = ids(await stored(visitor, 'A'));
    const accountB = ids(await stored(visitor, 'B'));
    assert.deepEqual(
      { afterImport, nextVisitor: ids(next), accountA, accountB },
      { afterImport: '', nextVisitor: 'Y', accountA: 'AX', accountB: 'BY' },
    );
  });
}

for (const mode of ['add-only', 'remove', 'quantity', 'clear']) {
  test('two tabs, delayed storage events and a fresh addition: ' + mode, async (t) => {
    const visitor = await isolated(t, { seed: 'accounts' });
    const account = await visitor.context().newPage();
    await account.goto(visitor.url());
    await account.evaluate(install, { sources });
    // Delay only notifications. Keep real Web Locks, React, origin storage and reads/writes.
    await visitor.evaluate(() => {
      const p = window.probe;
      p.held = [];
      p.defer = e => {
        e.stopImmediatePropagation();
        p.held.push({ key: e.key, oldValue: e.oldValue, newValue: e.newValue, url: e.url });
      };
      window.addEventListener('storage', p.defer, true);
    });
    await render(visitor, 'guest');
    await visitor.waitForFunction(() => window.probe.commits.length >= 2 && window.probe.locks.length > 0);
    await visitor.evaluate(() => {
      const p = window.probe;
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (!p.failures && p.writes.includes(key)) {
          p.failures++;
          throw new DOMException('Synthetic read-back failure', 'SecurityError');
        }
        return read.call(this, key);
      };
      p.add = id => p.cart.addToCart({ id, name: id, quantity: 1, price: 10, basePrice: 10, image: '', variantId: 'M' });
      p.add('X');
    });
    await visible(visitor, 'X', 1);
    assert.equal(await visitor.evaluate(() => window.probe.failures), 1);
    await render(account, 'A');
    await visible(account, 'AX', 2);
    await visitor.waitForFunction(() => window.probe.held.some(e => e.newValue === null));
    assert.equal(await stored(visitor, 'guest'), null);
    await visitor.evaluate(async action => {
      const p = window.probe;
      const lock = p.locks.at(-1);
      const x = p.cart.cart.find(row => row.id === 'X');
      if (action === 'remove') p.cart.removeFromCart(x.lineId);
      if (action === 'quantity') p.cart.updateQuantity(x.lineId, 2);
      if (action === 'clear') p.cart.clearCart();
      p.add('Y');
      await navigator.locks.request(lock, () => {});
      window.removeEventListener('storage', p.defer, true);
      for (const data of p.held) window.dispatchEvent(new StorageEvent('storage', { ...data, storageArea: localStorage }));
    }, mode);
    const saved = (await stored(visitor, 'guest'))?.active;
    await render(account, 'B');
    await account.waitForFunction(() => window.probe.commits.at(-1).ids.includes('B'));
    const lines = snapshot => (snapshot?.items ?? []).map(row => [row.id, row.quantity]);
    const a = lines(await stored(account, 'A'));
    const b = lines(await stored(account, 'B'));
    assert.deepEqual({ guest: lines(saved), a, b }, {
      guest: [['Y', 1]], a: [['A', 1], ['X', 1]], b: [['B', 1], ['Y', 1]],
    });
  });
}
