import { parseCartStorageSnapshot } from './cart-storage';

export type KLine = { variantId: string; sku: string; quantity: number };
export type KCart = { lines: KLine[]; quote: unknown; revision: string };

export const K_GUEST_KEY = 'ruah-k:guest:v1';
const lockName = 'ruah-k:cart:v1';
const emptyRevision = 'empty';

type Stored = {
  version: 1;
  items: KLine[];
  quote: string | null;
  revision: string;
  previousRevision: string;
  operations: string[];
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

function validSnapshot(value: unknown): value is Stored {
  const snapshot = parseCartStorageSnapshot<KLine>(value);
  if (!snapshot || !validLines(snapshot.items)) return false;
  const row = value as Partial<Stored>;
  return Object.keys(row).length === 6 && identifier(row.revision) && row.revision !== emptyRevision &&
    identifier(row.previousRevision) && row.previousRevision !== row.revision &&
    (row.quote === null || identifier(row.quote)) &&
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
  if (!validSnapshot(value)) throw new Error('K_STORAGE_INVALID');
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
  if (owner !== null) throw new Error('K_OWNER_INVALID');
  return K_GUEST_KEY;
}

function cart(row: Stored | null): KCart {
  return { lines: row?.items ?? [], quote: row?.quote ?? null, revision: row?.revision ?? emptyRevision };
}

export async function readKCart(owner: string | null): Promise<KCart> {
  return cart(load(keyFor(owner)));
}

export async function saveKCart(
  owner: string | null, expectedRevision: string, operationId: string, lines: KLine[], quote: unknown,
): Promise<KCart> {
  const key = keyFor(owner);
  if (!identifier(expectedRevision) || !identifier(operationId) || !validLines(lines) ||
      (quote !== null && !identifier(quote))) throw new Error('K_INPUT_INVALID');
  // Capture only purchase intent before waiting for other tabs.
  const items = lines.map(({ variantId, sku, quantity }) => ({ variantId, sku, quantity }));
  return exclusive(() => {
    const current = load(key);
    if (current?.operations.includes(operationId)) {
      const last = current.operations.at(-1) === operationId;
      if (last && current.previousRevision === expectedRevision && current.quote === quote &&
          JSON.stringify(current.items) === JSON.stringify(items)) return cart(current);
      throw new Error('K_OPERATION_CONFLICT');
    }
    if ((current?.revision ?? emptyRevision) !== expectedRevision) throw new Error('K_REVISION_CONFLICT');
    const next: Stored = {
      version: 1, items, quote, revision: crypto.randomUUID(), previousRevision: expectedRevision,
      operations: [...(current?.operations ?? []), operationId],
    };
    persist(key, next);
    return cart(next);
  });
}
