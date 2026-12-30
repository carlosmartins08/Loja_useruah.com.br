import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { evaluate, limits, metadata } from '../scripts/lib/storage-policy.mjs';
import { available, inspectBudget, reservation, withStorage } from '../scripts/lib/storage-reservation.mjs';

const engineId = randomUUID();
const ids = Array.from({ length: 9 }, () => randomUUID());
const request = { purpose: '04b', create: true, freeBytes: limits.volume };
const lock = 'useruah-storage.lock';
const proof = 'useruah-capacity.json';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'useruah-storage-test-'));
  t.after(() => {
    for (const name of readdirSync(dir)) {
      assert.ok([lock, proof, 'useruah-capacity.used'].includes(name));
      unlinkSync(join(dir, name));
    }
    rmdirSync(dir);
  });
  return dir;
}

function volume(purpose, bytes, run) {
  const name = run ? 'useruah-04b-' + run : 'useruah_' + purpose + '_mysql_data';
  return { kind: 'volume', purpose, bytes, run, id: name, name, links: 1 };
}

function snapshot(runs = [], extra = []) {
  const resources = [...runs.map(run => volume('04b', 200_000_000, run)), ...extra];
  const bytes = resources.reduce((total, r) => total + r.bytes, 0);
  return { engineId, complete: true, resources, bytes, runs, activeRuns: [] };
}

const options = (dir, inventory = () => snapshot()) => ({ dir, inventory, capacity: () => limits.docker });

// A real IPC barrier keeps the winner inside the critical section until the other process has failed.
async function compete(dir) {
  const runs = ids.slice(0, 7);
  process.send('ready');
  await once(process, 'message');
  try {
    await withStorage('04b', true, async ({ stage, run }) => {
      stage('creating');
      runs.push(run);
      process.send('held');
      await once(process, 'message');
    }, options(dir, () => snapshot([...runs])));
    process.send('verified');
  } catch (error) {
    if (error.code !== 'EEXIST' && !error.message.includes('RESERVED_OR_INTERRUPTED')) throw error;
    process.send('blocked');
  }
  process.disconnect();
}

if (process.argv[2] === 'contender' && process.send) {
  await compete(process.argv[3]);
} else {
  test('two processes contend for the eighth slot, only one enters and verifies', { timeout: 20000 }, async t => {
    const dir = fixture(t);
    const children = [1, 2].map(() => fork(new URL(import.meta.url), ['contender', dir],
      { execArgv: [], windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }));
    const closed = children.map(child => once(child, 'close'));
    const messages = () => Promise.all(children.map(child => once(child, 'message').then(([value]) => value)));
    try {
      assert.deepEqual(await messages(), ['ready', 'ready']);
      const results = messages();
      children.forEach(child => child.send('start'));
      const outcomes = await results;
      assert.deepEqual([...outcomes].sort(), ['blocked', 'held']);
      const winner = children[outcomes.indexOf('held')];
      assert.equal(reservation(dir).pid, winner.pid);
      const verified = once(winner, 'message');
      winner.send('release');
      assert.equal((await verified)[0], 'verified');
      assert.deepEqual(await Promise.all(closed), [[0, null], [0, null]]);
      assert.equal(reservation(dir), null);
    } finally {
      for (const child of children) if (child.exitCode === null) child.kill();
      await Promise.all(closed);
    }
  });

  test('limits include current runs, active jobs, conservative estimates and outstanding bytes', () => {
    const seven = snapshot(ids.slice(0, 7));
    assert.equal(evaluate(seven, request).status, 'warning');
    assert.ok(evaluate({ ...seven, activeRuns: [ids[0]] }, request).blocked.includes('04B_ACTIVE'));
    assert.ok(evaluate(snapshot(ids.slice(0, 8)), request).blocked.includes('04B_LIMIT'));
    assert.equal(evaluate(snapshot(ids.slice(0, 8))).status, 'warning');
    assert.ok(evaluate(snapshot(ids)).blocked.includes('04B_LIMIT'));
    const bytes = limits.docker - limits.volume;
    const exact = snapshot([], [{ kind: 'image', id: 'mysql', name: 'mysql', purpose: 'shared', bytes }]);
    assert.equal(evaluate(exact, request).projectedBytes, limits.docker);
    assert.equal(evaluate(exact, request).status, 'warning');
    assert.ok(evaluate({ ...exact, upperBytes: bytes + 1 }, request).blocked.includes('PROJECT_LIMIT'));
    const held = evaluate(exact, { ...request, reservation: { bytes: 1 } });
    assert.ok(held.blocked.includes('RESERVED_OR_INTERRUPTED') && held.blocked.includes('PROJECT_LIMIT'));
    assert.ok(evaluate(seven, { ...request, freeBytes: limits.volume - 1 }).blocked.includes('DISK_FULL'));
    assert.ok(evaluate({ ...seven, complete: false }, request).blocked.includes('INVENTORY_INCOMPLETE'));
    assert.throws(() => metadata('unrecognized', ids[0]), /STORAGE_POLICY/);
  });

  test('existing schemas consume the remaining volume allowance only', () => {
    const grow = { purpose: 'c1', freeBytes: 100_000_000 };
    const current = snapshot([], [volume('c1', 400_000_000)]);
    const report = evaluate(current, grow);
    assert.equal(report.status, 'warning');
    assert.equal(report.requestedBytes, 100_000_000);
    assert.ok(evaluate(current, { ...grow, create: true }).blocked.includes('VOLUME_IDENTITY'));
    assert.ok(evaluate(snapshot(), grow).blocked.includes('VOLUME_IDENTITY'));
    assert.ok(evaluate(snapshot([], [volume('c1', limits.volume)]), grow).blocked.includes('VOLUME_FULL'));
    assert.ok(evaluate(snapshot([], [volume('c1', limits.volume + 1)])).blocked.includes('VOLUME_LIMIT'));
  });

  test('future finance and staging ceilings include related layers without enabling those environments',()=>{
    for(const purpose of ['finance','staging']) {
      const current = snapshot([], [volume(purpose,limits[purpose]*0.8)]);
      assert.ok(evaluate(current).warnings.includes('PURPOSE_USAGE:'+purpose));
      assert.ok(evaluate(current,{purpose}).blocked.includes('UNKNOWN_PURPOSE'));
      const over = snapshot([], [volume(purpose,limits[purpose]),{kind:'container',purpose,bytes:1}]);
      assert.ok(evaluate(over).blocked.includes('PURPOSE_LIMIT'));
    }
  });

  test('capacity proof binds engine, host disk and age, missing proof blocks without writes', async t => {
    const dir = fixture(t);
    const now = Date.now();
    const disk = drive => {
      assert.equal(drive, 'C:/');
      return { bavail: 25, bsize: 100 };
    };
    assert.equal(available(dir, engineId), null);
    assert.ok(inspectBudget(snapshot(), request, dir).blocked.includes('CAPACITY_UNKNOWN'));
    await assert.rejects(withStorage('04b', true, assert.fail, { dir, inventory: () => snapshot() }), /CAPACITY_UNKNOWN/);
    assert.deepEqual(readdirSync(dir), []);
    const data = { engineId, availableBytes: 4000, measuredAt: new Date(now).toISOString(), drive: 'C:' };
    writeFileSync(join(dir, proof), JSON.stringify(data));
    assert.equal(available(dir, engineId, now + 900000, disk), 2500);
    assert.equal(available(dir, engineId, now + 900001, disk), null);
    assert.equal(available(dir, engineId, now - 1, disk), null);
    assert.equal(available(dir, randomUUID(), now, disk), null);
    assert.equal(available(dir, engineId, now, () => { throw Error('unavailable'); }), null);
    writeFileSync(join(dir, proof), JSON.stringify({ ...data, availableBytes: 1200 }));
    assert.equal(available(dir, engineId, now, disk), 1200);
    writeFileSync(join(dir,'useruah-capacity.used'), randomUUID());
    writeFileSync(join(dir,proof), JSON.stringify({...data,measuredAt:new Date(now-5000).toISOString()}));
    assert.equal(available(dir,engineId,now,disk),null);
  });

  test('recheck the inventory, engine and capacity under lock before touching resources', async t => {
    const dir = fixture(t);
    for (const changed of [snapshot(ids.slice(0, 8)), { ...snapshot(), engineId: randomUUID() }]) {
      let reads = 0;
      await assert.rejects(withStorage('04b', true, assert.fail,
        options(dir, () => ++reads === 1 ? snapshot() : changed)), /STORAGE_/);
      assert.equal(reservation(dir), null);
    }
    let capacityChecks = 0;
    await assert.rejects(withStorage('04b', true, assert.fail, {
      ...options(dir), capacity: () => ++capacityChecks === 1 ? limits.docker : null,
    }), /CAPACITY_UNKNOWN/);
    assert.equal(reservation(dir), null);
  });

  test('journal records progress and releases only after reconciliation or an early abort', async t => {
    const dir = fixture(t);
    await assert.rejects(withStorage('d3', true, () => { throw Error('early'); }, options(dir)), /early/);
    assert.equal(reservation(dir), null);
    let current = snapshot([], [volume('c1', 200_000_000)]);
    const value = await withStorage('c1', false, ({ stage, run, labels }) => {
      const entry = reservation(dir);
      assert.equal(entry.phase, 'reserved');
      assert.equal(entry.bytes, limits.volume - current.bytes);
      assert.equal(entry.run, run);
      assert.equal(labels.compose.STORAGE_RUN, run);
      assert.ok(labels.args.includes('useruah.purpose=c1'));
      stage('schema');
      assert.equal(reservation(dir).phase, 'schema');
      current = snapshot([], [volume('c1', 250_000_000)]);
      return 42;
    }, options(dir, () => current));
    assert.equal(value, 42);
    assert.equal(reservation(dir), null);
  });

  test('a failed side effect leaves the journal intact and blocks subsequent provisioning', async t => {
    const dir = fixture(t);
    await assert.rejects(withStorage('d3', true, ({ stage }) => {
      stage('volume');
      throw Error('interrupted');
    }, options(dir)), /interrupted/);
    const file = join(dir, lock);
    const before = readFileSync(file);
    assert.equal(reservation(dir).phase, 'volume');
    assert.equal(inspectBudget(snapshot(), {}, dir).reservedBytes, limits.volume);
    await assert.rejects(withStorage('d3', true, assert.fail, options(dir)), /RESERVED_OR_INTERRUPTED/);
    assert.deepEqual(readFileSync(file), before);
    writeFileSync(file, '{"incomplete":');
    assert.deepEqual(reservation(dir), { phase: 'unknown' });
    await assert.rejects(withStorage('d3', true, assert.fail, options(dir)), /RESERVED_OR_INTERRUPTED/);
    assert.equal(readFileSync(file, 'utf8'), '{"incomplete":');
  });

  for (const [description, purpose, create, after] of [
    ['engine changed', '04b', true, run => ({ ...snapshot([run]), engineId: randomUUID() })],
    ['wrong run', '04b', true, () => snapshot([ids[0]])],
    ['missing new volume', 'd3', true, () => snapshot()],
    ['lost existing volume', 'c1', false, () => snapshot()],
  ]) {
    test('preserve journal on reconciliation failure: ' + description, async t => {
      const dir = fixture(t);
      let current = create ? snapshot() : snapshot([], [volume('c1', 10)]);
      await assert.rejects(withStorage(purpose, create, ({ run, stage }) => {
        stage('mutated');
        current = after(run);
      }, options(dir, () => current)), /STORAGE_/);
      assert.equal(reservation(dir).phase, 'mutated');
    });
  }
}
