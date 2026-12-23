export const GUEST_CART_STORAGE_KEY = 'ruah-cart:guest:v1';

export interface CartStorageSnapshot<T> {
  version: 1;
  revision: string;
  mergedGuestRevision?: string;
  items: T[];
}

export interface CartStorageLine {
  lineId: string;
  quantity: number;
}

export function getUserCartStorageKey(userId: string) {
  const normalizedUserId = userId.trim();
  return normalizedUserId ? `ruah-cart:user:${encodeURIComponent(normalizedUserId)}:v1` : null;
}

export function parseCartStorageSnapshot<T>(value: unknown): CartStorageSnapshot<T> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.version !== 1 || !identifier(row.revision) || !Array.isArray(row.items)) return null;
  if (row.mergedGuestRevision !== undefined && !identifier(row.mergedGuestRevision)) return null;
  return {
    version: 1,
    revision: row.revision,
    mergedGuestRevision: typeof row.mergedGuestRevision === 'string' ? row.mergedGuestRevision : undefined,
    items: row.items as T[],
  };
}

export function mergeCartLines<T extends CartStorageLine>(accountItems: readonly T[], guestItems: readonly T[]) {
  const merged: T[] = [];
  const accountIndexByLineId = new Map<string, number>();

  for (const item of [...accountItems, ...guestItems]) {
    const accountIndex = accountIndexByLineId.get(item.lineId);
    if (accountIndex === undefined) {
      accountIndexByLineId.set(item.lineId, merged.length);
      merged.push({ ...item });
      continue;
    }

    const accountItem = merged[accountIndex];
    merged[accountIndex] = {
      ...accountItem,
      quantity: accountItem.quantity + item.quantity,
    };
  }

  return merged;
}

export function mergeGuestCartSnapshot<T extends CartStorageLine>(
  account: CartStorageSnapshot<T> | null,
  guest: CartStorageSnapshot<T> | null
) {
  const accountItems = account?.items ?? [];
  if (!guest || guest.items.length === 0) {
    return {
      items: accountItems,
      mergedGuestRevision: account?.mergedGuestRevision,
      guestAlreadyMerged: false,
    };
  }

  if (account?.mergedGuestRevision === guest.revision) {
    return {
      items: accountItems,
      mergedGuestRevision: guest.revision,
      guestAlreadyMerged: true,
    };
  }

  return {
    items: mergeCartLines(accountItems, guest.items),
    mergedGuestRevision: guest.revision,
    guestAlreadyMerged: false,
  };
}

// The unmarked guest v1 key cannot prove that an earlier account did not import it.
export const ACTIVE_GUEST_KEY = 'ruah-cart:guest:active:v1';
export const getPendingKey = (accountKey: string) => accountKey + ':pending';

type Snapshot<T> = CartStorageSnapshot<T>;
type Pending = { token: string; revision: string };
type Visitors<T> = {
  version: 1;
  active: Snapshot<T> | null;
  reserved: { token: string; snapshot: Snapshot<T> }[];
};

type Read<T> =
  | { state: 'missing' }
  | { state: 'valid'; value: T }
  | { state: 'unavailable' | 'invalid' };

function read<T>(key: string, parse: (value: unknown) => T | null): Read<T> {
  let raw;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return { state: 'unavailable' };
  }
  if (raw === null) return { state: 'missing' };
  try {
    const value = parse(JSON.parse(raw));
    return value === null ? { state: 'invalid' } : { state: 'valid', value };
  } catch {
    return { state: 'invalid' };
  }
}

type WriteResult = 'failed' | 'unconfirmed' | 'confirmed';

function writeAndVerify(key: string, value: unknown): WriteResult {
  let raw;
  try {
    raw = value === null ? null : JSON.stringify(value);
    if (raw === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
  } catch {
    return 'failed';
  }
  try {
    return window.localStorage.getItem(key) === raw ? 'confirmed' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

// Recovery may advance or clean up a reservation only after a verified write.
function persist(key: string, value: unknown): boolean {
  return writeAndVerify(key, value) === 'confirmed';
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parsePending(value: unknown): Pending | null {
  const row = value as Partial<Pending> | null;
  return identifier(row?.token) && identifier(row?.revision)
    ? { token: row.token, revision: row.revision } : null;
}

function parseVisitors<T>(value: unknown, parse: (raw: unknown) => Snapshot<T> | null): Visitors<T> | null {
  const row = value as Visitors<T> | null;
  if (row?.version !== 1 || !Array.isArray(row.reserved)) return null;
  if (row.active !== null && !parse(row.active)) return null;
  const tokens = new Set<string>();
  const revisions = new Set([row.active?.revision]);
  for (const entry of row.reserved) {
    if (!identifier(entry?.token) || !parse(entry.snapshot)?.items.length ||
        tokens.has(entry.token) || revisions.has(entry.snapshot.revision)) return null;
    tokens.add(entry.token);
    revisions.add(entry.snapshot.revision);
  }
  // Keep unrelated reservations byte-for-byte equivalent at the JSON value level.
  return row;
}

export function createCartStorage<T extends CartStorageLine>(
  parse: (raw: unknown) => Snapshot<T> | null,
  revision: () => string,
  reprice: (items: T[]) => T[],
) {
  function visitors() {
    const result = read(ACTIVE_GUEST_KEY, value => parseVisitors(value, parse));
    if (result.state === 'missing') return { version: 1 as const, active: null, reserved: [] };
    return result.state === 'valid' ? result.value : undefined;
  }

  // null means absent, undefined means the read could not be trusted.
  function current(key: string) {
    if (key === ACTIVE_GUEST_KEY) {
      const guests = visitors();
      return guests?.active ? parse(guests.active) : guests?.active;
    }
    const result = read(key, parse);
    if (result.state === 'missing') return null;
    return result.state === 'valid' ? result.value : undefined;
  }

  function save(key: string, snapshot: Snapshot<T>): WriteResult {
    if (key !== ACTIVE_GUEST_KEY) return writeAndVerify(key, snapshot);
    const guests = visitors();
    return guests ? writeAndVerify(key, { ...guests, active: snapshot }) : 'failed';
  }

  // Called synchronously inside the same origin-wide exclusive lock as ordinary writes.
  function recover(key: string, account: Snapshot<T> | null, resume = true): Snapshot<T> | null {
    const guests = visitors();
    const pendingKey = getPendingKey(key);
    const stored = read(pendingKey, parsePending);
    if (!guests || (stored.state !== 'valid' && stored.state !== 'missing')) return account;
    let pending = stored.state === 'valid' ? stored.value : null;
    let claim = guests.reserved.find(entry => entry.token === pending?.token);
    if (claim && pending?.revision !== claim.snapshot.revision) return account;

    if (!claim) {
      const active = guests.active;
      if (!active?.items.length) {
        if (pending && account?.mergedGuestRevision === pending.revision) persist(pendingKey, null);
        return account;
      }
      if (!pending || pending.revision !== active.revision) {
        pending = { token: revision(), revision: active.revision };
        if (!persist(pendingKey, pending)) return account;
      }
      // One key moves the guest out of circulation before any account gains its items.
      claim = { token: pending.token, snapshot: active };
      guests.reserved.push(claim);
      guests.active = null;
      if (!persist(ACTIVE_GUEST_KEY, guests)) return account;
    }
    const guest = parse(claim.snapshot);
    if (!guest) return account;
    const merged = mergeGuestCartSnapshot(account, guest);
    if (!merged.guestAlreadyMerged) {
      const next = { version: 1 as const, revision: revision(), items: reprice(merged.items),
        mergedGuestRevision: guest.revision };
      if (!parse(next) || !persist(key, next)) return account;
      account = next;
    }
    guests.reserved = guests.reserved.filter(entry => entry !== claim);
    if (persist(ACTIVE_GUEST_KEY, guests.active || guests.reserved.length ? guests : null)) {
      // Finish an earlier claim before taking the one new active revision.
      if (persist(pendingKey, null) && resume && guests.active?.items.length) {
        return recover(key, account, false);
      }
    }
    return account;
  }

  return { current, save, recover };
}
