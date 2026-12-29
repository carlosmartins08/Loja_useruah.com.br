import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/mysql-runtime.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = compileFunction(compiled, ['exports', 'require', 'process']);
const requireModule = createRequire(import.meta.url);
const migrations = ['init/001_payments.sql', ...readdirSync('infra/mysql/migrations')
  .filter((name) => /^\d+_.*\.sql$/.test(name)).sort().map((name) => 'migrations/' + name)]
  .map((file) => ({
    version: file.split('/')[1].slice(0, 3),
    migration_name: file.split('/')[1],
    checksum: createHash('sha256').update(readFileSync('infra/mysql/' + file)).digest('hex'),
  }));

function driverError(code) {
  return Object.assign(new Error('sensitive'), { code, sql: 'sensitive' });
}

// Fresh module state per test. The actual driver and application environment are never loaded.
function fixture() {
  const uuid = '12345678-1234-1234-1234-123456789abc';
  const env = {
    USERUAH_D3: '1', USERUAH_D3_UUID: uuid, PAYMENT_PERSISTENCE: 'mysql',
    DATABASE_URL: 'mysql://useruah_d3_app:' + 'a'.repeat(64) + '@127.0.0.1:33316/useruah_d3_disposable',
  };
  const state = {
    created: 0, closed: 0, released: 0, destroyed: 0, statements: [], migrations,
    identity: { uuid, db: 'useruah_d3_disposable', dbUser: 'useruah_d3_app@%', serverVersion: '8.4.9' },
    async execute(sql) {
      state.statements.push(sql);
      if (sql.includes('@@server_uuid')) return [[state.identity]];
      if (sql.includes('FROM schema_migrations')) return [state.migrations];
      if (sql.includes('information_schema.tables')) return [[{ count: 14 }]];
      return state.operation(sql);
    },
    async operation() { return [[]]; },
    async acquire() {
      return {
        execute: state.execute, query: state.execute,
        destroy() { state.destroyed++; },
        release() { state.released++; },
      };
    },
  };
  const driver = {
    createPool() {
      state.created++;
      return {
        getConnection: () => state.acquire(),
        async end() { state.closed++; },
      };
    },
  };
  const runtime = {};
  load(runtime, (name) => {
    if (name === 'mysql2/promise') return driver;
    if (name === '@/lib/runtime-environment') return { isProductionLikeEnvironment: () => false };
    if (name === 'fs') return { ...requireModule(name), mkdirSync: () => {} };
    assert.ok(['crypto', 'path'].includes(name), name);
    return requireModule(name);
  }, { env, cwd: process.cwd });
  return { ...runtime, state, env };
}

test('concurrent callers share one validated pool and D3 issues only SELECTs during startup', async () => {
  const { getMysqlPool, state } = fixture();
  const pools = await Promise.all(Array.from({ length: 15 }, getMysqlPool));
  assert.ok(pools.every((pool) => pool === pools[0]));
  assert.equal(state.created, 1);
  assert.equal(state.statements.length, 3);
  assert.ok(state.statements.every((sql) => sql.startsWith('SELECT')));
  assert.deepEqual(await pools[0].execute('SELECT 1'), [[]]);
});

test('D3 rejects wrong target, password format, missing marker or fallback before connecting', async () => {
  const { getMysqlPool, state, env } = fixture();
  const saved = { ...env };
  for (const change of [
    { PAYMENT_PERSISTENCE: 'sqlite' }, { USERUAH_D3_UUID: '' }, { USERUAH_D3: '' },
    { DATABASE_URL: saved.DATABASE_URL.replace('33316', '3306') },
    { DATABASE_URL: saved.DATABASE_URL.replace('a'.repeat(64), 'bad') },
    { DATABASE_URL: saved.DATABASE_URL + '?host=other' },
  ]) {
    Object.assign(env, saved, change);
    await assert.rejects(getMysqlPool(), /D3_/);
  }
  assert.equal(state.created, 0);
});

test('C1 cannot reach application bootstrap through the generic runtime', async () => {
  for (const url of ['mysql://localhost:33317/example', 'mysql://localhost/useruah_c1_disposable',
    'mysql://useruah_c1_writer@localhost/example']) {
    const { getMysqlPool, env, state } = fixture();
    Object.assign(env, { USERUAH_D3: '', DATABASE_URL: url });
    await assert.rejects(getMysqlPool(), /C1_LAUNCHER_REQUIRED/);
    assert.equal(state.created, 0);
  }
});

function c2Fixture() {
  const runtime = fixture();
  const { state, env } = runtime;
  Object.assign(env, {
    USERUAH_D3: '', USERUAH_D3_UUID: '', USERUAH_C2: '1', USERUAH_C2_UUID: state.identity.uuid,
    NODE_ENV: 'development', AUTH_SESSION_SECRET: 'b'.repeat(64), QA_NEXT_DIST_DIR: '.next-c2',
    DATABASE_URL: 'mysql://useruah_c2_app:' + 'a'.repeat(64) + '@127.0.0.1:33317/useruah_journey_disposable',
  });
  Object.assign(state.identity, { db: 'useruah_journey_disposable', dbUser: 'useruah_c2_app@%' });
  return runtime;
}

test('C2 rejects missing or mixed profiles, unsafe environments and other destinations before connecting', async () => {
  const { env, state, getMysqlPool, isC2Database } = c2Fixture();
  assert.equal(isC2Database(), true);
  const valid = { ...env };
  for (const change of [
    { USERUAH_C2: '', USERUAH_C2_UUID: '' }, { USERUAH_C2_UUID: '' },
    { USERUAH_D3: '1' }, { USERUAH_C1: '1' }, { NODE_ENV: 'production' },
    { PAYMENT_PERSISTENCE: 'sqlite' }, { AUTH_SESSION_SECRET: '' }, { QA_NEXT_DIST_DIR: '.next' },
    ...['33317', '127.0.0.1', 'app', 'journey'].map(part => ({ DATABASE_URL: valid.DATABASE_URL.replace(part, 'other') })),
  ]) {
    Object.assign(env, valid, change);
    await assert.rejects(getMysqlPool(), /C2_CONFIGURATION_INVALID/);
  }
  assert.equal(state.created, 0);
});

test('C2 startup is read-only, pins migrations and checks each connection before issuing SQL', async () => {
  const { getMysqlPool, state } = c2Fixture();
  const pool = await getMysqlPool();
  assert.equal(state.statements.length, 2);
  assert.ok(state.statements.every(sql => sql.startsWith('SELECT')));
  state.identity.db = 'useruah_c1_disposable';
  await assert.rejects(pool.execute('SELECT simulated'), /C2_IDENTITY_INVALID/);
  assert.ok(!state.statements.includes('SELECT simulated'));
  const invalid = c2Fixture();
  invalid.state.migrations = [];
  await assert.rejects(invalid.getMysqlPool(), /C2_MIGRATIONS_INVALID/);
});

test('wrong identity or migrations are permanent, and partial pools close', async () => {
  for (const field of ['uuid', 'dbUser', 'db', 'serverVersion', 'checksum', 'missing']) {
    const { getMysqlPool, state } = fixture();
    if (field === 'checksum') state.migrations = [{ version: '001', checksum: 'bad' }, ...migrations.slice(1)];
    else if (field === 'missing') state.migrations = migrations.slice(1);
    else state.identity[field] = 'wrong';
    await assert.rejects(getMysqlPool(), /D3_(IDENTITY|MIGRATIONS)_INVALID/);
    await assert.rejects(getMysqlPool(), /D3_/);
    assert.equal(state.created, 1);
    assert.equal(state.closed, 1);
  }
});

test('access denial sanitizes driver diagnostics and does not retry', async () => {
  const { getMysqlPool, state } = fixture();
  state.acquire = async () => { throw driverError('ER_ACCESS_DENIED_ERROR'); };
  await assert.rejects(getMysqlPool(), (error) => {
    assert.equal(error.code, 'ER_ACCESS_DENIED_ERROR');
    assert.doesNotMatch(error.stack + JSON.stringify(error), /sensitive/);
    assert.equal(error.cause, undefined);
    return true;
  });
  assert.equal(state.created, 1);
  assert.equal(state.closed, 1);
});

test('three attempts at 0/1/3s, then 30s cooldown and recovery without reload', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { getMysqlPool, state } = fixture();
  const acquire = state.acquire;
  state.acquire = async () => { throw driverError('ECONNREFUSED'); };
  const failed = assert.rejects(getMysqlPool(), { code: 'ECONNREFUSED' });
  await setImmediate();
  for (const [ms, created] of [[999, 1], [1, 2], [1999, 2], [1, 3]]) {
    t.mock.timers.tick(ms);
    await setImmediate();
    assert.equal(state.created, created);
  }
  await failed;
  assert.equal(state.closed, 3);
  state.acquire = acquire;
  t.mock.timers.tick(29999);
  await assert.rejects(getMysqlPool(), { code: 'ECONNREFUSED' });
  t.mock.timers.tick(1);
  assert.ok(await getMysqlPool());
  assert.equal(state.created, 4);
});

test('mid-operation loss discards the broken pool without replaying writes', async () => {
  const { getMysqlPool, state } = fixture();
  const pool = await getMysqlPool();
  state.operation = async () => { throw driverError('ECONNRESET'); };
  await assert.rejects(pool.query('INSERT simulated'), { code: 'ECONNRESET' });
  assert.notEqual(await getMysqlPool(), pool);
  assert.equal(state.closed, 1);
  assert.equal(state.statements.filter((sql) => sql.startsWith('INSERT')).length, 1);
});

test('timed out acquisition releases late connection without issuing a write', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { getMysqlPool, state } = fixture();
  const pool = await getMysqlPool();
  const connection = await state.acquire();
  let resume;
  state.acquire = () => new Promise((resolve) => { resume = resolve; });
  const failed = assert.rejects(pool.execute('INSERT simulated'), { code: 'ETIMEDOUT' });
  t.mock.timers.tick(5000);
  await failed;
  resume(connection);
  await setImmediate();
  assert.equal(state.released, 2);
  assert.ok(state.statements.every((sql) => sql.startsWith('SELECT')));
});

test('transaction statement timeout destroys connection and allows a fresh pool', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { getMysqlPool, state } = fixture();
  const pool = await getMysqlPool();
  const connection = await pool.getConnection();
  state.operation = () => new Promise(() => {});
  const failed = assert.rejects(connection.execute('UPDATE simulated'), { code: 'ETIMEDOUT' });
  t.mock.timers.tick(5000);
  await failed;
  assert.equal(state.destroyed, 1);
  assert.notEqual(await getMysqlPool(), pool);
});

test('non-D3 retains explicit sqlite and legacy schema bootstrap', async () => {
  const { getMysqlPool, env, state } = fixture();
  Object.assign(env, { USERUAH_D3: '', DATABASE_URL: 'mysql://localhost/example', PAYMENT_PERSISTENCE: 'sqlite' });
  assert.equal(await getMysqlPool(), null);
  env.PAYMENT_PERSISTENCE = 'mysql';
  const pool = await getMysqlPool();
  assert.ok(state.statements.some((sql) => sql.includes('CREATE TABLE')));
  state.statements.length = 0;
  state.operation = async () => { throw driverError('ECONNRESET'); };
  await assert.rejects(pool.execute('SELECT simulated'), { code: 'ECONNRESET' });
  assert.notEqual(await getMysqlPool(), pool);
  assert.ok(state.statements.every((sql) => sql.startsWith('SELECT')));
});

test('legacy bootstrap stops on ambiguous DDL and never replays it', async () => {
  const { getMysqlPool, env, state } = fixture();
  Object.assign(env, { USERUAH_D3: '', DATABASE_URL: 'mysql://localhost/example' });
  state.operation = async () => { throw driverError('ECONNRESET'); };
  await assert.rejects(getMysqlPool(), { code: 'ECONNRESET' });
  await assert.rejects(getMysqlPool(), { code: 'ECONNRESET' });
  assert.equal(state.created, 1);
  assert.equal(state.statements.length, 1);
});

test('a new connection must match the pinned D3 server even after initialization', async () => {
  const { getMysqlPool, state } = fixture();
  const pool = await getMysqlPool();
  state.identity.uuid = 'changed';
  await assert.rejects(pool.execute('SELECT simulated'), { code: 'D3_IDENTITY_INVALID' });
  assert.equal(state.closed, 1);
  assert.ok(!state.statements.includes('SELECT simulated'));
});

test('port 33316 on a different host remains usable outside D3', async () => {
  const { getMysqlPool, env } = fixture();
  Object.assign(env, { USERUAH_D3: '', DATABASE_URL: 'mysql://elsewhere.invalid:33316/example' });
  assert.ok(await getMysqlPool());
});

async function openTransaction(pool, state) {
  const acquire = state.acquire;
  const calls = [];
  state.acquire = async () => ({
    ...await acquire(),
    async beginTransaction() { calls.push('begin'); },
    async commit() { calls.push('commit'); },
    async rollback() { calls.push('rollback'); },
    destroy() { calls.push('destroy'); },
    release() { calls.push('release'); },
  });
  const a = await pool.getConnection();
  state.acquire = acquire;
  await a.beginTransaction();
  await a.execute('UPDATE A');
  return async (finish) => {
    assert.equal(state.closed, 0, 'pool ended during transaction A');
    assert.deepEqual(calls, ['begin']);
    await a[finish]();
    assert.equal(state.closed, 0);
    a.release();
    assert.deepEqual(calls, ['begin', finish, 'release']);
  };
}

for (const [finish, timeout] of [['commit', 30000], ['rollback', 5000]]) {
  test(`acquisition timeout B preserves transaction A through ${finish} and releases B once`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { getMysqlPool, state, env } = fixture();
    if (finish === 'commit') Object.assign(env, { USERUAH_D3: '', DATABASE_URL: 'mysql://localhost/example' });
    const pool = await getMysqlPool();
    const finishA = await openTransaction(pool, state);
    const acquire = state.acquire;
    let resume;
    let releases = 0;
    state.acquire = () => new Promise((resolve) => { resume = resolve; });
    const failed = assert.rejects(pool.execute('INSERT B'), { code: 'ETIMEDOUT' });
    t.mock.timers.tick(timeout);
    await failed;
    await finishA(finish);
    state.acquire = acquire;
    resume({ ...await acquire(), release() { releases++; } });
    await setImmediate();
    assert.equal(await getMysqlPool(), pool);
    assert.deepEqual(await pool.query('SELECT after B'), [[]]);
    assert.equal(releases, 1);
    assert.equal(state.closed, 0);
    assert.ok(!state.statements.includes('INSERT B'));
  });
}

for (const code of ['ETIMEDOUT', 'ECONNRESET']) {
  test(`operation B with ${code} cannot interrupt transaction A or reuse B`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { getMysqlPool, state } = fixture();
    const pool = await getMysqlPool();
    const finishA = await openTransaction(pool, state);
    const b = await pool.getConnection();
    const operation = state.operation;
    state.operation = async () => {
      if (code === 'ETIMEDOUT') return new Promise(() => {});
      throw driverError(code);
    };
    const failed = assert.rejects(b.execute('INSERT B'), { code });
    if (code === 'ETIMEDOUT') t.mock.timers.tick(5000);
    await failed;
    state.operation = operation;
    await finishA('commit');
    await assert.rejects(b.execute('UPDATE invalid B'));
    b.release();
    assert.equal(state.destroyed, 1);
    assert.equal(state.closed, 1);
    assert.equal(state.statements.filter((sql) => sql === 'INSERT B').length, 1);
    assert.ok(!state.statements.includes('UPDATE invalid B'));
    assert.deepEqual(await (await getMysqlPool()).query('SELECT recovered'), [[]]);
  });
}
