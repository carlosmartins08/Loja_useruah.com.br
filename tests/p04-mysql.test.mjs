import assert from 'node:assert/strict';
import crypto, { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import mysql from 'mysql2/promise';
import ts from 'typescript';

function ciConfig() {
  const env = process.env;
  if (env.CI !== 'true' || env.GITHUB_ACTIONS !== 'true' || env.GITHUB_JOB !== 'quality-and-smoke' ||
      env.QA_DISPOSABLE_MYSQL !== 'true' || !/^\d+$/.test(env.GITHUB_RUN_ID) || !/^\d+$/.test(env.GITHUB_RUN_ATTEMPT)) {
    throw Error('p04_ci_required');
  }
  const password = 'ci_user_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT;
  if (env.DATABASE_URL !== 'mysql://useruah_ci:' + password + '@127.0.0.1:3306/useruah_ci') {
    throw Error('p04_ci_destination_invalid');
  }
  return { host: '127.0.0.1', port: 3306, user: 'useruah_ci', database: 'useruah_ci',
    password, timezone: 'Z', dateStrings: true, jsonStrings: true, connectTimeout: 4000 };
}

// The service account owns only useruah_ci. Keep the production module's fixed names out of CI SQL.
function loadStore() {
  const source = readFileSync(new URL('../lib/p04-store.ts', import.meta.url), 'utf8')
    .replaceAll('useruah_04a_disposable.', 'useruah_ci.p04_');
  assert.ok(source.includes('useruah_ci.p04_orders') && source.includes('useruah_ci.p04_order_creation_idempotency'));
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  compileFunction(outputText, ['exports', 'require'])(exports, id => {
    assert.equal(id, 'node:crypto');
    return crypto;
  });
  return exports;
}

async function fixture(t) {
  const config = ciConfig();
  const observer = await mysql.createConnection(config);
  const pool = mysql.createPool({ ...config, connectionLimit: 4 });
  const cleanup = [];
  t.after(async () => {
    try {
      await pool.end();
      for (const sql of cleanup) await observer.query(sql);
    } finally { await observer.end(); }
  });
  const [[identity]] = await observer.query('SELECT DATABASE() db, CURRENT_USER() usr, VERSION() version');
  assert.equal(identity.db, 'useruah_ci');
  assert.equal(identity.usr, 'useruah_ci@%');
  assert.match(identity.version, /^8\.4\./);
  // LIKE copies 001/003 indexes, but MySQL requires the FK to be recreated explicitly.
  await observer.query('CREATE TABLE p04_orders LIKE orders');
  cleanup.unshift('DROP TABLE p04_orders');
  await observer.query('CREATE TABLE p04_order_creation_idempotency LIKE order_creation_idempotency');
  cleanup.unshift('DROP TABLE p04_order_creation_idempotency');
  await observer.query(`ALTER TABLE p04_order_creation_idempotency
    ADD FOREIGN KEY (order_id) REFERENCES p04_orders(order_id) ON DELETE CASCADE`);
  async function counts(expected) {
    const [[row]] = await observer.query(`SELECT
      (SELECT COUNT(*) FROM p04_orders) ordersCount,
      (SELECT COUNT(*) FROM p04_order_creation_idempotency) attemptsCount,
      (SELECT COUNT(*) FROM orders) originalOrders,
      (SELECT COUNT(*) FROM order_creation_idempotency) originalAttempts,
      (SELECT COUNT(*) FROM terms_acceptances) terms,
      (SELECT COUNT(*) FROM payments) paymentsCount,
      (SELECT COUNT(*) FROM payment_approved_outbox) outbox,
      (SELECT COUNT(*) FROM production_jobs) production,
      (SELECT COUNT(*) FROM shipments) shipmentsCount,
      (SELECT COUNT(*) FROM integration_logs) integrations`);
    assert.deepEqual(row, { ordersCount:expected, attemptsCount:expected, originalOrders:0,
      originalAttempts:0, terms:0, paymentsCount:0, outbox:0, production:0, shipmentsCount:0, integrations:0 });
  }
  await counts(0);
  return { pool, observer, counts, ...loadStore() };
}

const snapshot = { lines:[{ variantId:'v1', sku:'sku-red', quantity:2 }], totalCents:2100 };
const hash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
const verify = async () => {};
const neverBuild = async () => assert.fail('unexpected rebuild');

// Both transactions must have missed the initial lookup before either may insert.
async function race(place, pool, keys) {
  const gate = Promise.withResolvers();
  let timer;
  const connections = new Set();
  async function build(connection) {
    timer ??= setTimeout(() => gate.reject(Error('p04_concurrency_timeout')), 5000);
    connections.add(connection.threadId);
    if (connections.size === 2) gate.resolve();
    await gate.promise;
    return snapshot;
  }
  try {
    const results = await Promise.allSettled(keys.map(key => place(pool, 'A', key, hash, build, verify)));
    assert.equal(connections.size, 2);
    return results;
  } finally { clearTimeout(timer); }
}

test('04A rolls back rejected verification, then replays a concurrent duplicate without rebuilding', async t => {
  const { place, pool, counts, observer } = await fixture(t);
  const key = randomUUID();
  await assert.rejects(place(pool, 'A', key, hash, async () => snapshot, async () => {
    throw Error('session_expired');
  }), /session_expired/);
  await counts(0);
  const results = await race(place, pool, [key, key]);
  assert.deepEqual(results.map(result => result.value?.status).sort(), [200, 201]);
  const order = results[0].value.order;
  assert.deepEqual(results[1].value.order, order);
  assert.deepEqual(order.lines, snapshot.lines);
  assert.equal(order.totalCents, 2100);
  await counts(1);
  const [[row]] = await observer.query(`SELECT o.order_id, o.total_amount, o.status, i.payload_hash, i.idempotency_key
    FROM p04_orders o JOIN p04_order_creation_idempotency i USING (order_id, customer_id) WHERE o.customer_id='A'`);
  assert.deepEqual(row, { order_id:order.orderId, total_amount:'21.00', status:'experimental',
    payload_hash:hash, idempotency_key:key });
  assert.deepEqual(await place(pool, 'A', key, hash, neverBuild, verify), { status:200, order });
  await assert.rejects(place(pool, 'A', key, '0'.repeat(64), neverBuild, verify), { status:409 });
  await counts(1);
});

test('04A concurrent distinct keys compete for exactly one demonstration slot', async t => {
  const { place, pool, counts, observer } = await fixture(t);
  const keys = [randomUUID(), randomUUID()];
  const results = await race(place, pool, keys);
  const winner = results.findIndex(result => result.value?.status === 201);
  assert.notEqual(winner, -1);
  assert.equal(results[1-winner].reason?.status, 409);
  await counts(1);
  const [[row]] = await observer.query('SELECT idempotency_key FROM p04_order_creation_idempotency');
  assert.equal(row.idempotency_key, keys[winner]);
});
