import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

type Database = Pick<Pool, 'getConnection' | 'execute'>;
type Executor = Pick<Pool, 'execute'>;
type Snapshot = {
  totalCents: number;
  lines: { variantId: string; sku: string; quantity: number }[];
};
export class Refusal extends Error {
  constructor(readonly status: number, reason: string) { super(reason); }
}

// A single, server-owned slot for this demonstration, including across restarts.
// Only the isolated schema uses this key. It is never generated from client data.
const slot = '8aa65fb0-101a-47e6-9fdf-9345e395b089';
const orders = 'useruah_04a_disposable.orders';
const attempts = 'useruah_04a_disposable.order_creation_idempotency';
const amount = (cents: number) => Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2,'0');

export async function lookup(db: Executor, owner: string, ...filter: [] | ['key'|'id', string]) {
  // A missing link on the session lookup is corruption, not an empty order history.
  const [by] = filter;
  const join = by ? 'JOIN' : 'LEFT JOIN';
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT o.order_id, o.items_json, o.total_amount, i.payload_hash
     FROM ${orders} o ${join} ${attempts} i ON i.order_id=o.order_id AND i.customer_id=o.customer_id
     WHERE o.customer_id=? AND ${by === 'key' ? 'i.idempotency_key' : 'o.order_id'}=?`,
    [owner, filter.length ? filter[1] : slot]);
  if (!rows.length) return null;
  const row = rows[0];
  const order = typeof row.items_json === 'string' ? JSON.parse(row.items_json) : row.items_json;
  if (rows.length !== 1 || typeof row.payload_hash !== 'string' || !/^[a-f0-9]{64}$/.test(row.payload_hash) ||
      order.orderId !== slot || order.orderId !== row.order_id || order.owner !== owner ||
      order.schema !== 'experimental_order.v1' || !Array.isArray(order.lines) ||
      !Number.isSafeInteger(order.totalCents) || amount(order.totalCents) !== String(row.total_amount)) {
    throw Error('invalid_experimental_record');
  }
  return { order, hash: row.payload_hash };
}

function replay(existing: NonNullable<Awaited<ReturnType<typeof lookup>>>, hash: string) {
  if (existing.hash !== hash) throw new Refusal(409,'attempt_conflict');
  return {status:200, order:existing.order};
}

export async function place(pool: Database, owner: 'A', key: string, hash: string,
  build: (db: PoolConnection) => Promise<Snapshot>, verify: () => Promise<void>) {
  if (owner !== 'A') throw new Refusal(403,'read_only');
  const existing = await lookup(pool,owner,'key',key);
  if (existing) {
    await verify();
    return replay(existing,hash);
  }
  const db = await pool.getConnection();
  let committing = false;
  try {
    await db.beginTransaction();
    const snapshot = await build(db);
    if (!Number.isSafeInteger(snapshot.totalCents) || snapshot.totalCents <= 0 ||
        snapshot.totalCents > 999999999999) throw new Refusal(422,'invalid_total');
    const order = { ...snapshot, owner, orderId:slot, schema:'experimental_order.v1',
      confirmedAt:new Date().toISOString() };
    await db.execute(
      `INSERT INTO ${orders} (order_id,customer_id,items_json,total_amount,status,created_at,updated_at)
        VALUES (?,?,?,?,'experimental',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
      [slot,owner,JSON.stringify(order),amount(snapshot.totalCents)]);
    await db.execute(
      `INSERT INTO ${attempts} (customer_id,idempotency_key,order_id,payload_hash,created_at)
       VALUES (?,?,?,?,UTC_TIMESTAMP(3))`,[owner,key,slot,hash]);
    await verify();
    committing = true;
    await db.commit();
    committing = false;
    return {status:201,order};
  } catch (error) {
    if (!committing) {
      await db.rollback();
      if ((error as {code?:string}).code !== 'ER_DUP_ENTRY') throw error;
    }
  } finally {
    if (committing) db.destroy();
    else db.release();
  }
  // A concurrent winner or an interrupted COMMIT must be resolved outside the old lease.
  const winner = await lookup(pool,owner,'key',key);
  await verify();
  if (winner) return replay(winner,hash);
  if (committing) throw Error('commit_unknown');
  throw new Refusal(409,'demonstration_complete');
}
