import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

async function compile(fileName) {
  const source = await readFile(new URL('../' + fileName, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const load = compileFunction(outputText, ['exports', 'require', 'window'], { filename: fileName });
  return (imports = {}, window) => {
    const exports = {};
    load(exports, (name) => {
      assert.ok(Object.hasOwn(imports, name), name);
      return imports[name];
    }, window);
    return exports;
  };
}

const loadStorage = await compile('lib/cart-storage.ts');
const storage = loadStorage();
const pricing = (await compile('lib/campaign-pricing.ts'))();
const loadProvider = await compile('context/CartContext.tsx');
const guest = storage.ACTIVE_GUEST_KEY;
const legacyGuest = storage.GUEST_CART_STORAGE_KEY;
const a = storage.getUserCartStorageKey('A');
const b = storage.getUserCartStorageKey('B');
const pendingA = storage.getPendingKey(a);
const item = (id, quantity = 1) => ({ id, variantId: 'M', quantity, basePrice: 10, name: id, image: '' });
const snapshot = (revision, ...items) => ({ version: 1, revision, items });
const initialGuest = snapshot('g1', item('shirt', 2));

function browser() {
  const data = new Map([
    [guest, JSON.stringify({ version: 1, active: initialGuest, reserved: [] })],
    [a, JSON.stringify(snapshot('a1', item('shirt')))],
    [b, JSON.stringify(snapshot('b1', item('cap')))],
  ]);
  const queues = new Map();
  let held = null;
  const writeLocks = [];
  const locks = {
    request(name, callback) {
      const result = (queues.get(name) ?? Promise.resolve()).then(async () => {
        held = name;
        try {
          return await callback({ name, mode: 'exclusive' });
        } finally {
          held = null;
        }
      });
      queues.set(name, result.catch(() => undefined));
      return result;
    },
  };
  const calls = [];
  const localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const device = { navigator: { locks }, data, calls, writeLocks, fail: () => false, read: (key) => JSON.parse(data.get(key)) };
  device.localStorage = new Proxy(localStorage, {
    get(target, method) {
      return (key, value) => {
        calls.push([method, key]);
        if (method !== 'getItem') writeLocks.push(held);
        if (device.fail(method, key)) throw new Error('Storage unavailable');
        return target[method](key, value);
      };
    },
  });
  return device;
}

// Drive the provider's own state/effects. Each mount gets fresh hooks,
// while the serialized storage survives reloads. This is not a React DOM test.
function mount(device) {
  const states = [];
  const effects = [];
  const pending = [];
  let dirty;
  let session, stateIndex, effectIndex;
  const react = {
    createContext: () => ({ Provider: Symbol() }),
    useRef(initial) {
      const i = stateIndex++;
      return states[i] ??= { current: initial };
    },
    useState(initial) {
      const i = stateIndex++;
      if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
      return [states[i], (value) => {
        const next = typeof value === 'function' ? value(states[i]) : value;
        if (!Object.is(next, states[i])) dirty = true;
        states[i] = next;
      }];
    },
    useEffect(run, deps) {
      const i = effectIndex++;
      const previous = effects[i];
      if (previous && deps.every((dep, j) => Object.is(dep, previous.deps[j]))) return;
      pending.push(() => {
        previous?.cleanup?.();
        effects[i] = { deps, cleanup: run() };
      });
    },
  };
  const listeners = new Set();
  const window = {
    localStorage: device.localStorage,
    navigator: device.navigator,
    addEventListener(type, fn) { if (type === 'storage') listeners.add(fn); },
    removeEventListener(type, fn) { if (type === 'storage') listeners.delete(fn); },
  };
  const { CartProvider } = loadProvider({
    react,
    'react/jsx-runtime': { jsx: (_, props) => props.value },
    '@/context/UserContext': { useUser: () => session },
    '@/lib/cart-storage': loadStorage({}, window),
    '@/lib/campaign-pricing': pricing,
  }, window);

  function render() {
    for (let pass = 0; pass < 20; pass++) {
      dirty = false;
      pending.length = 0;
      stateIndex = effectIndex = 0;
      const value = CartProvider({});
      if (dirty) continue;
      for (const effect of pending.splice(0)) effect();
      return value;
    }
    assert.fail('CartProvider did not finish rendering');
  }
  function begin(userId) {
    session = { isSessionReady: userId !== null, isAuthenticated: Boolean(userId), userId: userId ?? '' };
    return render();
  }
  async function flush() {
    // Let promise callbacks and the shared lock queue drain before committing updates.
    for (let pass = 0; pass < 20; pass++) {
      await new Promise((resolve) => setImmediate(resolve));
      const value = render();
      await new Promise((resolve) => setImmediate(resolve));
      if (!dirty) return value;
    }
    assert.fail('CartProvider did not settle');
  }
  function notify(key) {
    for (const fn of listeners) fn({ key });
    return flush();
  }
  return { begin, flush, render, notify, login(userId) { begin(userId); return flush(); } };
}

test('failed account read must not overwrite the saved cart on hydration', async () => {
  const device = browser();
  device.data.delete(guest);
  device.fail = (method, key) => method === 'getItem' && key === a;
  await mount(device).login('A');
  device.fail = () => false;
  assert.equal((await mount(device).login('A')).totalQuantity, 1);
});

test('failed cleanup after A imports a guest revision must not transfer it to B', async () => {
  const device = browser();
  device.fail = (method) => method === 'removeItem';
  const provider = mount(device);
  await provider.login('');
  assert.equal((await provider.login('A')).totalQuantity, 3);
  device.fail = () => false;
  assert.deepEqual((await provider.login('')).cart, []);
  assert.deepEqual((await provider.login('B')).cart.map((row) => row.id), ['cap']);
});

test('session transitions hide previous cart and gift, block stale writes and leave legacy storage untouched', async () => {
  const device = browser();
  const legacy = JSON.stringify([item('legacy')]);
  device.data.set('ruah-cart', legacy);
  const previous = JSON.stringify(snapshot('previous', item('unknown')));
  device.data.set(legacyGuest, previous);
  const provider = mount(device);
  const pending = await provider.login(null);
  pending.addToCart(item('blocked'));
  assert.equal(pending.totalQuantity, 0);
  assert.deepEqual(device.calls, []);
  const visitor = await provider.login('');
  assert.equal(visitor.totalQuantity, 2);
  visitor.setGifting({ isGift: true, message: 'private', premiumPackage: true });
  assert.equal(provider.render().gifting.message, 'private');
  const changing = provider.begin('A');
  assert.deepEqual(changing.cart, []);
  assert.equal(changing.total, 0);
  assert.equal(changing.gifting.message, '');
  changing.clearCart();
  changing.addToCart(item('blocked'));
  const account = await provider.flush();
  assert.equal(account.totalQuantity, 3);
  assert.equal(account.total, 30);
  assert.equal(account.gifting.isGift, false);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
  const savedA = device.data.get(a);
  assert.deepEqual((await provider.login('')).cart, []);
  assert.deepEqual((await provider.login('B')).cart.map((row) => row.id), ['cap']);
  assert.equal(device.data.get(a), savedA);
  assert.equal(device.data.get('ruah-cart'), legacy);
  assert.equal(device.data.get(legacyGuest), previous);
  assert.equal(device.calls.some(([, key]) => key === 'ruah-cart' || key === legacyGuest), false);
});

test('switching from A to B before hydration cancels pending A hydration', async () => {
  const device = browser();
  device.data.delete(guest);
  const provider = mount(device);
  provider.begin('A');
  provider.begin('B');
  assert.deepEqual((await provider.flush()).cart.map((row) => row.id), ['cap']);
  assert.equal(device.calls.some(([method, key]) => method !== 'getItem' && key === a), false);
});

test('failed account writes preserve both inputs until a fresh session can persist the merge', async () => {
  const device = browser();
  const original = new Map(device.data);
  device.fail = (method, key) => method === 'setItem' && key === a;
  await mount(device).login('A');
  assert.equal(device.data.get(a), original.get(a));
  assert.equal(device.data.get(b), original.get(b));
  const { token, revision } = device.read(pendingA);
  assert.ok(token);
  assert.equal(revision, initialGuest.revision);
  assert.equal(device.read(guest).active, null);
  assert.deepEqual(device.read(guest).reserved, [{ token, snapshot: initialGuest }]);
  assert.equal(device.calls.some(([method]) => method === 'removeItem'), false);
  device.fail = () => false;
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
});

test('reload after interrupted cleanup reuses the account receipt and never doubles the guest quantity', async () => {
  const device = browser();
  const revision = initialGuest.revision;
  device.fail = (method) => method === 'removeItem';
  await mount(device).login('A');
  assert.equal(device.read(a).mergedGuestRevision, revision);
  assert.equal(device.read(a).items[0].quantity, 3);
  assert.equal(device.read(guest).reserved[0].snapshot.revision, revision);
  assert.deepEqual(device.calls.filter(([method]) => method !== 'getItem'), [
    ['setItem', pendingA], ['setItem', guest], ['setItem', a], ['removeItem', guest],
  ]);
  device.fail = () => false;
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
});

for (const [method, key, stage] of [
  ['getItem', guest, 'guest read'],
  ['getItem', pendingA, 'pending read'],
  ['setItem', pendingA, 'pending write'],
  ['setItem', guest, 'reservation write'],
]) {
  test(stage + ' failure leaves both source carts intact and retryable', async () => {
    const device = browser();
    const original = new Map(device.data);
    device.fail = (operation, target) => operation === method && target === key;
    await mount(device).login('A');
    assert.ok(device.calls.some(([op, target]) => op === method && target === key));
    assert.equal(device.data.get(a), original.get(a));
    assert.equal(device.data.get(guest), original.get(guest));
    assert.equal(device.calls.some(([op, target]) => op === 'setItem' && target === a), false);
    device.fail = () => false;
    assert.equal((await mount(device).login('A')).totalQuantity, 3);
    assert.equal(device.data.has(pendingA), false);
    assert.equal(device.data.has(guest), false);
  });
}

test('interrupted pending cleanup after guest removal does not replay the merge', async () => {
  const device = browser();
  device.fail = (method, key) => method === 'removeItem' && key === pendingA;
  await mount(device).login('A');
  assert.equal(device.data.has(guest), false);
  assert.equal(device.read(pendingA).revision, initialGuest.revision);
  assert.equal(device.read(a).items[0].quantity, 3);
  device.fail = () => false;
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
  assert.equal(device.data.has(pendingA), false);
});

test('a newer visitor revision survives blocked recovery and can be claimed independently by B', async () => {
  const device = browser();
  device.fail = (method, key) => method === 'removeItem' && key === guest;
  await mount(device).login('A');
  device.fail = () => false;
  const visitor = mount(device);
  const empty = await visitor.login('');
  assert.deepEqual(empty.cart, []);
  empty.addToCart(item('new'));
  await visitor.flush();
  const { active, reserved } = device.read(guest);
  assert.deepEqual(active.items.map((row) => row.id), ['new']);
  assert.notEqual(active.revision, initialGuest.revision);
  assert.equal(reserved[0].snapshot.revision, initialGuest.revision);
  device.fail = (method, key) => method === 'setItem' && key === guest;
  await mount(device).login('A');
  assert.equal(device.read(a).mergedGuestRevision, initialGuest.revision);
  assert.deepEqual(device.read(guest).active, active);
  assert.deepEqual(device.read(guest).reserved, reserved);
  device.fail = () => false;
  assert.deepEqual((await mount(device).login('B')).cart.map((row) => row.id), ['cap', 'new']);
  assert.equal(device.read(b).mergedGuestRevision, active.revision);
  assert.deepEqual(device.read(guest).reserved, reserved);
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
  assert.equal(device.data.has(guest), false);
});

test('callbacks retained from A cannot mutate B after a switch', async () => {
  const device = browser();
  const provider = mount(device);
  const old = await provider.login('A');
  await provider.login('B');
  const before = new Map(device.data);
  old.clearCart();
  old.addToCart(item('stale'));
  old.setGifting({ isGift: true, message: 'A', premiumPackage: true });
  const current = await provider.flush();
  assert.deepEqual(current.cart.map((row) => row.id), ['cap']);
  assert.equal(current.gifting.message, '');
  assert.deepEqual(device.data, before);
});

test('without exclusive locks only the account snapshot is read and no writes occur', async () => {
  const device = browser();
  device.navigator = {};
  const provider = mount(device);
  const account = await provider.login('A');
  assert.equal(account.totalQuantity, 1);
  account.clearCart();
  await provider.flush();
  assert.ok(device.calls.every(([method, key]) => method === 'getItem' && key === a));
});

test('two tabs competing for the same active revision import it exactly once', async () => {
  const device = browser();
  const [left, right] = await Promise.all([mount(device).login('A'), mount(device).login('B')]);
  assert.ok(device.writeLocks[0]);
  assert.equal(new Set(device.writeLocks).size, 1);
  assert.equal(left.totalQuantity + right.totalQuantity, 4);
  const accounts = [device.read(a), device.read(b)];
  assert.equal(accounts.filter((row) => row.mergedGuestRevision === initialGuest.revision).length, 1);
  assert.equal(accounts.flatMap((row) => row.items).reduce((sum, row) => sum + row.quantity, 0), 4);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
  assert.equal(device.data.has(storage.getPendingKey(b)), false);
});

test('unconfirmed account write retains the reservation until the persisted receipt can be read', async () => {
  const device = browser();
  device.fail = (method, key) => method === 'getItem' && key === a && device.read(a).mergedGuestRevision === 'g1';
  await mount(device).login('A');
  assert.equal(device.read(a).items[0].quantity, 3);
  assert.equal(device.read(guest).reserved[0].token, device.read(pendingA).token);
  device.fail = () => false;
  assert.deepEqual((await mount(device).login('')).cart, []);
  assert.equal((await mount(device).login('A')).totalQuantity, 3);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
});

test('a merged quantity outside the safe integer range cannot replace the last readable account', async () => {
  const device = browser();
  const original = JSON.stringify(snapshot('a1', item('shirt', Number.MAX_SAFE_INTEGER)));
  device.data.set(a, original);
  await mount(device).login('A');
  assert.equal(device.data.get(a), original);
  const remaining = device.read(guest);
  assert.deepEqual(remaining.active ?? remaining.reserved[0].snapshot, initialGuest);
});

test('malformed lines or reservation metadata never cause a partial import', async () => {
  const broken = snapshot('broken', item('valid'), item('invalid', 0));
  for (const [key, value] of [
    [a, broken],
    [pendingA, { revision: 'g1', token: '' }],
    [guest, { version: 1, active: broken, reserved: [] }],
    [guest, { version: 1, active: initialGuest, reserved: [{ token: 'x', snapshot: broken }] }],
    [guest, { version: 1, active: initialGuest, reserved: [{ token: 'x', snapshot: initialGuest }] }],
  ]) {
    const device = browser();
    device.data.set(key, JSON.stringify(value));
    const before = new Map(device.data);
    await mount(device).login('A');
    assert.deepEqual(device.data, before);
    assert.deepEqual(device.writeLocks, []);
  }
});

test('ordinary edits serialize, survive reload and keep the merge receipt after clearing', async () => {
  const device = browser();
  const provider = mount(device);
  const first = await provider.login('A');
  first.addToCart(item('hat'));
  first.updateQuantity(first.cart[0].lineId, 5);
  const edited = await provider.flush();
  assert.equal(edited.totalQuantity, 6);
  assert.equal(edited.total, 60);
  assert.equal(edited.isCartOpen, true);
  const restored = await mount(device).login('A');
  assert.deepEqual(JSON.parse(JSON.stringify(restored.cart)), JSON.parse(JSON.stringify(edited.cart)));
  edited.removeFromCart(edited.cart[0].lineId);
  const remaining = await provider.flush();
  assert.deepEqual(remaining.cart.map((row) => row.id), ['hat']);
  remaining.clearCart();
  await provider.flush();
  assert.deepEqual(device.read(a).items, []);
  assert.equal(device.read(a).mergedGuestRevision, initialGuest.revision);
  assert.ok(device.writeLocks[0]);
  assert.equal(new Set(device.writeLocks).size, 1);
});

test('stale guest tab cannot recreate a claimed revision and storage notification hides its contents', async () => {
  const device = browser();
  const left = mount(device);
  const right = mount(device);
  const stale = await left.login('');
  await right.login('');
  await mount(device).login('A');
  const saved = new Map(device.data);
  stale.addToCart(item('extra'));
  assert.deepEqual((await left.flush()).cart, []);
  assert.deepEqual((await right.notify(guest)).cart, []);
  assert.deepEqual(device.data, saved);
});

test('A recovers its reservation and imports the next active revision in the same login', async () => {
  const device = browser();
  device.fail = (method, key) => method === 'setItem' && key === a;
  await mount(device).login('A');
  assert.equal(device.read(guest).reserved[0].snapshot.revision, 'g1');
  device.fail = () => false;
  const visitor = mount(device);
  (await visitor.login('')).addToCart(item('next'));
  await visitor.flush();
  const { revision } = device.read(guest).active;
  const recovered = await mount(device).login('A');
  assert.deepEqual(recovered.cart.map(({ id, quantity }) => [id, quantity]), [['shirt', 3], ['next', 1]]);
  assert.equal(device.read(a).mergedGuestRevision, revision);
  assert.equal(device.data.has(guest), false);
  assert.equal(device.data.has(pendingA), false);
  assert.equal((await mount(device).login('A')).totalQuantity, 4);
});

test('cleanup of a different reservation leaves the active visitor gift and cart intact', async () => {
  const device = browser();
  device.fail = (method, key) => method === 'removeItem' && key === guest;
  await mount(device).login('A');
  device.fail = () => false;
  const visitor = mount(device);
  const gift = { isGift: true, message: 'private', premiumPackage: true };
  const empty = await visitor.login('');
  empty.setGifting(gift);
  empty.addToCart(item('next'));
  await visitor.flush();
  const current = device.read(guest);
  // A second tab cleans only the reservation. No change to the active revision.
  device.data.set(guest, JSON.stringify({ ...current, reserved: [] }));
  const updated = await visitor.notify(guest);
  assert.deepEqual(updated.gifting, gift);
  assert.equal(updated.totalQuantity, 1);
  assert.equal(updated.isCartOpen, true);
});

test('rapid A to B to A switch hides the first session until a fresh read completes', async () => {
  const device = browser();
  const provider = mount(device);
  const first = await provider.login('A');
  first.setGifting({ isGift: true, message: 'secret', premiumPackage: true });
  provider.render();
  provider.begin('B');
  const pending = provider.begin('A');
  assert.deepEqual(pending.cart, []);
  assert.equal(pending.gifting.message, '');
  const current = await provider.flush();
  assert.equal(current.totalQuantity, 3);
  assert.equal(current.gifting.message, '');
});

const ids = (view) => view.cart.map((row) => row.id);

async function firstGuestEdit(failMethod) {
  const device = browser();
  device.data.clear();
  const visitor = mount(device);
  const empty = await visitor.login('');
  let failed = false;
  device.fail = (method, key) => {
    if (failed || key !== guest || method !== failMethod) return false;
    // Only fail getItem once setItem has actually created the guest snapshot.
    if (method === 'getItem' && !device.data.has(guest)) return false;
    failed = true;
    return true;
  };
  empty.addToCart(item('X'));
  const edited = await visitor.flush();
  assert.equal(failed, true);
  if (failMethod === 'getItem') {
    assert.deepEqual(device.read(guest).active.items.map((row) => row.id), ['X']);
  } else {
    assert.equal(device.data.has(guest), false);
  }
  return { device, visitor, edited };
}

test('after a failed confirmation and a claim by A, notification allows only the next edit into B', async () => {
  const { device, visitor } = await firstGuestEdit('getItem');
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
  assert.equal(device.data.has(guest), false);
  const refreshed = await visitor.notify(guest);
  refreshed.addToCart(item('Y'));
  await visitor.flush();
  assert.deepEqual(ids(await mount(device).login('B')), ['Y']);
  assert.deepEqual(ids(refreshed), []);
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
});

test('without notification a stale edit cannot restore X after A claimed the unconfirmed write', async () => {
  const { device, visitor, edited } = await firstGuestEdit('getItem');
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
  assert.equal(device.data.has(guest), false);
  edited.addToCart(item('Y'));
  const current = await visitor.flush();
  assert.deepEqual(ids(current), ['Y']);
  assert.equal(current.totalQuantity, 1);
  const accountB = await mount(device).login('B');
  assert.deepEqual(ids(accountB), ['Y']);
  assert.equal(accountB.totalQuantity, 1);
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
});

test('notification while Y waits for the lock keeps the queued addition but drops stale edits', async () => {
  const { device, visitor, edited } = await firstGuestEdit('getItem');
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
  edited.addToCart(item('Y'));
  edited.clearCart();
  const refreshed = await visitor.notify(guest);
  assert.deepEqual(ids(refreshed), ['Y']);
  assert.equal(refreshed.totalQuantity, 1);
  assert.deepEqual(ids(await mount(device).login('B')), ['Y']);
  assert.deepEqual(ids(await mount(device).login('A')), ['X']);
});

test('a failed confirmation with no intervening claim preserves X when Y is added', async () => {
  const { device, visitor, edited } = await firstGuestEdit('getItem');
  edited.addToCart(item('Y'));
  assert.deepEqual(ids(await visitor.flush()), ['X', 'Y']);
  assert.deepEqual(ids(await mount(device).login('')), ['X', 'Y']);
});

test('a failed setItem keeps X in memory for the next edit in the same visitor session', async () => {
  const { device, visitor, edited } = await firstGuestEdit('setItem');
  assert.deepEqual(ids(edited), ['X']);
  assert.deepEqual(ids(await mount(device).login('')), []);
  edited.addToCart(item('Y'));
  assert.deepEqual(ids(await visitor.flush()), ['X', 'Y']);
  assert.deepEqual(ids(await mount(device).login('')), ['X', 'Y']);
});

for (const mode of ['remove', 'quantity', 'clear']) {
  for (const editFirst of [true, false]) {
    const order = editFirst ? 'edit then add' : 'add then edit';
    test('delayed notification after A consumes X: preserve only Y (' + mode + ', ' + order + ')', async () => {
      const { device, visitor, edited } = await firstGuestEdit('getItem');
      assert.deepEqual(ids(await mount(device).login('A')), ['X']);
      const line = edited.cart[0].lineId;
      const obsoleteEdit = () => {
        if (mode === 'clear') edited.clearCart();
        if (mode === 'remove') edited.removeFromCart(line);
        if (mode === 'quantity') edited.updateQuantity(line, 2);
      };
      if (editFirst) obsoleteEdit();
      edited.addToCart(item('Y'));
      if (!editFirst) obsoleteEdit();
      // Both operations reach the lock before the external storage notification.
      await visitor.flush();
      const view = await visitor.notify(guest);
      const accountB = await mount(device).login('B');
      const accountA = await mount(device).login('A');
      const lines = state => state.cart.map(row => [row.id, row.quantity]);
      assert.deepEqual([lines(view), lines(accountA), lines(accountB)], [[['Y', 1]], [['X', 1]], [['Y', 1]]]);
    });
  }
}
