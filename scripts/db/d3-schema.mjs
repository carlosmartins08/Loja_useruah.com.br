import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const database = 'useruah_d3_disposable';
const migrations = [
  '001_payments.sql',
  '002_distribution_authority.sql',
  '003_order_creation_idempotency.sql',
  '004_payment_approved_outbox.sql',
];

// Only these fixed identifiers may be interpolated into the row-count query.
const emptyTables = [
  'catalog_items', 'orders', 'payments', 'production_jobs',
  'order_creation_idempotency', 'payment_approved_outbox',
];
const requiredTables = ['schema_migrations', 'users', 'registrations', 'artworks', ...emptyTables];
const requiredIndexes = [
  ['catalog_items', 'idx_catalog_publication_status', 'publication_status', false],
  ['orders', 'idx_orders_customer_id', 'customer_id', false],
  ['payments', 'idx_payments_order_id', 'order_id', false],
  ['payments', 'provider_reference', 'provider_reference', true],
  ['production_jobs', 'idx_production_status', 'status', false],
  ['order_creation_idempotency', 'PRIMARY', 'customer_id,idempotency_key', true],
  ['order_creation_idempotency', 'uq_order_creation_idempotency_order', 'order_id', true],
  ['payment_approved_outbox', 'PRIMARY', 'outbox_id', true],
  ['payment_approved_outbox', 'uq_payment_approved_outbox_event_payment', 'event_type,payment_id', true],
  ['payment_approved_outbox', 'idx_payment_approved_outbox_status_available', 'status,available_at', false],
];

export function verifySchema(connection) {
  return verifyProfile(connection, database);
}

export function verifyC1Schema(connection) {
  return verifyProfile(connection, 'useruah_c1_disposable');
}

export function verifyC2Schema(connection) {
  return verifyProfile(connection, 'useruah_journey_disposable');
}

export async function verifyC2Fixture(connection) {
  // The draft transaction inserts all three rows together. Bound reads even for a contaminated schema.
  const [items] = await connection.execute(
    'SELECT catalog_item_id, artwork_id, publication_status, published_at, unpublished_at FROM catalog_items LIMIT 2'
  );
  const [artworks] = await connection.execute('SELECT artwork_id, author_id, status FROM artworks LIMIT 2');
  const [reviews] = await connection.execute(
    'SELECT review_id, domain, entity_type, entity_id, requested_by, status, approved_by, rejected_by FROM impact_reviews LIMIT 2'
  );
  const counts = { catalog_items: items.length, artworks: artworks.length, impact_reviews: reviews.length };
  if (Object.values(counts).every(count => count === 0)) return counts;
  if (!Object.values(counts).every(count => count === 1)) throw Error('c2_fixture_cardinality');

  const [item] = items, [art] = artworks, [review] = reviews;
  if (item.catalog_item_id !== 'fixture-shirt' || item.artwork_id !== 'art1' ||
      !['draft', 'ready', 'published'].includes(item.publication_status) ||
      (item.publication_status === 'published') !== (item.published_at !== null) || item.unpublished_at !== null ||
      art.artwork_id !== item.artwork_id || art.author_id !== 'fixture-author' || art.status !== 'approved') {
    throw Error('c2_unexpected_catalog');
  }
  const pending = review.status === 'pending_review' && review.approved_by === null && item.publication_status === 'draft';
  const approved = review.status === 'approved' && review.approved_by === 'c2-platform_admin';
  if (!/^IMPACT-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(review.review_id) ||
      review.domain !== 'supplier_catalog' || review.entity_type !== 'CatalogItem' ||
      review.entity_id !== item.catalog_item_id || review.requested_by !== 'c2-fixture' ||
      review.rejected_by !== null || !(pending || approved)) {
    throw Error('c2_unexpected_review');
  }
  return counts;
}

async function verifyProfile(connection, database) {
  const [target] = await connection.execute('SELECT DATABASE() AS db');
  if (target[0]?.db !== database) throw new Error('d3_database_mismatch');

  const [tables] = await connection.execute(
    "SELECT TABLE_NAME AS tbl FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
  );
  for (const table of requiredTables) {
    if (!tables.some((row) => row.tbl === table)) throw new Error(`d3_missing_table:${table}`);
  }

  const [history] = await connection.execute(
    'SELECT version, migration_name, checksum FROM schema_migrations ORDER BY version'
  );
  if (history.length !== migrations.length) throw new Error('d3_migration_count_mismatch');
  const verified = [];
  for (const [i, name] of migrations.entries()) {
    const version = name.slice(0, 3);
    const folder = version === '001' ? 'init' : 'migrations';
    const sql = await readFile(new URL(`../../infra/mysql/${folder}/${name}`, import.meta.url), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const row = history[i];
    if (row.version !== version || row.migration_name !== name || row.checksum !== checksum) {
      throw new Error(`d3_migration_mismatch:${version}`);
    }
    verified.push({ version, name, checksum });
  }

  const [provider] = await connection.execute(
    `SELECT COUNT(*) AS total FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'provider'
       AND DATA_TYPE = 'varchar' AND CHARACTER_MAXIMUM_LENGTH = 32 AND IS_NULLABLE = 'NO'`
  );
  if (Number(provider[0].total) !== 1) throw new Error('d3_payments_provider_mismatch');

  const [indexes] = await connection.execute(
    `SELECT TABLE_NAME AS tbl, INDEX_NAME AS idx, NON_UNIQUE AS non_unique_flag,
            GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
     FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()
     GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE`
  );
  for (const [table, name, columns, unique] of requiredIndexes) {
    if (!indexes.some((row) => row.tbl === table && row.idx === name &&
      row.cols === columns && Number(row.non_unique_flag) === Number(!unique))) {
      throw new Error(`d3_index_mismatch:${table}.${name}`);
    }
  }

  const counts = {};
  for (const table of emptyTables) {
    if (database === 'useruah_journey_disposable' && table === 'catalog_items') {
      Object.assign(counts, await verifyC2Fixture(connection));
      continue;
    }
    const [rows] = await connection.execute(`SELECT COUNT(*) AS total FROM ${table}`);
    counts[table] = Number(rows[0].total);
    if (database === 'useruah_c1_disposable' && table === 'catalog_items' && counts[table] === 1) {
      const [[item]] = await connection.execute('SELECT catalog_item_id, publication_status, published_at, unpublished_at FROM catalog_items');
      if (item.catalog_item_id !== 'fixture-shirt' || item.publication_status !== 'draft' ||
          item.published_at !== null || item.unpublished_at !== null) throw new Error('c1_unexpected_catalog');
      continue;
    }
    if (counts[table] !== 0) throw new Error(`d3_nonempty_table:${table}`);
  }

  return {
    status: 'PASS', database, migrations: verified, counts,
    tables: [...requiredTables], columns: ['payments.provider'],
    indexes: requiredIndexes.map(([table, name]) => `${table}.${name}`),
  };
}
