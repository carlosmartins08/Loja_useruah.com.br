import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, fstatSync, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, statfsSync, unlinkSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate, metadata } from './storage-policy.mjs';
import { dockerInventory } from './storage-docker.mjs';

export function commonDirectory() {
  return realpathSync(execFileSync('git', ['--no-optional-locks','rev-parse','--path-format=absolute','--git-common-dir'],
    {encoding:'utf8', windowsHide:true,env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)))}).trim());
}
const lockPath = dir => join(dir, 'useruah-storage.lock');
function safeRead(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 16384) throw Error('STORAGE_METADATA');
  return readFileSync(file, 'utf8');
}

// Docker system df reports usage, not the remaining space in Desktop's virtual disk.
// Require a recent operator measurement of that disk as well as host capacity.
export function available(dir, engineId, now = Date.now(), disk = statfsSync) {
  try {
    const proof = JSON.parse(safeRead(join(dir, 'useruah-capacity.json')));
    const age = now - Date.parse(proof.measuredAt);
    if (!engineId || proof.engineId !== engineId || !(age >= 0 && age <= 900000) ||
        !Number.isSafeInteger(proof.availableBytes) || proof.availableBytes < 0 ||
        !/^[A-Z]:$/.test(proof.drive)) return null;
    const used = lstatSync(join(dir,'useruah-capacity.used'),{throwIfNoEntry:false});
    if (used && (!used.isFile() || used.nlink!==1 || used.mtimeMs >= Date.parse(proof.measuredAt))) return null;
    const host = disk(proof.drive + '/');
    return Math.min(proof.availableBytes, host.bavail * host.bsize);
  } catch { return null; }
}

export function reservation(dir) {
  try {
    const lines = safeRead(lockPath(dir)).trim().split('\n');
    const { run, purpose, pid, bytes, created } = JSON.parse(lines[0]);
    const { phase } = JSON.parse(lines.at(-1));
    if (!/^[a-f0-9-]{36}$/.test(run) || !['c1','d3','04b'].includes(purpose) ||
        !Number.isSafeInteger(pid) || !Number.isSafeInteger(bytes) || bytes < 0 ||
        !Number.isFinite(Date.parse(created)) || !/^[a-z-]{1,32}$/.test(phase)) throw Error();
    return { run,purpose,pid,bytes,created,phase };
  } catch (error) {
    return error.code === 'ENOENT' ? null : {phase:'unknown'};
  }
}

export function inspectBudget(snapshot, request, dir = commonDirectory()) {
  const freeBytes = available(dir, snapshot.engineId);
  return { ...evaluate(snapshot, {...request, freeBytes, reservation:reservation(dir)}), freeBytes };
}

function requireRoom(report) {
  if (report.blocked.length) throw Error('STORAGE_' + report.blocked.join('_'));
}
export async function withStorage(purpose, create, operation, {
  dir = commonDirectory(), inventory = dockerInventory, capacity = available,
} = {}) {
  const path = lockPath(dir);
  const inspect = (snapshot,held) => evaluate(snapshot, {purpose, create,
    reservation: held, freeBytes:capacity(dir,snapshot.engineId)});
  const first = inventory();
  requireRoom(inspect(first,reservation(dir)));
  const run = randomUUID(), created = new Date().toISOString();
  const labels = metadata(purpose,run,created);
  const fd = openSync(path,'wx',0o600);
  let release = true, requiredBytes;
  function log(entry) {
    const data = Buffer.from(JSON.stringify(entry) + '\n');
    if (writeSync(fd,data) !== data.length) throw Error('STORAGE_JOURNAL');
    fsyncSync(fd);
  }
  function stage(phase) {
    if (release && capacity === available) {
      // Never spend one Desktop free-space observation twice, even after a partial operation.
      const remaining = available(dir,first.engineId);
      if (remaining===null || remaining<requiredBytes) throw Error('STORAGE_CAPACITY_CHANGED');
      const marker = join(dir,'useruah-capacity.used');
      const previous = lstatSync(marker,{throwIfNoEntry:false});
      if (previous && (!previous.isFile() || previous.nlink!==1 || !/^[a-f0-9-]{36}$/.test(safeRead(marker)))) throw Error('STORAGE_RECEIPT');
      const receipt = openSync(marker,previous ? 'r+' : 'wx',0o600);
      try {
        const stat = fstatSync(receipt);
        if (stat.nlink!==1 || (previous && previous.ino!==stat.ino)) throw Error('STORAGE_RECEIPT');
        if (writeSync(receipt,run,0,'utf8')!==run.length) throw Error('STORAGE_RECEIPT');
        fsyncSync(receipt);
      } finally { closeSync(receipt); }
    }
    release = false;
    log({phase});
  }
  try {
    const before = inventory();
    if (!first.engineId || before.engineId !== first.engineId) throw Error('STORAGE_ENGINE_CHANGED');
    const report = inspect(before,null);
    requireRoom(report);
    if (report.warnings.length) console.warn('STORAGE_WARNING',report.warnings.join(','));
    requiredBytes = report.requestedBytes;
    log({run,purpose,created,pid:process.pid,bytes:report.requestedBytes,phase:'reserved'});
    const result = await operation({run,labels,stage});
    const after = inventory();
    const final = evaluate(after);
    if (!after.complete || before.engineId !== after.engineId ||
        !after.resources.some(r => r.kind === 'volume' && r.purpose === purpose &&
          (purpose !== '04b' || r.run === run))) throw Error('STORAGE_RECONCILE');
    requireRoom(final);
    log({phase:'verified'});
    release = true;
    return result;
  } finally {
    // A crash or error after a side effect keeps the journal for nominal recovery.
    const initial = fstatSync(fd,{bigint:true});
    closeSync(fd);
    if (release) {
      const current = lstatSync(path,{bigint:true});
      if (!initial.ino || current.ino !== initial.ino || current.dev !== initial.dev || current.nlink !== 1n) throw Error('STORAGE_LOCK_CHANGED');
      unlinkSync(path);
    }
  }
}
