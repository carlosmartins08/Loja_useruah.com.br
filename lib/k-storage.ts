import { mergeCartLines, parseCartStorageSnapshot } from './cart-storage';

export type KLine = { variantId: string; sku: string; quantity: number };
export type KCart = { lines: KLine[]; quote: unknown; revision: string };

export const kNamespace = process.env.NEXT_PUBLIC_USERUAH_VISUAL === '1' ? 'ruah-visual:' : 'ruah-k:';
export const K_GUEST_KEY = kNamespace + 'guest:v1';
const lockName = kNamespace + 'cart:v1';
const emptyRevision = 'empty';

type Owner = 'A' | 'B';
type Claim = Pick<Stored, 'revision' | 'items' | 'quote'>;
type Stored = {
  version: 1;
  items: KLine[];
  quote: string | null;
  revision: string;
  previousRevision: string;
  operations: string[];
  reserved?: Partial<Record<Owner, Claim | Claim[]>>;
  mergedGuestRevision?: string;
};

function identifier(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.trim() === value;
}

function validLines(lines: KLine[]) {
  if (!Array.isArray(lines)) return false;
  const variants = new Set<string>();
  const skus = new Set<string>();
  for (const line of lines) {
    if (!identifier(line?.variantId) || !identifier(line.sku) || Object.keys(line).length !== 3 ||
        !Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
        variants.has(line.variantId) || skus.has(line.sku)) return false;
    variants.add(line.variantId);
    skus.add(line.sku);
  }
  return true;
}

function validClaim(value: unknown): value is Claim {
  const row = value as Claim | null;
  return !!row && identifier(row.revision) && row.revision !== emptyRevision &&
    (row.quote === null || identifier(row.quote)) && validLines(row.items);
}

function claims(value?: Claim | Claim[]): Claim[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function validSnapshot(value: unknown, guest: boolean): value is Stored {
  const snapshot = parseCartStorageSnapshot<KLine>(value);
  if (!snapshot || !validClaim(value)) return false;
  const row = value as Partial<Stored>;
  if (row.reserved !== undefined) {
    if (!guest || !row.reserved || typeof row.reserved !== 'object' || Array.isArray(row.reserved)) return false;
    const seen = new Set([snapshot.revision]);
    for (const [owner, value] of Object.entries(row.reserved)) {
      const pending = claims(value);
      if ((owner !== 'A' && owner !== 'B') || !pending.length) return false;
      for (const claim of pending) {
        if (!validClaim(claim) || !claim.items.length ||
            Object.keys(claim).length !== 3 || seen.has(claim.revision)) return false;
        seen.add(claim.revision);
      }
    }
  }
  if (row.mergedGuestRevision !== undefined && (guest || !identifier(row.mergedGuestRevision))) return false;
  const metadata = row.reserved !== undefined || row.mergedGuestRevision !== undefined;
  return Object.keys(row).length === (metadata ? 7 : 6) &&
    identifier(row.previousRevision) && row.previousRevision !== row.revision &&
    Array.isArray(row.operations) && row.operations.length > 0 &&
    row.operations.every(identifier) && new Set(row.operations).size === row.operations.length;
}

function load(key: string): Stored | null {
  let raw;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    throw new Error('K_STORAGE_UNAVAILABLE');
  }
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('K_STORAGE_INVALID');
  }
  if (!validSnapshot(value, key === K_GUEST_KEY)) throw new Error('K_STORAGE_INVALID');
  return value;
}

function persist(key: string, next: unknown, check: () => void) {
  const raw = JSON.stringify(next);
  check();
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    throw new Error('K_WRITE_FAILED');
  }
  // An ambiguous write may already be durable. Never roll it back or apply a delta again.
  try {
    if (window.localStorage.getItem(key) === raw) return;
  } catch {
    throw new Error('K_WRITE_UNCONFIRMED');
  }
  throw new Error('K_WRITE_UNCONFIRMED');
}

async function exclusive<T>(change: () => T): Promise<T> {
  let entered = false;
  try {
    return await window.navigator.locks.request(lockName, () => {
      entered = true;
      return change();
    });
  } catch (error) {
    if (!entered) throw new Error('K_LOCK_UNAVAILABLE');
    throw error;
  }
}

function keyFor(owner: string | null) {
  if (owner === null) return K_GUEST_KEY;
  if (owner !== 'A' && owner !== 'B') throw new Error('K_OWNER_INVALID');
  return kNamespace + 'user:' + owner + ':v1';
}

function cart(row: Stored | null): KCart {
  return { lines: row?.items ?? [], quote: row?.quote ?? null, revision: row?.revision ?? emptyRevision };
}

export async function readKCart(owner: string | null): Promise<KCart> {
  return cart(load(keyFor(owner)));
}

export async function saveKCart(
  owner: string | null, expectedRevision: string, operationId: string, lines: KLine[], quote: unknown, expiresAt?: number | null,
  isCurrent?: () => boolean,
): Promise<KCart> {
  const key = keyFor(owner);
  if (!identifier(expectedRevision) || !identifier(operationId) || !validLines(lines) ||
      (quote !== null && !identifier(quote))) throw new Error('K_INPUT_INVALID');
  // Capture only purchase intent before waiting for other tabs.
  const items = lines.map(({ variantId, sku, quantity }) => ({ variantId, sku, quantity }));
  return exclusive(() => {
    const check = () => assertLive(owner, expiresAt, isCurrent);
    check();
    const current = load(key);
    check();
    if (current?.operations.includes(operationId)) {
      const last = current.operations.at(-1) === operationId;
      if (last && current.previousRevision === expectedRevision && current.quote === quote &&
          JSON.stringify(current.items) === JSON.stringify(items)) return cart(current);
      throw new Error('K_OPERATION_CONFLICT');
    }
    if ((current?.revision ?? emptyRevision) !== expectedRevision) throw new Error('K_REVISION_CONFLICT');
    const next = advance(current, items, quote, operationId);
    if (owner === 'A') trackAddition(current, next);
    persist(key, next, check);
    check();
    return cart(next);
  });
}

function advance(current: Stored | null, items: KLine[], quote: string | null, operationId: string = crypto.randomUUID()): Stored {
  return {
    ...current, version: 1, items, quote, revision: crypto.randomUUID(),
    previousRevision: current?.revision ?? emptyRevision,
    operations: [...(current?.operations ?? []), operationId],
  };
}

function merge(account: Stored | null, claim: Claim): Stored {
  const existing = account?.items ?? [];
  const keyed = (line: KLine) => ({ ...line, lineId: line.sku });
  for (const line of claim.items) {
    const match = existing.find(item => item.sku === line.sku);
    if (match && match.variantId !== line.variantId) throw new Error('K_MERGE_INVALID');
  }
  const items = mergeCartLines(existing.map(keyed), claim.items.map(keyed))
    .map(({ variantId, sku, quantity }) => ({ variantId, sku, quantity }));
  if (!validLines(items)) throw new Error('K_MERGE_INVALID');
  const quote = existing.length && account?.quote !== claim.quote ? null : claim.quote;
  return { ...advance(account, items, quote), mergedGuestRevision: claim.revision };
}

function assertLive(owner: string | null, expiresAt?: number | null, isCurrent?: () => boolean) {
  if (isCurrent && !isCurrent()) throw Error('K_SESSION');
  if (owner === null && expiresAt == null) return;
  if (expiresAt == null || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) throw Error('K_SESSION');
}

function reserve(active: Stored, owner: Owner, check: () => void) {
  const { items, revision, quote } = active;
  const pending = [...claims(active.reserved?.[owner]), { items, revision, quote }];
  // Preserve the v1 single-claim representation whenever possible.
  const reserved = { ...active.reserved, [owner]: pending.length === 1 ? pending[0] : pending };
  const next = { ...advance(active, [], null), reserved };
  persist(K_GUEST_KEY, next, check);
  return next;
}

// A verified code only permits detaching visitor items. Never access account storage here.
export async function reserveGuest(owner: Owner, expiresAt: number, isCurrent?: () => boolean) {
  if (owner !== 'A' && owner !== 'B') throw Error('K_OWNER_INVALID');
  const check = () => assertLive(owner, expiresAt, isCurrent);
  return exclusive(() => {
    check();
    const active = load(K_GUEST_KEY);
    if (active?.items.length) reserve(active, owner, check);
    check();
  });
}

// Only after session confirmation. Drain in order so the single durable receipt
// always covers the head until its removal has itself been verified.
function recover(owner: Owner, key: string, check: () => void): KCart {
  let guest = load(K_GUEST_KEY);
  if (guest?.items.length) guest = reserve(guest, owner, check);
  check();
  let account = load(key);
  const pending = claims(guest?.reserved?.[owner]);
  while (guest?.reserved && pending.length) {
    const claim = pending[0];
    if (account?.mergedGuestRevision !== claim.revision) {
      const before = account;
      account = merge(account, claim);
      if (owner === 'A') trackAddition(before, account);
      persist(key, account, check);
    }
    pending.shift();
    if (pending.length) guest.reserved[owner] = pending.length === 1 ? pending[0] : pending;
    else delete guest.reserved[owner];
    persist(K_GUEST_KEY, guest, check);
  }
  check();
  return cart(account);
}

export async function recoverKCart(owner: Owner, expiresAt: number | null, isCurrent?: () => boolean): Promise<KCart> {
  if (owner !== 'A' && owner !== 'B') throw new Error('K_OWNER_INVALID');
  const key = keyFor(owner);
  const check = () => assertLive(owner, expiresAt, isCurrent);
  try {
    return await exclusive(() => {
      check();
      return recover(owner, key, check);
    });
  } catch (error) {
    if (!(error instanceof Error && error.message === 'K_LOCK_UNAVAILABLE')) throw error;
    check();
    const saved = await readKCart(owner);
    check();
    return saved;
  }
}

// Record uninterrupted additions. A removal followed by a re-add is not a delta.
function trackAddition(before: Stored | null, next: Stored) {
  if (before?.items.length && before.items.every(item => next.items.some(line =>
    line.variantId === item.variantId && line.sku === item.sku && line.quantity >= item.quantity))) {
    next.operations.splice(-1, 0, 'add:' + before.revision + ':' + next.revision);
  }
}

export { validLines as validKLines, exclusive as withKLock, persist as persistKValue };

export function readKOperations(owner: 'A') {
  return load(keyFor(owner))?.operations ?? [];
}

// Caller holds the K lock. The receipt and the resulting lines share one durable write.
export function settleKCart(owner: 'A', revision: string, purchased: KLine[], receipt: string, check: () => void) {
  const key = keyFor(owner);
  const current = load(key);
  if (!current) throw Error('K_REVISION_CONFLICT');
  let cursor = revision;
  for (const op of current.operations) {
    const prefix = 'add:' + cursor + ':';
    if (op.startsWith(prefix)) cursor = op.slice(prefix.length);
  }
  const preserved = cursor !== current.revision || !purchased.every(item => current.items.some(line =>
    line.sku === item.sku && line.variantId === item.variantId && line.quantity >= item.quantity));
  const lines = preserved ? current.items : current.items.flatMap(line => {
    const quantity = line.quantity - (purchased.find(item => item.sku === line.sku)?.quantity ?? 0);
    return quantity ? [{ ...line, quantity }] : [];
  });
  const next = advance(current, lines, preserved ? current.quote : null, receipt + (preserved ? ':kept' : ':applied'));
  persist(key, next, check);
  check();
  return { cart: cart(next), preserved };
}
