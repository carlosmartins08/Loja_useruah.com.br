import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';

const root = process.cwd();
const baselinePath = join(root, 'infra', 'mysql', 'init', '001_payments.sql');
const migrationsDir = join(root, 'infra', 'mysql', 'migrations');
const planOnly = process.argv.includes('--plan');

function envValue(name) {
  if (process.env[name]) return process.env[name];
  const envPath = join(root, '.env');
  if (!existsSync(envPath)) return undefined;
  const line = readFileSync(envPath, 'utf8').split(/\r?\n/).find((entry) => new RegExp(`^${name}\\s*=`).test(entry));
  return line?.replace(new RegExp(`^${name}\\s*=\\s*`), '').trim().replace(/^['"]|['"]$/g, '');
}

export function statementsFrom(sql) {
  return sql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
    .map((statement) => `${statement};`);
}

function migrationFiles() {
  const files = existsSync(migrationsDir)
    ? readdirSync(migrationsDir).filter((name) => /^\d+_[^/]+\.sql$/.test(name)).sort()
    : [];
  return [
    { version: '001', name: '001_payments.sql', path: baselinePath },
    ...files.map((name) => ({ version: name.split('_', 1)[0], name, path: join(migrationsDir, name) })),
  ].map((migration) => {
    const sql = readFileSync(migration.path, 'utf8');
    return { ...migration, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  });
}

function parseMysqlUrl(raw) {
  if (!raw || !raw.startsWith('mysql://')) throw new Error('DATABASE_URL_mysql_required');
  const parsed = new URL(raw);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 3306),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ''),
  };
}

export async function executeStatements(connection, statements) {
  for (const statement of statements) {
    try {
      await connection.execute(statement);
    } catch (error) {
      const code = error && typeof error === 'object' ? error.code : undefined;
      const isExistingIndex = code === 'ER_DUP_KEYNAME' && /^CREATE INDEX\b/i.test(statement);
      const isExistingColumn = code === 'ER_DUP_FIELDNAME' && /^ALTER TABLE\b.*\bADD COLUMN\b/i.test(statement);
      if (!isExistingIndex && !isExistingColumn) throw error;
    }
  }
}

async function run() {
  const migrations = migrationFiles();
  const plan = migrations.map(({ version, name, checksum }) => ({ version, name, checksum }));
  if (planOnly) {
    console.log(JSON.stringify({ status: 'PLAN', database: 'mysql', migrations: plan }, null, 2));
    return;
  }

  const d3 = process.env.USERUAH_D3 === '1';
  const c1 = process.env.USERUAH_C1 === '1';
  const c2 = process.env.USERUAH_C2 === '1';
  const config = parseMysqlUrl(d3 || c1 || c2 ? process.env.DATABASE_URL : envValue('DATABASE_URL'));
  if (c2) {
    if (execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8', windowsHide: true }).trim() !== 'feat/c2-experimental-storefront' ||
        process.env.USERUAH_D3 || process.env.USERUAH_C1 || process.env.PAYMENT_PERSISTENCE !== 'mysql' ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(process.env.USERUAH_C2_UUID ?? '') || !/^mysql:\/\/useruah_c2_migrator:[a-f0-9]{64}@127\.0\.0\.1:33317\/useruah_journey_disposable$/.test(process.env.DATABASE_URL)) {
      throw new Error('c2_invalid_destination');
    }
  } else if (process.env.USERUAH_C2 || config.database.toLowerCase() === 'useruah_journey_disposable' ||
      config.user.toLowerCase().startsWith('useruah_c2_')) {
    throw new Error('c2_launcher_required');
  } else if (c1) {
    if (d3 || !/^mysql:\/\/useruah_c1_migrator:[a-f0-9]{64}@127\.0\.0\.1:33317\/useruah_c1_disposable$/.test(process.env.DATABASE_URL) ||
        !process.env.USERUAH_C1_UUID || process.env.PAYMENT_PERSISTENCE !== 'mysql') throw new Error('c1_invalid_destination');
  } else if (process.env.USERUAH_C1 || config.database.toLowerCase() === 'useruah_c1_disposable' ||
             config.user.toLowerCase().startsWith('useruah_c1_') || config.port === 33317) {
    throw new Error('c1_launcher_required');
  }
  if (d3) {
    if (config.host !== '127.0.0.1' || config.port !== 33316 || config.database !== 'useruah_d3_disposable' ||
        config.user !== 'useruah_d3_migrator' || !process.env.USERUAH_D3_UUID ||
        process.env.PAYMENT_PERSISTENCE !== 'mysql') throw new Error('d3_invalid_destination');
  } else if (config.database === 'useruah_d3_disposable' || config.user === 'useruah_d3_migrator') {
    throw new Error('d3_launcher_required');
  }
  const connection = await mysql.createConnection(config);
  try {
    if (d3 || c1 || c2) {
      const profile = c2 ? 'c2' : c1 ? 'c1' : 'd3';
      const [[row]] = await connection.query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
      if (row.db !== config.database || row.usr !== config.user + '@%' || row.v !== '8.4.9' ||
          row.uuid !== (c2 ? process.env.USERUAH_C2_UUID : c1 ? process.env.USERUAH_C1_UUID : process.env.USERUAH_D3_UUID)) throw new Error(profile + '_server_mismatch');
      // Connection-scoped lock released by end(), including on DDL failure.
      const [[lock]] = await connection.query('SELECT GET_LOCK(?, 0) acquired', ['useruah_' + profile + '_migrations']);
      if (lock.acquired !== 1) throw new Error(profile + '_migration_busy');
    }
    await connection.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(32) PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL,
        checksum CHAR(64) NOT NULL,
        applied_at DATETIME(3) NOT NULL
      )`
    );
    const [rows] = await connection.execute('SELECT version, checksum FROM schema_migrations');
    const applied = new Map(rows.map((row) => [String(row.version), String(row.checksum)]));
    const appliedNow = [];

    for (const migration of migrations) {
      const previousChecksum = applied.get(migration.version);
      if (previousChecksum) {
        if (previousChecksum !== migration.checksum) throw new Error(`schema_migration_checksum_mismatch:${migration.name}`);
        continue;
      }

      await executeStatements(connection, statementsFrom(migration.sql));
      await connection.execute(
        'INSERT INTO schema_migrations (version, migration_name, checksum, applied_at) VALUES (?, ?, ?, ?)',
        [migration.version, migration.name, migration.checksum, new Date()]
      );
      appliedNow.push(migration.version);
    }

    console.log(JSON.stringify({ status: 'PASS', database: 'mysql', applied: appliedNow, total: migrations.length }, null, 2));
  } finally {
    await connection.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch((error) => {
  console.error(JSON.stringify({ status: 'FAIL', database: 'mysql', error: process.env.USERUAH_C2 ? 'c2_migration_failed' : process.env.USERUAH_C1 ? 'c1_migration_failed' : process.env.USERUAH_D3 === '1' ? 'd3_migration_failed' : String(error) }, null, 2));
  process.exit(1);
});
