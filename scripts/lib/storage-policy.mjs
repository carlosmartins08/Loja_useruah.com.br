// Decimal bytes. The runtime and the reports must use the same limits.
const MB = 1_000_000;
export const limits = Object.freeze({
  docker: 6000 * MB, warning: 0.8, runs: 8, volume: 500 * MB,
  finance: 1000 * MB, staging: 5000 * MB, dependencies: 1000 * MB,
  build: 1500 * MB, evidence: 100 * MB, exports: 250 * MB,
});

const retention = {
  '04b': ['qa', '7d-review', 'accepted-proof-preserved'],
  c1: ['dev', 'protected', 'replacement-and-recovery'],
  d3: ['dev', 'protected', 'consumers-retired-and-recovery'],
};
export function metadata(purpose, run, created = new Date().toISOString()) {
  if (!Object.hasOwn(retention, purpose) || !/^[a-f0-9-]{36}$/.test(run)) throw Error('STORAGE_POLICY');
  const [environment, keep, condition] = retention[purpose];
  const labels = {
    project: 'useruah', environment, stage: purpose, purpose, run,
    owner: 'infra', created, retention: keep, 'disposal-condition': condition,
  };
  return {
    args: Object.entries(labels).flatMap(([key,value]) => ['--label', 'useruah.' + key + '=' + value]),
    compose: { STORAGE_RUN: run, STORAGE_CREATED: created },
  };
}

const amount = n => Number.isSafeInteger(n) && n >= 0;
export function evaluate(snapshot, {purpose, create = false, freeBytes, reservation = null} = {}) {
  const blocked = [], warnings = [];
  const { resources, bytes, runs, activeRuns } = snapshot;
  if (!snapshot.complete || !amount(bytes)) blocked.push('INVENTORY_INCOMPLETE');
  if (runs.length > limits.runs) blocked.push('04B_LIMIT');
  if (reservation) blocked.push('RESERVED_OR_INTERRUPTED');
  const byPurpose = {};
  for (const resource of resources) {
    if (!amount(resource.bytes)) blocked.push('UNKNOWN_RESOURCE_SIZE');
    const key = resource.purpose;
    byPurpose[key] = (byPurpose[key] ?? 0) + resource.bytes;
  }
  for (const key of ['finance','staging']) {
    if (byPurpose[key] >= limits[key] * limits.warning) warnings.push('PURPOSE_USAGE:' + key);
    if (byPurpose[key] > limits[key]) blocked.push('PURPOSE_LIMIT');
  }
  const volumes = resources.filter(r => r.kind === 'volume');
  const own = volumes.filter(r => r.purpose === purpose);
  const provisioning = purpose !== undefined;
  if (provisioning && !Object.hasOwn(retention, purpose)) blocked.push('UNKNOWN_PURPOSE');
  if (purpose === '04b' && create) {
    if (runs.length >= limits.runs) blocked.push('04B_LIMIT');
    if (activeRuns.length) blocked.push('04B_ACTIVE');
  }
  if (purpose !== '04b' && provisioning &&
      (create ? own.length !== 0 : own.length !== 1)) blocked.push('VOLUME_IDENTITY');
  if (runs.length >= limits.runs * limits.warning) warnings.push('04B_USAGE');
  for (const v of volumes) {
    if (!amount(v.bytes)) blocked.push('UNKNOWN_VOLUME_SIZE');
    if (['history','finance','staging'].includes(v.purpose)) continue;
    if (v.bytes >= limits.volume * limits.warning) warnings.push('VOLUME_USAGE:' + v.name);
    if (v.bytes > limits.volume) blocked.push('VOLUME_LIMIT');
  }
  // Reserve all remaining space up to the target volume ceiling, not a second C1 for each schema.
  const delta = !provisioning ? 0 : create ? limits.volume :
    Math.max(0, limits.volume - (own[0]?.bytes ?? 0));
  if (provisioning && !create && own[0]?.bytes >= limits.volume) blocked.push('VOLUME_FULL');
  const held = amount(reservation?.bytes) ? reservation.bytes : 0;
  const projected = Math.max(bytes,snapshot.upperBytes ?? bytes) + delta + held;
  if (!amount(projected) || projected > limits.docker) blocked.push('PROJECT_LIMIT');
  if (projected >= limits.docker * limits.warning) warnings.push('PROJECT_USAGE');
  if (provisioning && !amount(freeBytes)) blocked.push('CAPACITY_UNKNOWN');
  else if (provisioning && freeBytes < delta) blocked.push('DISK_FULL');
  return { status: blocked.length ? 'blocked' : warnings.length ? 'warning' : 'ok',
    blocked: [...new Set(blocked)], warnings, byPurpose, residentBytes:bytes, reservedBytes:held,
    requestedBytes:delta, projectedBytes:projected, limitBytes:limits.docker };
}
