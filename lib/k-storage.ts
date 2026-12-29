import { mergeCartLines, parseCartStorageSnapshot } from './cart-storage';

export type KLine = { variantId: string; sku: string; quantity: number };
export type KCart = { lines: KLine[]; quote: unknown; revision: string };

export const K_GUEST_KEY = 'ruah-k:guest:v1';
const lockName = 'ruah-k:cart:v1';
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
  reserved?: Partial<Record<Owner, Claim>>;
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

function validSnapshot(value: unknown, guest: boolean): value is Stored {
  const snapshot = parseCartStorageSnapshot<KLine>(value);
  if (!snapshot || !validClaim(value)) return false;
  const row = value as Partial<Stored>;
  if (row.reserved !== undefined) {
    if (!guest || !row.reserved || typeof row.reserved !== 'object' || Array.isArray(row.reserved)) return false;
    const seen = new Set([snapshot.revision]);
    for (const [owner, claim] of Object.entries(row.reserved)) {
      if ((owner !== 'A' && owner !== 'B') || !validClaim(claim) || !claim.items.length ||
          Object.keys(claim).length !== 3 || seen.has(claim.revision)) return false;
      seen.add(claim.revision);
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

function persist(key: string, next: Stored) {
  const raw = JSON.stringify(next);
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
  return 'ruah-k:user:' + owner + ':v1';
}

function cart(row: Stored | null): KCart {
  return { lines: row?.items ?? [], quote: row?.quote ?? null, revision: row?.revision ?? emptyRevision };
}

export async function readKCart(owner: string | null): Promise<KCart> {
  return cart(load(keyFor(owner)));
}

export async function saveKCart(
  owner: string | null, expectedRevision: string, operationId: string, lines: KLine[], quote: unknown, expiresAt?: number | null,
): Promise<KCart> {
  const key = keyFor(owner);
  if (!identifier(expectedRevision) || !identifier(operationId) || !validLines(lines) ||
      (quote !== null && !identifier(quote))) throw new Error('K_INPUT_INVALID');
  // Capture only purchase intent before waiting for other tabs.
  const items = lines.map(({ variantId, sku, quantity }) => ({ variantId, sku, quantity }));
  return exclusive(() => {
    assertLive(expiresAt);
    const current = load(key);
    if (current?.operations.includes(operationId)) {
      const last = current.operations.at(-1) === operationId;
      if (last && current.previousRevision === expectedRevision && current.quote === quote &&
          JSON.stringify(current.items) === JSON.stringify(items)) return cart(current);
      throw new Error('K_OPERATION_CONFLICT');
    }
    if ((current?.revision ?? emptyRevision) !== expectedRevision) throw new Error('K_REVISION_CONFLICT');
    const next = advance(current, items, quote, operationId);
    persist(key, next);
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

function assertLive(expiresAt?: number | null) {
  if (expiresAt != null && Date.now() >= expiresAt) throw Error('K_SESSION');
}

function reserve(active: Stored, owner: Owner) {
  const { items, revision, quote } = active;
  const next = { ...advance(active, [], null), reserved: { ...active.reserved, [owner]: { items, revision, quote } } };
  persist(K_GUEST_KEY, next);
  return next;
}

// Verify the destination code first. Never establish a session over an unclaimed guest cart.
export async function reserveGuest(owner: Owner, expiresAt: number) {
  if (owner !== 'A' && owner !== 'B') throw Error('K_OWNER_INVALID');
  return exclusive(() => {
    assertLive(expiresAt);
    const active = load(K_GUEST_KEY);
    if (!active?.items.length) return;
    if (active.reserved?.[owner]) {
      // Finish an interrupted transfer before detaching a newer guest revision.
      recover(owner, keyFor(owner));
    } else reserve(active, owner);
  });
}

function recover(owner: Owner, key: string): KCart {
  const guest = load(K_GUEST_KEY);
  if (!guest) return cart(load(key));
  let active = guest;
  // At most one interrupted claim for this owner, then one newer active revision.
  while (active.reserved?.[owner] || active.items.length) {
    let claim = active.reserved?.[owner];
    if (!claim) {
      const { items, revision, quote } = active;
      claim = { items, revision, quote };
      // One verified write detaches the visitor before any account can import it.
      active = reserve(active, owner);
    }
    const account = load(key);
    if (account?.mergedGuestRevision !== claim.revision) persist(key, merge(account, claim));
    // A cleanup failure leaves both the claim and its receipt available on reload.
    delete active.reserved?.[owner];
    persist(K_GUEST_KEY, active);
  }
  return cart(load(key));
}

export async function recoverKCart(owner: Owner, expiresAt?: number | null): Promise<KCart> {
  if (owner !== 'A' && owner !== 'B') throw new Error('K_OWNER_INVALID');
  const key = keyFor(owner);
  try {
    return await exclusive(() => {
      assertLive(expiresAt);
      return recover(owner, key);
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'K_LOCK_UNAVAILABLE') return readKCart(owner);
    throw error;
  }
}
