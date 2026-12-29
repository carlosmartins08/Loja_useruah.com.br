import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compileFunction } from 'node:vm';
import mysql from 'mysql2/promise';
import ts from 'typescript';
import { makeDraft, assertDraft } from '../../tests/fixtures/catalog-c1.mjs';
import { verifyC1Schema } from '../db/d3-schema.mjs';

// Only load the application paths under test. No driver bootstrap or file fallback.
function load(name, modules = {}) {
  const source = readFileSync(new URL('../../lib/' + name + '.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  compileFunction(code, ['exports', 'require'])(exports, key => {
    if (!Object.hasOwn(modules, key)) throw new Error('c1_unexpected_module');
    return modules[key];
  });
  return exports;
}
export const store = load('catalog-item-store', {
  crypto: {}, '@/lib/mysql-runtime': {}, '@/lib/dev-store': {}, '@/lib/product-artwork': load('product-artwork'),
});
const { createCatalogItemsGetHandler } = load('catalog-items-get-handler', {
  '@/lib/catalog-presentation': load('catalog-presentation'),
});
const draft = makeDraft();
const uuidPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function destination(env, role) {
  const user = 'useruah_c1_' + role;
  const url = env['C1_' + role.toUpperCase() + '_URL'];
  if (!['reader','writer'].includes(role) || env.USERUAH_C1 !== '1' || env.USERUAH_D3 ||
      env.DATABASE_URL || !uuidPattern.test(env.USERUAH_C1_UUID) ||
      !/^mysql:\/\/useruah_c1_(reader|writer):[a-f0-9]{64}@127\.0\.0\.1:33317\/useruah_c1_disposable$/.test(url) ||
      new URL(url).username !== user) throw new Error('c1_invalid_destination');
  return { host: '127.0.0.1', port: 33317, database: 'useruah_c1_disposable', user,
    password: new URL(url).password, timezone: 'Z', dateStrings: true, jsonStrings: true, connectTimeout: 4000 };
}

export async function checkIdentity(db, role, uuid) {
  const [[row]] = await db.query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
  const user = 'useruah_c1_' + role;
  if (row.db !== 'useruah_c1_disposable' || row.usr !== user + '@%' ||
      row.uuid !== uuid || row.v !== '8.4.9') throw new Error('c1_server_mismatch');
  const [grants] = await db.query('SHOW GRANTS');
  const target = ' TO `' + user + '`@`%`';
  const scope = role === 'reader' ? 'SELECT ON `useruah\\_c1\\_disposable`.*' :
    'SELECT, INSERT ON `useruah_c1_disposable`.`catalog_items`';
  assert.deepEqual(grants.map(r => Object.values(r)[0]).sort(),
    ['GRANT USAGE ON *.*' + target, 'GRANT ' + scope + target].sort());
}

async function withConnection(role, fn) {
  const config = destination(process.env, role);
  const uuid = readFileSync('.c1/uuid', 'utf8');
  if (uuid !== process.env.USERUAH_C1_UUID) throw new Error('c1_uuid_mismatch');
  const db = await mysql.createConnection(config);
  try {
    await checkIdentity(db, role, uuid);
    return await fn(db);
  } finally {
    await db.end();
  }
}

export async function readDraft(db) {
  const record = await store.readCatalogItemMysqlStrict(db, draft.catalogItemId);
  if (!record) return null;
  assertDraft(record.raw);
  assert.deepEqual(record.item, record.raw);
  assert.equal(record.item.createdAt, record.item.updatedAt);
  return record.item;
}

async function verify() {
  return withConnection('reader', async db => {
    const { counts } = await verifyC1Schema(db);
    const item = await readDraft(db);
    assert.equal(counts.catalog_items, item ? 1 : 0);
    const list = filters => store.listCatalogItemsMysql(db, filters);
    assert.deepEqual(await list({ publicationStatus: 'draft' }), item ? [item] : []);
    const get = createCatalogItemsGetHandler({
      getActor: () => null, canManageCatalog: () => false, listCatalogItems: list,
      json: Response.json, publicNoStoreHeaders: {}, privateNoStoreHeaders: {},
    });
    for (const query of ['', '?q=fixture-shirt']) {
      const res = await get(new Request('http://localhost/api/catalog-items' + query));
      assert.equal(res.status, 200);
      assert.deepEqual((await res.json()).items, []);
    }
    return item;
  });
}

// Deliberately no UPDATE path. The primary key arbitrates concurrent inserts.
export async function insert(db, mode, confirm = verify) {
  const now = new Date().toISOString();
  await db.beginTransaction();
  try {
    const result = await store.insertCatalogItemMysql(db, { ...draft, createdAt: now, updatedAt: now });
    assert.equal(result.affectedRows, 1);
    assert.equal(Date.parse((await readDraft(db)).createdAt), Date.parse(now));
  } catch (error) {
    await db.rollback();
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    assert.ok(await confirm());
    return 'equivalent';
  }
  if (mode === 'rollback') {
    await db.rollback();
    return 'rolled_back';
  }
  try {
    await db.commit();
  } catch {
    // COMMIT may have reached the server. Never repeat it or replay the INSERT.
    db.destroy();
    if (!await confirm()) throw new Error('c1_unknown_commit');
    return 'reconciled';
  }
  return 'created';
}

async function main(mode) {
  assert.ok(['seed','stress','verify'].includes(mode));
  assertDraft(draft);
  assert.deepEqual(store.validateCatalogItemBusinessRules(draft), []);
  const before = await verify();
  const outcomes = [];
  const write = action => withConnection('writer', db => insert(db, action));
  if (mode === 'stress') {
    if (!before) {
      assert.equal(await write('rollback'), 'rolled_back');
      assert.equal(await verify(), null);
      outcomes.push('rolled_back');
    }
    const race = await Promise.all([write('seed'), write('seed')]);
    assert.deepEqual(race.sort(), before ? ['equivalent','equivalent'] : ['created','equivalent']);
    outcomes.push(...race);
  } else if (mode === 'seed') {
    outcomes.push(before ? 'equivalent' : await write('seed'));
  }
  const after = await verify();
  assert.ok(after);
  if (before) assert.deepEqual(after, before);
  console.log(JSON.stringify({ mode, outcomes, draft: after.catalogItemId,
    variants: after.variants.map(v => [v.variantId, v.sku, v.inStock]),
    fingerprint: createHash('sha256').update(JSON.stringify(after)).digest('hex') }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('c1_check_failed', error.code ?? 'validation', error.stack?.match(/qa-c1.mjs:\d+/)?.[0]);
    process.exitCode = 1;
  });
}
