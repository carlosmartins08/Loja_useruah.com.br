import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checkIdentity, destination, insert, readDraft, store } from '../scripts/qa/qa-c1.mjs';
import { makeDraft } from './fixtures/catalog-c1.mjs';

const uuid = '12345678-1234-1234-1234-123456789abc';
const url = 'mysql://useruah_c1_writer:' + 'a'.repeat(64) + '@127.0.0.1:33317/useruah_c1_disposable';
const env = { USERUAH_C1: '1', USERUAH_C1_UUID: uuid, C1_WRITER_URL: url };

test('C1 rejects mixed profiles and any endpoint outside the isolated writer', () => {
  assert.equal(destination(env, 'writer').port, 33317);
  assert.equal(destination(env, 'writer').jsonStrings, true);
  assert.equal(destination({ ...env, C1_READER_URL: url.replace('writer','reader') }, 'reader').jsonStrings, true);
  for (const change of [{ USERUAH_C1: '' }, { USERUAH_D3: '1' }, { USERUAH_C1_UUID: '' },
    { DATABASE_URL: url }, ...['33317', '127.0.0.1', 'writer', 'disposable'].map(s =>
      ({ C1_WRITER_URL: url.replace(s, 'invalid') }))]) {
    assert.throws(() => destination({ ...env, ...change }, 'writer'), /c1_invalid_destination/);
  }
});

test('migration refuses reserved target without launcher and rejects D3 mixed with C1', () => {
  for (const flags of [{}, { USERUAH_D3: '1', USERUAH_C1: '1' }]) {
    const r = spawnSync(process.execPath, ['scripts/db/mysql-migrate.mjs'], {
      env: { DATABASE_URL: url, ...flags }, encoding: 'utf8',
    });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /c1_launcher_required|c1_migration_failed/);
    assert.ok(!r.stderr.includes(url));
  }
});

test('C1 identity and exact grants checked before DML', async () => {
  const row = { db: 'useruah_c1_disposable', usr: 'useruah_c1_writer@%', uuid, v: '8.4.9' };
  let grants = [];
  const db = { query: async sql => sql === 'SHOW GRANTS' ? [grants] : [[row]] };
  await assert.rejects(checkIdentity(db, 'writer', 'wrong'), /server_mismatch/);
  const target = ' TO `useruah_c1_writer`@`%`';
  grants = [{ g: 'GRANT USAGE ON *.*' + target },
    { g: 'GRANT SELECT, INSERT ON `useruah_c1_disposable`.`catalog_items`' + target }];
  await checkIdentity(db, 'writer', uuid);
  grants.push({ g: 'GRANT UPDATE ON *.*' + target });
  await assert.rejects(checkIdentity(db, 'writer', uuid));
});

function simulation() {
  const log = [];
  let row;
  return {
    log, get row() { return row; },
    async beginTransaction() { log.push('begin'); },
    async execute(sql, values) {
      if (sql.startsWith('SELECT')) return [row ? [row] : []];
      assert.match(sql, /^INSERT INTO catalog_items/);
      log.push('insert');
      if (row) throw Object.assign(new Error(), { code: 'ER_DUP_ENTRY' });
      const cols = sql.split('(')[1].split(')')[0].split(',').map(k => k.trim());
      row = Object.fromEntries(cols.map((k,i) => [k, values[i]]));
      return [{ affectedRows: 1 }];
    },
    async rollback() { log.push('rollback'); },
    async commit() { log.push('commit'); throw new Error('lost acknowledgment'); },
    destroy() { log.push('discard'); },
  };
}

test('lost commit is reconciled once or fails closed without replay', async () => {
  for (const found of [true, false]) {
    const db = simulation();
    const result = insert(db, 'seed', async () => found ? readDraft(db) : null);
    if (found) assert.equal(await result, 'reconciled');
    else await assert.rejects(result, /unknown_commit/);
    assert.deepEqual(db.log, ['begin','insert','commit','discard']);
  }
});

test('conflict, missing dates and corrupt JSON never silently overwrite an existing item', async () => {
  const db = simulation();
  await insert(db, 'seed', () => readDraft(db));
  const original = structuredClone(db.row);
  for (const change of [{ name: 'different' }, { variants_json: '{' },
    { variants_json: JSON.stringify(original.variants_json) }, { created_at: 'bad' },
    { published_at: original.created_at }, { pricing_policy_json: 'null' }]) {
    Object.assign(db.row, original, change);
    const before = structuredClone(db.row);
    await assert.rejects(insert(db, 'seed', () => readDraft(db)));
    assert.deepEqual(db.row, before);
    assert.equal(db.log.at(-1), 'rollback');
  }
});

test('legacy variants remain readable without fabricated SKU', async () => {
  const db = simulation();
  const item = makeDraft();
  item.variants = item.variants.map(({ variantId,label,image,price,inStock }) => ({ variantId,label,image,price,inStock }));
  const now = '2026-12-29T12:00:00.123Z';
  await store.insertCatalogItemMysql(db, { ...item, createdAt: now, updatedAt: now });
  assert.deepEqual((await store.listCatalogItemsMysql(db))[0].variants, item.variants);
  await assert.rejects(readDraft(db));
});
