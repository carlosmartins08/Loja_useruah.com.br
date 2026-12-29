import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/p04-store.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const store = {};
compileFunction(outputText, ['exports'])(store);
const { place, lookup } = store;

const key = '24db4756-b36d-40af-a8e2-604db154850c';
const otherKey = '78da9843-1b10-427c-b5e0-f40459a9dbbd';
const hash = 'a'.repeat(64);
const build = async () => ({
  totalCents: 12003, lines: [{ variantId: 'black', sku: 'fixture', quantity: 1 }],
});
const verify = async () => {};
const expired = async () => { throw Error('offer_expired'); };

// One connection at a time. Only commit makes the staged order and link visible.
function fixture(fault = '') {
  const events = [];
  const records = [];
  let leased = false;
  const pool = {
    async execute(sql, [owner, value]) {
      assert.equal(leased, false, 'recovery must not retain the old connection');
      assert.match(sql, /FROM useruah_04a_disposable\.orders o JOIN useruah_04a_disposable\.order_creation_idempotency i/);
      assert.match(sql, /i\.order_id=o\.order_id AND i\.customer_id=o\.customer_id/);
      assert.match(sql, /WHERE o\.customer_id=\? AND (i\.idempotency_key|o\.order_id)=\?/);
      events.push('lookup');
      const field = sql.includes('i.idempotency_key=?') ? 'idempotency_key' : 'order_id';
      return [records.filter(row => row.customer_id === owner && row[field] === value)];
    },
    async getConnection() {
      assert.equal(leased, false);
      leased = true;
      let staged;
      return {
        async beginTransaction() { events.push('begin'); },
        async execute(sql, args) {
          if (sql.startsWith('INSERT INTO useruah_04a_disposable.orders ')) {
            events.push('order');
            const [order_id, customer_id, items_json, total_amount] = args;
            if (records.some(row => row.order_id === order_id)) {
              throw Object.assign(Error('duplicate'), { code: 'ER_DUP_ENTRY' });
            }
            staged = { order_id, customer_id, items_json, total_amount };
            return;
          }
          assert.match(sql, /^INSERT INTO useruah_04a_disposable\.order_creation_idempotency /);
          events.push('link');
          if (fault === 'link') throw Error('link_failed');
          const [owner, idempotency_key, id, payload_hash] = args;
          assert.equal(id, staged.order_id);
          assert.equal(owner, staged.customer_id);
          Object.assign(staged, { idempotency_key, payload_hash });
        },
        async rollback() { events.push('rollback'); staged = undefined; },
        async commit() {
          events.push('commit');
          if (fault === 'before') throw Error('connection_lost');
          records.push(staged);
          staged = undefined;
          if (fault === 'after') throw Error('connection_lost');
        },
        release() {
          assert.equal(staged, undefined, 'uncommitted changes must be rolled back');
          events.push('release');
          leased = false;
        },
        destroy() { events.push('destroy'); leased = false; },
      };
    },
  };
  return { pool, events, records };
}

test('04A creates once, replays an expired offer without rebuilding and scopes both lookups', async () => {
  const { pool, events, records } = fixture();
  const { status, order } = await place(pool, 'A', key, hash, build, verify);
  assert.equal(status, 201);
  assert.equal(records[0].total_amount, '120.03');
  assert.deepEqual(events, ['lookup', 'begin', 'order', 'link', 'commit', 'release']);
  assert.deepEqual(await place(pool, 'A', key, hash, expired, verify), { status: 200, order });
  await assert.rejects(place(pool, 'A', key, 'b'.repeat(64), expired, verify),
    { status: 409, message: 'attempt_conflict' });
  await assert.rejects(place(pool, 'B', key, hash, build, verify), { status: 403 });
  for (const [by, value] of [['key', key], ['id', order.orderId]]) {
    assert.deepEqual(await lookup(pool, 'A', by, value), { order, hash });
    assert.equal(await lookup(pool, 'B', by, value), null);
  }
  await assert.rejects(place(pool, 'A', otherKey, hash, build, verify),
    { status: 409, message: 'demonstration_complete' });
  assert.deepEqual(events.slice(-4), ['order', 'rollback', 'release', 'lookup']);
  assert.equal(records.length, 1);
});

for (const fault of ['link', 'verify']) {
  test('04A rolls back both writes on failure of ' + fault, async () => {
    const { pool, records, events } = fixture(fault);
    const check = async () => { throw Error('verify_failed'); };
    await assert.rejects(place(pool, 'A', key, hash, build, check), { message: fault + '_failed' });
    assert.deepEqual(events, ['lookup', 'begin', 'order', 'link', 'rollback', 'release']);
    assert.equal(records.length, 0);
  });
}

for (const fault of ['before', 'after']) {
  test('04A loses the connection ' + fault + ' commit and resolves on a fresh lease', async () => {
    const { pool, records, events } = fixture(fault);
    const pending = place(pool, 'A', key, hash, build, verify);
    if (fault === 'before') {
      await assert.rejects(pending, { message: 'commit_unknown' });
      assert.equal(records.length, 0);
    } else {
      const result = await pending;
      assert.equal(result.status, 200);
      assert.equal(records.length, 1);
      assert.deepEqual(result.order, JSON.parse(records[0].items_json));
    }
    assert.deepEqual(events, ['lookup', 'begin', 'order', 'link', 'commit', 'destroy', 'lookup']);
  });
}
