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
  if (row.version !== 1 || typeof row.revision !== 'string' || !row.revision || !Array.isArray(row.items)) return null;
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
