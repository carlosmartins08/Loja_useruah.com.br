import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function compile(name) {
  const src = readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const load = compileFunction(outputText, ['exports', 'require', 'process']);
  return (env, cwd, driver) => {
    const exports = {};
    load(exports, id => {
      if (id === 'mysql2/promise') return driver;
      if (id === '@/lib/runtime-environment') return { isProductionLikeEnvironment: () => false };
      return require(id);
    }, { env, cwd: () => cwd });
    return exports;
  };
}
const runtime = compile('mysql-runtime');
const sessions = compile('k-session');
const env = {
  USERUAH_C2: '1', USERUAH_04A: '1', USERUAH_04B: '1', USERUAH_K: '1',
  USERUAH_C2_UUID: randomUUID(), USERUAH_04B_RUN: randomUUID(),
  NODE_ENV: 'development', QA_NEXT_DIST_DIR: '.next-c2', PAYMENT_PERSISTENCE: 'mysql',
  RBAC_ACTIVE: 'true', ALLOW_HEADER_ACTOR_FALLBACK: 'false', AUTH_SESSION_SECRET: 'a'.repeat(64),
  DATABASE_URL: 'mysql://useruah_04a_app:' + 'b'.repeat(64) + '@127.0.0.1:33318/useruah_journey_disposable',
};
const oldUrl = env.DATABASE_URL.replace('33318', '33317');
test('04B reserves 33318 and rejects incomplete profiles before driver use', () => {
  const use = patch => runtime({ ...env, ...patch }, process.cwd()).shouldUseMysql();
  assert.equal(use({}), true);
  const noPilot = { USERUAH_04B: undefined, USERUAH_04B_RUN: undefined };
  assert.equal(use({ ...noPilot, DATABASE_URL: oldUrl }), true);
  for (const patch of [noPilot, { DATABASE_URL: oldUrl }, { USERUAH_04B_RUN: '../escape' },
    { USERUAH_VISUAL: '1' }, { DATABASE_URL: env.DATABASE_URL.replace('127.0.0.1', 'localhost') },
    ...Object.keys(env).map(name => ({ [name]: undefined }))]) {
    assert.throws(() => use(patch), /CONFIGURATION_INVALID/);
  }
});

const digest = value => createHash('sha256').update(value).digest('hex');
const migrations = ['init/001_payments.sql', ...readdirSync('infra/mysql/migrations')
  .filter(file => /^\d+_.*\.sql$/.test(file)).sort().map(file => 'migrations/' + file)]
  .map(file => ({
    version: file.split('/')[1].slice(0, 3), migration_name: file.split('/')[1],
    checksum: digest(readFileSync('infra/mysql/' + file)),
  }));

test('04B rechecks grants and identity on each lease before allowing writes', async () => {
  const config = { ...env };
  const identity = { uuid: env.USERUAH_C2_UUID, db: 'useruah_journey_disposable',
    dbUser: 'useruah_04a_app@%', serverVersion: '8.4.9' };
  const grants = [
    'USAGE ON *.*', 'SELECT ON `useruah_journey_disposable`.`catalog_items`',
    'SELECT ON `useruah_journey_disposable`.`schema_migrations`',
    'SELECT, INSERT ON `useruah_04a_disposable`.`orders`',
    'SELECT, INSERT ON `useruah_04a_disposable`.`terms_acceptances`',
    'SELECT, INSERT ON `useruah_04a_disposable`.`order_creation_idempotency`',
  ].map(scope => ({ grant: 'GRANT ' + scope + ' TO `useruah_04a_app`@`%`' }));
  let writes = 0, discarded = 0;
  async function execute(sql) {
    if (sql.includes('@@server_uuid')) return [[identity]];
    if (sql === 'SHOW GRANTS') return [grants];
    if (sql.includes('FROM schema_migrations')) return [migrations];
    writes++;
    return [[]];
  }
  const db = runtime(config, process.cwd(), { createPool: () => ({
    async getConnection() { return { query: execute, execute, release() {}, destroy() { discarded++; } }; },
    async end() {},
  }) });
  const pool = await db.getMysqlPool();
  await pool.execute('INSERT');
  grants.push({ grant: 'GRANT ALL ON *.* TO `useruah_04a_app`@`%`' });
  await assert.rejects(pool.execute('INSERT'), /P04B_GRANTS_INVALID/);
  grants.pop();
  identity.uuid = randomUUID();
  await assert.rejects(pool.getConnection(), /C2_IDENTITY_INVALID/);
  assert.equal(writes, 1);
  assert.equal(discarded, 2);
  config.USERUAH_04B_RUN = randomUUID();
  await assert.rejects(db.getMysqlPool(), /TARGET_CHANGED/);
});

test('04B scopes codes, locks and signed sessions to a single run', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'p04b-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const patch of [{ USERUAH_04B: undefined }, { USERUAH_04B_RUN: '../escape' },
    { USERUAH_04B_RUN: undefined }, { USERUAH_04A: undefined }]) {
    assert.throws(() => sessions({ ...env, ...patch }, cwd), /configuration_invalid/);
  }
  const a = sessions(env, cwd);
  const other = { ...env, USERUAH_04B_RUN: randomUUID() };
  const b = sessions(other, cwd);
  const dir = profile => join(cwd, '.c1', '04b', profile.USERUAH_04B_RUN);
  for (const profile of [env, other]) mkdirSync(dir(profile), { recursive: true });
  const code = 'e'.repeat(32);
  writeFileSync(join(dir(env), 'p04-code-' + digest(code)), JSON.stringify({ owner: 'A', expiresAt: Date.now() + 60000 }));
  assert.equal(await b.redeem(code), null);
  const { token, identity } = await a.redeem(code);
  assert.deepEqual(await a.session(token), identity);
  writeFileSync(join(dir(other), 'p04-session-' + token.split('.')[0]), JSON.stringify(identity));
  assert.equal(await b.session(token), null);
  await a.withSessionLock(token, async () => {
    assert.ok(readdirSync(dir(env)).includes('p04-lock-' + digest(token)));
  });
  await a.session(token, true);
  assert.deepEqual(readdirSync(dir(env)), []);
  assert.deepEqual(readdirSync(join(cwd, '.c1')), ['04b']);
});
