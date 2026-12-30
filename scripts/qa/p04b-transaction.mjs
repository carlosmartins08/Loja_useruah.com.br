// Only for the audited 04B pilot. The caller provides a fresh app connection factory.
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as paths from 'node:path';
import * as util from 'node:util';
import * as fixture from '../../lib/c2-catalog-fixture.mjs';
import { load, storeModule } from '../db/p04b.mjs';

function modules(directory) {
  const store = storeModule();
  const variants = load('product-variant-resolution');
  const catalog = load('c2-catalog', {
    'node:util':util, '@/lib/c2-catalog-fixture.mjs':fixture, '@/lib/product-variant-resolution':variants,
  });
  const quote = load('k-quote', {
    'node:crypto':crypto, 'node:fs':fs, 'node:path':paths,
    './pilot-store':{pilotStore:()=>directory}, './c2-catalog-fixture.mjs':fixture, './c2-catalog':catalog,
    './product-offer-validation':load('product-offer-validation', {'./product-variant-resolution':variants}),
  });
  const contract = load('p04-contract', {
    'node:crypto':crypto, 'node:util':util, './c2-catalog':catalog, './k-quote':quote,
    './product-variant-resolution':variants, './p04-store':store,
  });
  const {readCatalogItemMysqlStrict} = load('catalog-item-store', {
    crypto, '@/lib/dev-store':{}, '@/lib/mysql-runtime':{}, '@/lib/product-artwork':load('product-artwork'),
  });
  return {store, quote, contract, readCatalogItemMysqlStrict, terms:load('p04-terms', {'node:crypto':crypto})};
}

async function prove(connection, valid, {state,path}, commit) {
  const directory = paths.join(path,'store');
  const {store, quote, contract, readCatalogItemMysqlStrict, terms} = modules(directory);
  assert.ok(contract.validInput(valid));
  const owner = 'A', key = crypto.randomUUID(), hash = contract.requestHash(owner,valid);
  const injected = Error('04B_AFTER_INSERT');
  let transaction, staged, rolledBack = false, ackLost = false;
  const pool = {
    async execute(...args) {
      const reader = await connection();
      try { return await reader.execute(...args); }
      finally { await reader.end(); }
    },
    async getConnection() {
      transaction = await connection();
      return {
        execute:transaction.execute.bind(transaction),
        beginTransaction:()=>transaction.beginTransaction(),
        async rollback() {
          await transaction.rollback();
          rolledBack = true;
        },
        async commit() {
          assert.ok(commit && staged);
          await transaction.commit();
          ackLost = true;
          throw Error('04B_LOST_ACK');
        },
        destroy:()=>transaction.destroy(),
        release:()=>{}, // Keep the lease open to verify rollback before disconnecting.
      };
    },
  };

  async function build(db) {
    await db.execute('SELECT catalog_item_id FROM catalog_items WHERE catalog_item_id=? FOR SHARE',[fixture.catalogItemId]);
    const acceptance = await terms.readAcceptance(db,owner);
    assert.ok(acceptance && acceptance.acceptanceId === valid.acceptanceId);
    const product = await readCatalogItemMysqlStrict(db,fixture.catalogItemId);
    const snapshot = contract.freezeSelection(product?.raw,valid,quote.currentKRevision(),state.session,Date.now());
    const {type,version,contentId} = terms.term;
    return {...snapshot,acceptance:{...acceptance,type,version,contentId}};
  }
  async function verify() {
    if (ackLost) return; // place rechecks after recovering on another connection.
    staged = await store.lookup(transaction,owner,'key',key);
    assert.ok(staged && staged.hash === hash && Date.now() < Date.parse(staged.order.expiresAt));
    if (!commit) throw injected;
  }

  const lock = paths.join(directory,'p04-offer.lock');
  fs.writeFileSync(lock,'',{flag:'wx',mode:0o600});
  try {
    const result = store.place(pool,owner,key,hash,build,verify);
    if (!commit) {
      await assert.rejects(result,error=>error === injected);
      assert.ok(rolledBack && staged);
      assert.equal(await store.lookup(transaction,owner),null);
      assert.equal(await store.lookup(pool,owner,'key',key),null);
      const [rows] = await pool.execute(
        'SELECT 1 FROM useruah_04a_disposable.order_creation_idempotency WHERE customer_id=? AND idempotency_key=?',
        [owner,key]);
      assert.equal(rows.length,0);
      return;
    }
    const recovered = await result;
    assert.ok(ackLost && !rolledBack && recovered.status === 200);
    assert.deepEqual(recovered.order,staged.order);
    assert.deepEqual(await store.lookup(pool,owner,'key',key),staged);
    return {key,orderId:recovered.order.orderId};
  } finally {
    try { if (transaction && !ackLost) await transaction.end(); }
    finally { fs.unlinkSync(lock); }
  }
}

export async function rollbackProof(connection,valid,context) {
  return prove(connection,valid,context,false);
}

export async function commitProof(connection,valid,context) {
  return prove(connection,valid,context,true);
}
