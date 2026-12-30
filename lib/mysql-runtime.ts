import { readFileSync } from 'fs';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { readdirSync } from 'fs';
import { createHash } from 'crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { isProductionLikeEnvironment } from '@/lib/runtime-environment';

export { isProductionLikeEnvironment } from '@/lib/runtime-environment';

const OFFICIAL_SCHEMA_PATH = join(process.cwd(), 'infra', 'mysql', 'init', '001_payments.sql');
const MIGRATIONS_DIR = join(process.cwd(), 'infra', 'mysql', 'migrations');

function parseDatabaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'mysql:') return null;
    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
    };
  } catch {
    return null;
  }
}

function readOfficialSchemaStatements() {
  const sql = readFileSync(OFFICIAL_SCHEMA_PATH, 'utf8');
  return sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `${s};`);
}

async function applyOfficialSchema(pool: Pick<Pool, 'execute'>) {
  if (!existsSync(OFFICIAL_SCHEMA_PATH)) {
    throw new MysqlRuntimeError('OFFICIAL_SCHEMA_NOT_FOUND');
  }

  const statements = readOfficialSchemaStatements();
  for (const statement of statements) {
    try {
      await pool.execute(statement);
    } catch (error) {
      const code = error && typeof error === 'object' ? (error as { code?: string }).code : undefined;
      const isExistingIndex = code === 'ER_DUP_KEYNAME' && /^CREATE INDEX\b/i.test(statement);
      const isExistingColumn = code === 'ER_DUP_FIELDNAME' && /^ALTER TABLE\b.*\bADD COLUMN\b/i.test(statement);
      if (!isExistingIndex && !isExistingColumn) throw error;
    }
  }
}

function readMigrationFiles() {
  if (!existsSync(MIGRATIONS_DIR)) return [];
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d+_[^/]+\.sql$/.test(name))
    .sort()
    .map((name) => {
      const path = join(MIGRATIONS_DIR, name);
      const sql = readFileSync(path, 'utf8');
      return {
        version: name.split('_', 1)[0],
        name,
        sql,
        checksum: createHash('sha256').update(sql).digest('hex'),
      };
    });
}

async function applyVersionedMigrations(pool: Pick<Pool, 'execute'>) {
  await pool.execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(32) PRIMARY KEY,
      migration_name VARCHAR(255) NOT NULL,
      checksum CHAR(64) NOT NULL,
      applied_at DATETIME(3) NOT NULL
    )`
  );

  const [appliedRows] = await pool.execute<RowDataPacket[]>('SELECT version, checksum FROM schema_migrations');
  const applied = new Map(appliedRows.map((row) => [String(row.version), String(row.checksum)]));

  for (const migration of readMigrationFiles()) {
    const previousChecksum = applied.get(migration.version);
    if (previousChecksum) {
      if (previousChecksum !== migration.checksum) {
        throw new MysqlRuntimeError('SCHEMA_MIGRATION_CHECKSUM_MISMATCH');
      }
      continue;
    }

    for (const statement of migration.sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `${s};`)) {
      try {
        await pool.execute(statement);
      } catch (error) {
        const code = error && typeof error === 'object' ? (error as { code?: string }).code : undefined;
        const isExistingIndex = code === 'ER_DUP_KEYNAME' && /^CREATE INDEX\b/i.test(statement);
        const isExistingColumn = code === 'ER_DUP_FIELDNAME' && /^ALTER TABLE\b.*\bADD COLUMN\b/i.test(statement);
        if (!isExistingIndex && !isExistingColumn) throw error;
      }
    }

    await pool.execute(
      'INSERT INTO schema_migrations (version, migration_name, checksum, applied_at) VALUES (?, ?, ?, ?)',
      [migration.version, migration.name, migration.checksum, new Date()]
    );
  }
}

async function validateMinimumSchema(pool: Pick<Pool, 'execute'>) {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count
     FROM information_schema.tables
     WHERE table_schema = DATABASE()
       AND table_name IN ('users','registrations','orders','payments','catalog_items','artworks','impact_reviews','campaigns','campaign_products','referral_links','referral_events','tickets','production_jobs','shipments')`
  );
  const count = Number(rows[0]?.count ?? 0);
  if (count < 14) {
    throw new MysqlRuntimeError('MISSING_REQUIRED_TABLES');
  }
}

function ensureTmpDirForDrivers() {
  const dataDir = join(process.cwd(), '.tmp-store');
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }
}

function normalizeEnvironment(value: string | undefined) {
  return value?.trim().toLowerCase() ?? '';
}

function assertProductionPersistenceConfiguration() {
  if (!isProductionLikeEnvironment()) return;

  if (normalizeEnvironment(process.env.NODE_ENV) !== 'production') {
    throw new Error('node_env_production_required_for_production_environment');
  }

  const mode = normalizeEnvironment(process.env.PAYMENT_PERSISTENCE) || 'sqlite';
  if (mode !== 'mysql') {
    throw new Error('mysql_persistence_required_in_production_environment');
  }

  if (!parseDatabaseUrl()) {
    throw new Error('mysql_database_url_required_in_production_environment');
  }
}

const transientCodes = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH',
  'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT', 'ER_CON_COUNT_ERROR', 'ER_SERVER_SHUTDOWN',
]);
const knownCodes = new Set([
  ...transientCodes, 'ER_ACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR',
  'ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR', 'ER_DUP_ENTRY', 'ER_DUP_KEYNAME', 'ER_DUP_FIELDNAME',
  'ER_PARSE_ERROR', 'ER_TABLEACCESS_DENIED_ERROR', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT',
  'ENOTFOUND', 'ENOENT', 'EACCES',
]);

// Do not retain driver errors: message, sql and cause can all contain private data.
class MysqlRuntimeError extends Error {
  constructor(readonly code: string) {
    super('mysql_runtime_error:' + code);
  }
}

function sanitize(error: unknown) {
  if (error instanceof MysqlRuntimeError) return error;
  const code = (error as { code?: unknown } | null)?.code;
  return new MysqlRuntimeError(typeof code === 'string' && knownCodes.has(code) ? code : 'UNKNOWN');
}

const c2Database = 'useruah_journey_disposable';

export function isC2Database() {
  const candidate = parseDatabaseUrl();
  const visual = process.env.USERUAH_VISUAL === '1';
  if (process.env.USERUAH_VISUAL !== undefined || candidate?.user.toLowerCase().startsWith('useruah_visual_')) {
    if (!visual || process.env.USERUAH_04A !== undefined || process.env.USERUAH_K !== '1' ||
        process.env.USERUAH_C2 !== '1' || process.env.RBAC_ACTIVE !== 'true' ||
        process.env.ALLOW_HEADER_ACTOR_FALLBACK !== 'false' ||
        !/^mysql:\/\/useruah_visual_reader:[a-f0-9]{64}@127\.0\.0\.1:33317\/useruah_journey_disposable$/.test(process.env.DATABASE_URL ?? '')) {
      throw new MysqlRuntimeError('VISUAL_CONFIGURATION_INVALID');
    }
  }
  const pilot = process.env.USERUAH_04B === '1';
  if (process.env.USERUAH_04B !== undefined || process.env.USERUAH_04B_RUN !== undefined || candidate?.port === 33318) {
    if (!pilot || process.env.USERUAH_04A !== '1' || candidate?.port !== 33318 ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(process.env.USERUAH_04B_RUN ?? '')) {
      throw new MysqlRuntimeError('P04B_CONFIGURATION_INVALID');
    }
  }
  const p04 = process.env.USERUAH_04A === '1';
  if (process.env.USERUAH_04A !== undefined || candidate?.user.toLowerCase().startsWith('useruah_04a_') ||
      candidate?.database.toLowerCase() === 'useruah_04a_disposable') {
    if (!p04 || process.env.USERUAH_K !== '1' || process.env.USERUAH_C2 !== '1' ||
        process.env.RBAC_ACTIVE !== 'true' || process.env.ALLOW_HEADER_ACTOR_FALLBACK !== 'false' ||
        !/^mysql:\/\/useruah_04a_app:[a-f0-9]{64}@127\.0\.0\.1:3331[78]\/useruah_journey_disposable$/.test(process.env.DATABASE_URL ?? '')) {
      throw new MysqlRuntimeError('P04_CONFIGURATION_INVALID');
    }
  }
  if (!process.env.USERUAH_C2 && !process.env.USERUAH_C2_UUID &&
      candidate?.database.toLowerCase() !== c2Database && !candidate?.user.toLowerCase().startsWith('useruah_c2_')) return false;
  if (process.env.USERUAH_C2 !== '1' || process.env.USERUAH_C1 || process.env.USERUAH_D3 ||
      process.env.USERUAH_C1_UUID || process.env.USERUAH_D3_UUID || isProductionLikeEnvironment() ||
      process.env.NODE_ENV !== 'development' || process.env.QA_NEXT_DIST_DIR !== (visual ? '.next' : '.next-c2') ||
      process.env.PAYMENT_PERSISTENCE !== 'mysql' ||
      !/^[a-f0-9]{64}$/.test(process.env.AUTH_SESSION_SECRET ?? '') ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(process.env.USERUAH_C2_UUID ?? '') ||
      !p04 && !visual && !/^mysql:\/\/useruah_c2_app:[a-f0-9]{64}@127\.0\.0\.1:33317\/useruah_journey_disposable$/.test(process.env.DATABASE_URL ?? '')) {
    throw new MysqlRuntimeError('C2_CONFIGURATION_INVALID');
  }
  return true;
}

function isolatedIdentity() {
  if (isC2Database()) return process.env.USERUAH_C2_UUID!;
  const url = process.env.DATABASE_URL ?? '';
  // C1 is CLI-only. Never let its credentials or endpoint reach the legacy bootstrap.
  const candidate = parseDatabaseUrl();
  if (process.env.USERUAH_C1 || candidate?.database.toLowerCase() === 'useruah_c1_disposable' ||
      candidate?.user.toLowerCase().startsWith('useruah_c1_') || candidate?.port === 33317) {
    throw new MysqlRuntimeError('C1_LAUNCHER_REQUIRED');
  }
  if (process.env.USERUAH_D3 !== '1') {
    const config = parseDatabaseUrl();
    if ((config?.host === '127.0.0.1' && config.port === 33316) || config?.database === 'useruah_d3_disposable' || config?.user === 'useruah_d3_app') {
      throw new MysqlRuntimeError('D3_FLAG_REQUIRED');
    }
    return null;
  }
  const uuid = process.env.USERUAH_D3_UUID ?? '';
  if (process.env.PAYMENT_PERSISTENCE !== 'mysql' ||
      !/^mysql:\/\/useruah_d3_app:[a-fA-F0-9]{64}@127\.0\.0\.1:33316\/useruah_d3_disposable$/.test(url) ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid)) {
    throw new MysqlRuntimeError('D3_CONFIGURATION_INVALID');
  }
  return uuid;
}

export function shouldUseMysql() {
  isolatedIdentity();
  assertProductionPersistenceConfiguration();
  const mode = process.env.PAYMENT_PERSISTENCE?.toLowerCase() ?? 'sqlite';
  return mode === 'mysql';
}

async function validateIsolatedMigrations(connection: PoolConnection, c2: boolean) {
  const expected = [
    { version: '001', name: '001_payments.sql', checksum: createHash('sha256').update(readFileSync(OFFICIAL_SCHEMA_PATH)).digest('hex') },
    ...readMigrationFiles(),
  ];
  const [rows] = await connection.execute<RowDataPacket[]>('SELECT version, migration_name, checksum FROM schema_migrations ORDER BY version');
  if (expected.map(({ version }) => version).join(',') !== '001,002,003,004' ||
      rows.length !== expected.length ||
      expected.some(({ version, name, checksum }, i) =>
        version !== rows[i].version || name !== rows[i].migration_name || checksum !== rows[i].checksum)) {
    throw new MysqlRuntimeError(c2 ? 'C2_MIGRATIONS_INVALID' : 'D3_MIGRATIONS_INVALID');
  }
}

async function bounded<T>(promise: Promise<T>, ms: number, expire?: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new MysqlRuntimeError('ETIMEDOUT'));
          expire?.();
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

type RuntimePool = Pick<Pool, 'execute' | 'query' | 'getConnection'>;
let ready: RuntimePool | null = null;
let pending: Promise<RuntimePool> | null = null;
let blocked: { until: number; error: MysqlRuntimeError } | null = null;
let target: string | undefined;
let legacySchemaPrepared = false;

async function closePool(pool: Pool) {
  try {
    await bounded(pool.end(), 1000);
  } catch (error) {
    console.error('mysql_pool_close_failed', sanitize(error).code);
  }
}

async function validatePilotGrants(connection: PoolConnection) {
  const account = ' TO `useruah_04a_app`@`%`';
  const expected = [
    'GRANT USAGE ON *.*',
    ...['orders', 'terms_acceptances', 'order_creation_idempotency'].map(
      table => 'GRANT SELECT, INSERT ON `useruah_04a_disposable`.`' + table + '`'),
    ...['catalog_items', 'schema_migrations'].map(
      table => 'GRANT SELECT ON `useruah_journey_disposable`.`' + table + '`'),
  ];
  const [rows] = await connection.query<RowDataPacket[]>('SHOW GRANTS');
  const grants = rows.map(row => Object.values(row)[0]);
  if (grants.length !== expected.length || !expected.every(grant => grants.includes(grant + account))) {
    throw new MysqlRuntimeError('P04B_GRANTS_INVALID');
  }
}

function guardPool(pool: Pool, uuid: string | null, c2: boolean, user: string, pilot: boolean): RuntimePool {
  const ms = uuid ? 5000 : 30000;

  let retired = false;
  let leases = 0;

  function retire(error: MysqlRuntimeError) {
    if (!transientCodes.has(error.code) && error.code !== 'D3_IDENTITY_INVALID' && error.code !== 'C2_IDENTITY_INVALID') return;
    // Initialization owns cleanup until the validated pool is published.
    if (ready !== runtime) return;
    retired = true;
    ready = null;
  }

  async function getConnection() {
    if (retired) throw new MysqlRuntimeError('PROTOCOL_CONNECTION_LOST');
    // Count pending acquisitions too. Only the final owner may close a retired pool.
    leases++;
    let expired = false;
    let connection: PoolConnection | undefined;
    let finished = false;
    let failure: MysqlRuntimeError | undefined;

    function finish(discard: boolean) {
      if (finished) return;
      finished = true;
      try {
        if (discard) connection?.destroy();
        else connection?.release();
      } finally {
        leases--;
        if (retired && leases === 0) void closePool(pool);
      }
    }

    function fail(error: unknown): never {
      const safe = sanitize(error);
      if (!finished) {
        failure = safe;
        // Local queue expiry says nothing about the health of the shared pool.
        if (!expired) retire(safe);
        finish(true);
      }
      throw safe;
    }

    try {
      connection = await bounded<PoolConnection>(pool.getConnection().then((acquired) => {
        if (expired) acquired.release();
        return acquired;
      }), ms, () => { expired = true; });
      if (retired) throw new MysqlRuntimeError('PROTOCOL_CONNECTION_LOST');
      const guarded = new Proxy(connection, {
        get(raw, key) {
          if (key === 'release' || key === 'destroy') return () => finish(key === 'destroy');
          const method = Reflect.get(raw, key);
          if (!['query', 'execute', 'beginTransaction', 'commit', 'rollback'].includes(String(key))) return method;
          return async (...args: unknown[]) => {
            if (finished) throw failure ?? new MysqlRuntimeError('PROTOCOL_CONNECTION_LOST');
            try {
              return await bounded(Reflect.apply(method, raw, args) as Promise<unknown>, ms);
            } catch (error) {
              const safe = sanitize(error);
              if (key === 'rollback' || transientCodes.has(safe.code) ||
                  (error as { fatal?: boolean } | null)?.fatal) fail(safe);
              throw safe;
            }
          };
        },
      });
      if (uuid) {
        const [rows] = await guarded.execute<RowDataPacket[]>(
          "SELECT @@server_uuid AS uuid, DATABASE() AS db, CURRENT_USER() AS dbUser, VERSION() AS serverVersion"
        );
        const row = rows[0];
        if (row?.uuid !== uuid || row.db !== (c2 ? c2Database : 'useruah_d3_disposable') ||
            row.dbUser !== (c2 ? user + '@%' : 'useruah_d3_app@%') || row.serverVersion !== '8.4.9') {
          throw new MysqlRuntimeError(c2 ? 'C2_IDENTITY_INVALID' : 'D3_IDENTITY_INVALID');
        }
      }
      if (pilot) await validatePilotGrants(guarded);
      return guarded;
    } catch (error) {
      return fail(error);
    }
  }

  function statement(key: 'execute' | 'query') {
    return async (...args: unknown[]) => {
      const connection = await getConnection();
      try {
        return await Reflect.apply(connection[key], connection, args);
      } finally {
        connection.release();
      }
    };
  }

  const runtime: RuntimePool = {
    getConnection,
    execute: statement('execute') as Pool['execute'],
    query: statement('query') as Pool['query'],
  };
  return runtime;
}

async function initialize(config: NonNullable<ReturnType<typeof parseDatabaseUrl>>, uuid: string | null) {
  const mysql = await import('mysql2/promise');
  const c2 = config.database === c2Database;
  if (!uuid) ensureTmpDirForDrivers();
  for (const delay of [0, 1000, 2000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const pool = mysql.createPool({
      ...config,
      ...(c2 ? { dateStrings: true, jsonStrings: true, timezone: 'Z' } : {}),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 100,
      connectTimeout: uuid ? 3000 : 10000,
    });
    let readOnly = true;
    try {
      const runtime = guardPool(pool, uuid, c2, config.user, config.port === 33318);
      const connection = await runtime.getConnection();
      try {
        if (uuid) {
          await validateIsolatedMigrations(connection, c2);
        } else if (!legacySchemaPrepared) {
          // Preserve legacy bootstrap. Never replay an ambiguous DDL or migration write.
          readOnly = false;
          await applyOfficialSchema(connection);
          await applyVersionedMigrations(connection);
          legacySchemaPrepared = true;
          readOnly = true;
        }
        // The launcher validates the full C2 schema. The app has no access to commercial tables.
        if (!c2) await validateMinimumSchema(connection);
      } finally {
        connection.release();
      }
      return runtime;
    } catch (error) {
      await closePool(pool);
      const safe = sanitize(error);
      if (!readOnly || !transientCodes.has(safe.code) || delay === 2000) {
        blocked = { error: safe, until: readOnly && transientCodes.has(safe.code) ? Date.now() + 30000 : Infinity };
        throw safe;
      }
    }
  }
  throw new MysqlRuntimeError('UNKNOWN');
}

export async function getMysqlPool() {
  if (!shouldUseMysql()) return null;
  const config = parseDatabaseUrl();
  if (!config) throw new Error('mysql_database_url_invalid');
  const uuid = isolatedIdentity();
  const fingerprint = createHash('sha256').update(JSON.stringify([config, uuid, process.env.USERUAH_04B_RUN])).digest('hex');
  if (target && target !== fingerprint) throw new MysqlRuntimeError('TARGET_CHANGED');
  target = fingerprint;
  if (ready) return ready;
  if (blocked && Date.now() < blocked.until) throw blocked.error;
  if (!pending) {
    pending = initialize(config, uuid)
      .then((runtime) => (ready = runtime))
      .catch((error) => { throw sanitize(error); })
      .finally(() => { pending = null; });
  }
  return pending;
}

export type MysqlRow = RowDataPacket;
export type MysqlResult = ResultSetHeader;
