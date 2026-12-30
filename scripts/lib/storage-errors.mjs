// Reservation failures are single codes. Policy rejections join distinct reasons with "_".
const failures = new Set([
  'POLICY', 'METADATA', 'JOURNAL', 'CAPACITY_CHANGED', 'RECEIPT',
  'ENGINE_CHANGED', 'RECONCILE', 'LOCK_CHANGED',
]);
const reasons = [
  'INVENTORY_INCOMPLETE', '04B_LIMIT', 'RESERVED_OR_INTERRUPTED', 'UNKNOWN_RESOURCE_SIZE',
  'PURPOSE_LIMIT', 'UNKNOWN_PURPOSE', '04B_ACTIVE', 'VOLUME_IDENTITY', 'UNKNOWN_VOLUME_SIZE',
  'VOLUME_LIMIT', 'VOLUME_FULL', 'PROJECT_LIMIT', 'CAPACITY_UNKNOWN', 'DISK_FULL',
];

export function storageErrorCode(error) {
  const message = error?.message;
  if (typeof message !== 'string' || !message.startsWith('STORAGE_')) return null;
  let remaining = message.slice('STORAGE_'.length);
  if (failures.has(remaining)) return message;
  const unused = new Set(reasons);
  while (remaining) {
    if (unused.has(remaining)) return message;
    const part = reasons.find(code => remaining.startsWith(code + '_'));
    if (!part || !unused.delete(part)) break;
    remaining = remaining.slice(part.length + 1);
  }
  return 'STORAGE_INVALID';
}
