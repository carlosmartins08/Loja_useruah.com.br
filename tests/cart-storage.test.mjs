import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libPath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/cart-storage.ts');
const source = await readFile(libPath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { GUEST_CART_STORAGE_KEY, getUserCartStorageKey, mergeCartLines, mergeGuestCartSnapshot, parseCartStorageSnapshot } =
  await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('cart storage keys isolate guest and encoded account identities', () => {
  assert.equal(GUEST_CART_STORAGE_KEY, 'ruah-cart:guest:v1');
  assert.equal(getUserCartStorageKey('  user/one  '), 'ruah-cart:user:user%2Fone:v1');
  assert.equal(getUserCartStorageKey('  '), null);
});

test('guest merge combines matching lines while keeping account metadata and guest-only lines', () => {
  const account = [{ lineId: 'item:sku:M', quantity: 1, name: 'Account copy' }];
  const guest = [
    { lineId: 'item:sku:M', quantity: 2, name: 'Guest copy' },
    { lineId: 'other:sku:G', quantity: 1, name: 'Guest only' },
  ];
  assert.deepEqual(mergeCartLines(account, guest), [
    { lineId: 'item:sku:M', quantity: 3, name: 'Account copy' },
    { lineId: 'other:sku:G', quantity: 1, name: 'Guest only' },
  ]);
});

test('duplicate lines already stored in an account snapshot are consolidated', () => {
  const stored = [
    { lineId: 'line-1', quantity: 1, name: 'First copy' },
    { lineId: 'line-1', quantity: 2, name: 'Duplicate copy' },
  ];
  assert.deepEqual(mergeCartLines(stored, []), [
    { lineId: 'line-1', quantity: 3, name: 'First copy' },
  ]);
});

test('guest snapshot receipt prevents duplicate quantities after interrupted cleanup', () => {
  const account = { version: 1, revision: 'account-r2', mergedGuestRevision: 'guest-r1', items: [{ lineId: 'line-1', quantity: 3 }] };
  const guest = { version: 1, revision: 'guest-r1', items: [{ lineId: 'line-1', quantity: 2 }] };
  const result = mergeGuestCartSnapshot(account, guest);
  assert.equal(result.guestAlreadyMerged, true);
  assert.equal(result.items[0].quantity, 3);
});

test('a new guest revision merges once and is recorded for retry safety', () => {
  const account = { version: 1, revision: 'account-r1', items: [{ lineId: 'same', quantity: 1 }] };
  const guest = { version: 1, revision: 'guest-r2', items: [{ lineId: 'same', quantity: 2 }, { lineId: 'new', quantity: 1 }] };
  const result = mergeGuestCartSnapshot(account, guest);
  assert.equal(result.guestAlreadyMerged, false);
  assert.equal(result.mergedGuestRevision, 'guest-r2');
  assert.deepEqual(result.items.map(({ lineId, quantity }) => [lineId, quantity]), [['same', 3], ['new', 1]]);
  assert.equal(mergeGuestCartSnapshot({ ...account, mergedGuestRevision: result.mergedGuestRevision }, guest).items[0].quantity, 1);
});

test('stored cart snapshots reject unsupported or malformed envelopes', () => {
  assert.equal(parseCartStorageSnapshot([]), null);
  assert.equal(parseCartStorageSnapshot({ version: 2, revision: 'r1', items: [] }), null);
  assert.equal(parseCartStorageSnapshot({ version: 1, revision: '', items: [] }), null);
  assert.deepEqual(parseCartStorageSnapshot({ version: 1, revision: 'r1', items: [] }), {
    version: 1,
    revision: 'r1',
    mergedGuestRevision: undefined,
    items: [],
  });
});
