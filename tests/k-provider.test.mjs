import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as fixture from '../lib/c2-catalog-fixture.mjs';
import { resolveProductVariant, validateProductOfferSelection } from './fixtures/product-variant-d2.mjs';

const require = createRequire(import.meta.url);
function compile(fileName) {
  const { outputText } = ts.transpileModule(readFileSync(new URL('../' + fileName, import.meta.url), 'utf8'), {
    fileName, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const load = compileFunction(outputText, ['exports', 'require', 'window', 'navigator', 'localStorage', 'document',
    'fetch', 'Date', 'performance', 'BroadcastChannel'], { filename: fileName });
  return (imports = {}, win = {}) => {
    const result = {};
    load(result, id => {
      if (id.startsWith('node:')) return require(id);
      assert.ok(Object.hasOwn(imports, id), id);
      return imports[id];
    }, win, win.navigator, win.localStorage, win.document, win.fetch, win.Date ?? Date, win.performance, undefined);
    return result;
  };
}

const catalog = compile('lib/c2-catalog.ts')({
  '@/lib/c2-catalog-fixture.mjs': fixture, '@/lib/product-variant-resolution': { resolveProductVariant },
});
const { quoteKCart, validKRequest } = compile('lib/k-quote.ts')({
  './pilot-store': { pilotStore() { throw Error('unexpected filesystem access'); } },
  './c2-catalog': catalog, './product-offer-validation': { validateProductOfferSelection },
  './c2-catalog-fixture.mjs': fixture,
});
const h1 = compile('lib/cart-storage.ts')();
const storage = compile('lib/k-storage.ts');
const provider = compile('context/KProvider.tsx');
const item = { ...catalog.makeC2Draft(2000), publicationStatus: 'published' };
const [black, , sand, sold] = fixture.variants.map(({ variantId, sku }) => ({ variantId, sku, quantity: 1 }));
const guest = 'ruah-k:guest:v1';
const account = 'ruah-k:user:A:v1';
const identity = 'ruah-k:identity:v1';
const tick = () => new Promise(resolve => setImmediate(resolve));

function browser() {
  const queues = new Map();
  const locks = {
    request(name, callback) {
      const next = (queues.get(name) ?? Promise.resolve()).then(callback);
      queues.set(name, next.catch(() => undefined));
      return next;
    },
  };
  const data = new Map();
  const device = {
    data, navigator: { locks }, now: 1000, skew: 0, owner: null, expiry: 5000, revision: null, requests: [],
    localStorage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
    Date: class extends Date { static now() { return device.now + device.skew; } },
    performance: { now: () => device.now - 1000 },
    async fetch(url, options) {
      if (url === '/api/experimental/session') {
        if (options.method === 'GET' && device.sessionWait) await device.sessionWait;
        if (options.method === 'GET' && device.offline) throw new TypeError('offline');
        if (options.method === 'DELETE') device.owner = null;
        let owner = device.owner;
        if (options.method === 'POST') {
          owner = JSON.parse(options.body).code;
          if (!options.headers['x-k-intent']) {
            if (device.deny) return new Response(null, { status: 401 });
            device.owner = owner;
          }
        }
        return Response.json({ owner, expiresAt: owner ? device.expiry : null },
          { headers: { 'x-k-now': String(device.now) } });
      }
      assert.equal(url, '/api/experimental/cart/quote');
      const body = JSON.parse(options.body);
      device.requests.push(body);
      assert.ok(validKRequest(body));
      const result = quoteKCart(item, body, device.revision, 'x'.repeat(32), device.now);
      const wait = device.wait;
      device.wait = undefined;
      if (wait) await wait;
      return Response.json(result);
    },
    change(scenario = 'price') {
      device.revision = { scenario, index: (device.revision?.index ?? 0) + 1,
        issuedAtMs: device.now, expiresAtMs: device.now + 86400000 };
    },
    pause() {
      let resume;
      device.wait = new Promise(resolve => { resume = resolve; });
      return resume;
    },
  };
  return device;
}

// H1-style hook driver. Each tab owns its effects and timers, sharing the same session, locks and storage.
async function mount(device) {
  const timers = new Map();
  const win = Object.assign(new EventTarget(), device, {
    document: Object.assign(new EventTarget(), { visibilityState: 'visible', hidden: false }),
    setTimeout(fn, delay) { timers.set(fn, device.now + delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const hooks = [];
  const effects = [];
  let i, dirty, context;
  const react = {
    useRef(value) { return hooks[i++] ??= { current: value }; },
    useCallback(fn) { return hooks[i++] ??= fn; },
    useState(value) {
      const index = i++;
      if (!(index in hooks)) hooks[index] = value;
      return [hooks[index], next => {
        if (typeof next === 'function') next = next(hooks[index]);
        if (!Object.is(next, hooks[index])) dirty = true;
        hooks[index] = next;
      }];
    },
    useEffect(run, deps) {
      const index = i++;
      const prev = hooks[index];
      if (prev && deps.every((dep, j) => Object.is(prev.deps[j], dep))) return;
      effects.push(() => {
        prev?.cleanup?.();
        hooks[index] = { deps, cleanup: run() };
      });
    },
  };
  const { KProvider } = provider({
    react, 'react/jsx-runtime': { jsx: (_, props) => props.value }, './CartContext': { CartContext: {} },
    '@/lib/k-storage': storage({ './cart-storage': h1 }, win),
  }, win);
  function render() {
    dirty = false;
    i = 0;
    context = KProvider({});
    for (const effect of effects.splice(0)) effect();
    return context.experimental;
  }
  async function flush() {
    for (let pass = 0; pass < 20; pass++) {
      await tick();
      if (!dirty) return context.experimental;
      render();
    }
    assert.fail('KProvider did not settle');
  }
  render();
  await flush();
  return {
    flush, get cart() { return context.experimental; }, get total() { return context.total; },
    add(line) { context.experimental.add(line.variantId, line.sku); return flush(); },
    emit(type, key = guest) {
      const target = type === 'visibilitychange' ? win.document : win;
      target.dispatchEvent(Object.assign(new Event(type), { key }));
      return flush();
    },
    advance(now) {
      device.now = now;
      for (const [fn, at] of timers) if (at <= now && timers.delete(fn)) fn();
      return flush();
    },
  };
}

test('K2 never reveals suspended A while checking B after proposal expiry', async () => {
  const d = browser();
  d.owner = 'A';
  d.expiry = 100000000;
  const tab = await propose(d);
  await tab.emit('pagehide');
  d.owner = 'B';
  d.now = d.revision.expiresAtMs + 1;
  let release;
  d.sessionWait = new Promise(resolve => { release = resolve; });
  await tab.emit('pageshow');
  assert.equal(tab.cart.identity, undefined);
  assert.deepEqual(tab.cart.lines, []);
  assert.equal(tab.cart.pending, undefined);
  assert.equal(tab.cart.quote, null);
  release();
  await tab.flush();
  assert.equal(tab.cart.identity, 'B');
  assert.deepEqual(tab.cart.lines, []);
});

async function propose(device) {
  const tab = await mount(device);
  assert.equal((await tab.add(black)).quote?.status, 'ready');
  device.change();
  assert.equal((await tab.add(sand)).quote?.status, 'changed');
  return tab;
}

for (const event of ['focus', 'pageshow', 'visibilitychange', 'storage']) {
  test('K2 preserves pending composition across ' + event + ' until explicit acceptance', async () => {
    const d = browser();
    const tab = await propose(d);
    const before = d.data.get(guest);
    const count = d.requests.length;
    if (event === 'pageshow') await tab.emit('pagehide');
    const cart = await tab.emit(event);
    assert.ok(d.requests.length > count);
    assert.deepEqual(d.requests.at(-1).intentions, [black, sand]);
    assert.ok(d.requests.every(request => !request.accept));
    assert.equal(cart.quote?.status, 'changed');
    assert.deepEqual(cart.pending, [black, sand]);
    assert.deepEqual(cart.lines, [black]);
    assert.equal(d.data.get(guest), before);
    cart.confirm();
    assert.deepEqual((await tab.flush()).lines, [black, sand]);
    assert.equal(tab.cart.quote?.status, 'ready');
    assert.equal(tab.cart.quote.totalCents, 2500);
  });
}

test('K2 invalidates the quote at server equality during slow refresh even with a slow client clock', async () => {
  const d = browser();
  d.skew = -900;
  const tab = await mount(d);
  await tab.add(black);
  assert.equal((await tab.advance(1999)).quote?.totalCents, 1100);
  const resume = d.pause();
  await tab.advance(2000);
  assert.equal(tab.cart.quote, null);
  assert.equal(tab.total, 0);
  assert.equal(tab.cart.busy, true);
  assert.ok(tab.cart.identities.some(row => row.sku === black.sku && row.name && row.image));
  assert.deepEqual(tab.cart.lines, [black]);
  await tab.emit('focus');
  await tab.advance(2001);
  assert.equal(tab.cart.quote, null);
  resume();
  await tab.flush();
  assert.equal(tab.cart.quote?.totalCents ?? null, null);
  assert.deepEqual(tab.cart.lines, [black]);
  d.change();
  tab.cart.refresh();
  assert.equal((await tab.flush()).quote?.status, 'changed');
  assert.equal(tab.cart.quote.totalCents, 1300);
});

test('K2 preserves accepted SKUs and shared freight after reload and rejects excess or sold-out additions', async () => {
  const d = browser();
  const tab = await mount(d);
  await tab.add(black);
  await tab.add(sand);
  const before = d.data.get(guest);
  const restored = await mount(d);
  assert.deepEqual(restored.cart.lines, [black, sand]);
  const { subtotalCents, shippingCents, totalCents, days, capacity } = restored.cart.quote;
  assert.deepEqual([subtotalCents, shippingCents, totalCents, days, capacity], [2000, 100, 2100, 5, 2]);
  await restored.add(black);
  assert.equal(d.data.get(guest), before);
  await restored.add(sold);
  assert.equal(d.data.get(guest), before);
  assert.deepEqual(restored.cart.lines, [black, sand]);
});

test('K2 interrupted reservation and denied login preserve both guest revisions for A alone', async () => {
  const d = browser();
  const tab = await mount(d);
  await tab.add(black);
  d.deny = true;
  for (const line of [sand, null]) {
    tab.cart.login('A');
    await tab.flush();
    assert.equal(d.data.has(account), false);
    assert.equal(d.owner, null);
    assert.deepEqual(tab.cart.lines, []);
    assert.equal(tab.cart.quote, null);
    assert.match(tab.cart.message, /Código inválido/);
    if (line) assert.deepEqual((await tab.add(line)).lines, [line]);
  }
  d.deny = false;
  tab.cart.login('B');
  assert.deepEqual((await tab.flush()).lines, []);
  assert.equal(tab.cart.identity, 'B');
  tab.cart.logout();
  await tab.flush();
  tab.cart.login('A');
  assert.deepEqual((await tab.flush()).lines, [black, sand]);
  assert.equal(tab.cart.identity, 'A');
  assert.deepEqual((await mount(d)).cart.lines, [black, sand]);
});

test('K2 allows logout after a failed account read', async () => {
  const d = browser();
  d.owner = 'A';
  const tab = await mount(d);
  await tab.add(black);
  const before = d.data.get(account);
  const read = d.localStorage.getItem;
  d.localStorage.getItem = key => {
    if (key === account) throw Error('unavailable');
    return read(key);
  };
  tab.cart.refresh();
  assert.equal((await tab.flush()).identity, 'A');
  assert.equal(tab.cart.readOnly, true);
  tab.cart.logout();
  assert.equal((await tab.flush()).identity, null);
  assert.equal(d.owner, null);
  assert.deepEqual(tab.cart.lines, []);
  assert.equal(d.data.get(account), before);
});

test('K2 refuses an edit when the session expires during a slow quote', async () => {
  const d = browser();
  d.owner = 'A';
  d.expiry = 1500;
  d.skew = -900;
  const tab = await mount(d);
  await tab.add(black);
  const before = d.data.get(account);
  const resume = d.pause();
  assert.equal((await tab.add(sand)).busy, true);
  d.now = d.expiry;
  d.owner = null;
  resume();
  await tab.flush();
  assert.equal(d.data.get(account), before);
  assert.equal(d.data.has(guest), false);
  assert.deepEqual(tab.cart.lines, []);
});

test('K2 read-back interruption recovers the durable write once without replay', async () => {
  const d = browser();
  const tab = await mount(d);
  const { setItem, getItem } = d.localStorage;
  d.localStorage.setItem = (key, value) => {
    setItem(key, value);
    d.localStorage.setItem = setItem;
    d.localStorage.getItem = () => {
      d.localStorage.getItem = getItem;
      throw Error('interrupted');
    };
  };
  await tab.add(black);
  assert.ok(tab.cart.message);
  const before = d.data.get(guest);
  tab.cart.refresh();
  assert.deepEqual((await tab.flush()).lines, [black]);
  assert.equal(d.data.get(guest), before);
});

test('K2 stale quantity edit cannot undo a newer addition or block a subsequent legitimate add', async () => {
  const d = browser();
  const tab = await mount(d);
  await tab.add(black);
  const other = await mount(d);
  await other.add(sand);
  const before = d.data.get(guest);
  tab.cart.setQuantity(black.sku, 0);
  await tab.flush();
  assert.equal(d.data.get(guest), before);
  assert.deepEqual((await tab.emit('storage')).lines, [black, sand]);
  tab.cart.setQuantity(sand.sku, 0);
  await tab.flush();
  assert.deepEqual((await tab.add(sand)).lines, [black, sand]);
  assert.deepEqual((await tab.emit('storage')).lines, [black, sand]);
});

test('K2 simultaneous confirmations in two tabs commit only the winning composition', async () => {
  const d = browser();
  const tab = await propose(d);
  const other = await mount(d);
  other.cart.setQuantity(black.sku, 2);
  assert.equal((await other.flush()).quote?.status, 'changed');
  const before = JSON.parse(d.data.get(guest));
  tab.cart.confirm();
  other.cart.confirm();
  await Promise.all([tab.flush(), other.flush()]);
  const saved = JSON.parse(d.data.get(guest));
  assert.deepEqual(saved.items, [black, sand]);
  assert.equal(saved.previousRevision, before.revision);
  assert.equal(d.requests.filter(req => req.accept).length, 1);
  assert.deepEqual((await other.emit('storage')).lines, [black, sand]);
  assert.equal(other.cart.quote?.status, 'ready');
});

test('K2 pending proposal survives network failure and rejects edits while revalidating', async () => {
  const d = browser();
  const tab = await propose(d);
  const before = d.data.get(guest);
  const resume = d.pause();
  assert.equal((await tab.emit('focus')).busy, true);
  tab.cart.setQuantity(black.sku, 0);
  resume();
  await tab.flush();
  assert.deepEqual(d.requests.at(-1).intentions, [black, sand]);
  assert.equal(d.data.get(guest), before);
  d.wait = Promise.resolve().then(() => { throw Error('offline'); });
  await tab.emit('focus');
  assert.equal(tab.cart.quote, null);
  assert.deepEqual(tab.cart.lines, [black]);
  assert.ok(tab.cart.message);
  assert.deepEqual(tab.cart.pending, [black, sand]);
  d.change('days');
  tab.cart.refresh();
  assert.equal((await tab.flush()).quote?.status, 'changed');
  assert.equal(tab.cart.quote.days, 7);
  assert.deepEqual(d.requests.at(-1).intentions, [black, sand]);
  assert.equal(d.data.get(guest), before);
});

test('K2 suppresses delayed A proposal while switching to B and back to a fresh A session', async () => {
  const d = browser();
  d.owner = 'A';
  const tab = await propose(d);
  const before = d.data.get(account);
  const resume = d.pause();
  assert.equal((await tab.emit('focus')).busy, true);
  d.owner = 'B';
  await tab.emit('storage', identity);
  assert.deepEqual(tab.cart.lines, []);
  assert.equal(tab.cart.quote, null);
  assert.equal(tab.cart.pending, undefined);
  resume();
  assert.equal((await tab.flush()).identity, 'B');
  assert.deepEqual(tab.cart.lines, []);
  assert.equal(tab.cart.quote, null);
  assert.equal(tab.cart.pending, undefined);
  d.owner = 'A';
  d.expiry++;
  await tab.emit('storage', identity);
  assert.deepEqual(tab.cart.lines, [black]);
  assert.deepEqual(d.requests.at(-1).intentions, [black]);
  assert.equal(d.data.get(account), before);
});

test('K2 read-only tab revalidates without Web Locks and cannot mutate storage', async () => {
  const d = browser();
  const tab = await mount(d);
  await tab.add(black);
  const before = d.data.get(guest);
  delete d.navigator.locks;
  const reader = await mount(d);
  assert.equal(reader.cart.readOnly, true);
  assert.deepEqual(reader.cart.lines, [black]);
  await reader.add(sand);
  d.change();
  await reader.emit('focus');
  assert.equal(reader.cart.quote?.status, 'changed');
  reader.cart.confirm();
  await reader.flush();
  assert.equal(d.data.get(guest), before);
});

test('K2 returning from suspension hides expired proposal before the expiry response and requires fresh acceptance', async () => {
  const d = browser();
  const tab = await propose(d);
  const before = d.data.get(guest);
  const expired = tab.cart;
  // Jump without running timers, as when the tab was suspended.
  d.now = d.revision.expiresAtMs + 1;
  const resume = d.pause();
  await tab.emit('visibilitychange');
  assert.equal(tab.cart.quote, null);
  assert.deepEqual(tab.cart.pending, [black, sand]);
  assert.deepEqual(tab.cart.lines, [black]);
  assert.ok(tab.cart.message);
  resume();
  await tab.flush();
  assert.equal(tab.cart.quote?.reason, 'expired');
  assert.deepEqual(tab.cart.pending, [black, sand]);
  d.change('shipping');
  tab.cart.refresh();
  await tab.flush();
  assert.equal(tab.cart.quote?.status, 'changed');
  assert.equal(tab.cart.quote.totalCents, 2200);
  expired.confirm();
  await tab.flush();
  assert.equal(d.data.get(guest), before);
  assert.ok(d.requests.every(request => !request.accept));
  tab.cart.confirm();
  assert.deepEqual((await tab.flush()).lines, [black, sand]);
});

test('K2 superseded refresh cannot publish a delayed answer while a newer refresh is pending', async () => {
  const d = browser();
  const tab = await propose(d);
  const initial = tab.cart.quote.proof;
  d.change('days');
  const releaseOld = d.pause();
  await tab.emit('focus');
  assert.equal(tab.cart.busy, true);
  d.change('shipping');
  const releaseNew = d.pause();
  await tab.emit('storage');
  releaseOld();
  await tab.flush();
  assert.equal(tab.cart.busy, true);
  assert.ok(!tab.cart.quote || tab.cart.quote.proof === initial);
  releaseNew();
  await tab.flush();
  assert.equal(tab.cart.quote?.shippingCents, 200);
  assert.equal(tab.cart.quote.days, 5);
  assert.deepEqual(tab.cart.pending, [black, sand]);
  assert.deepEqual(tab.cart.lines, [black]);
});

test('K2 compatible session cannot reapply a pending proposal after a concurrent edit', async () => {
  const d = browser();
  const tab = await propose(d);
  const stale = tab.cart;
  const other = await mount(d);
  other.cart.setQuantity(black.sku, 2);
  await other.flush();
  other.cart.confirm();
  await other.flush();
  const before = d.data.get(guest);
  await tab.emit('storage');
  assert.deepEqual(tab.cart.lines, [{ ...black, quantity: 2 }]);
  assert.equal(tab.cart.pending, undefined);
  assert.ok(tab.cart.message);
  stale.confirm();
  await tab.flush();
  assert.equal(d.data.get(guest), before);
  assert.equal(d.requests.filter(req => req.accept).length, 1);
});

test('K2 conceals a proposal during a session GET outage and revalidates it for the same session', async () => {
  const d = browser();
  d.owner = 'A';
  const tab = await propose(d);
  const before = d.data.get(account);
  const count = d.requests.length;
  d.offline = true;
  await tab.emit('focus');
  assert.equal(tab.cart.identity, undefined);
  assert.deepEqual(tab.cart.lines, []);
  assert.equal(tab.cart.pending, undefined);
  assert.equal(tab.cart.quote, null);
  assert.equal(tab.cart.readOnly, true);
  assert.ok(tab.cart.message);
  assert.equal(d.requests.length, count);
  d.offline = false;
  d.change('shipping');
  tab.cart.refresh();
  await tab.flush();
  assert.equal(tab.cart.identity, 'A');
  assert.deepEqual(tab.cart.lines, [black]);
  assert.deepEqual(tab.cart.pending, [black, sand]);
  assert.equal(tab.cart.quote?.status, 'changed');
  assert.equal(tab.cart.quote.totalCents, 2200);
  assert.ok(d.requests.every(request => !request.accept));
  assert.equal(d.data.get(account), before);
});
