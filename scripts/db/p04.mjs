import { existsSync, readFileSync } from 'node:fs';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import { verifiedC2Host } from './c1.mjs';
import { launchC2, launchLocal, verifyC2 } from './c2.mjs';

const database = 'useruah_04a_disposable';
const journey = 'useruah_journey_disposable';
const user = 'useruah_04a_app';
const stateFile = '.c1/p04.json';
const tables = ['orders', 'terms_acceptances', 'order_creation_idempotency'];
const scopes = [
  ...tables.map(table => 'SELECT, INSERT ON `'+database+'`.`'+table+'`'),
  ...['catalog_items','schema_migrations'].map(table => 'SELECT ON `'+journey+'`.`'+table+'`'),
];
const grants = scopes.map(scope => 'GRANT '+scope+' TO `'+user+'`@`%`');

function check(condition, code) {
  if (!condition) throw Error('P04_'+code);
}

export function provision({ admin, uuid, random, save, names, expected }, destination = stateFile, stage) {
  check(!existsSync(destination) && !admin(
    "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='"+database+"';"+
    "SELECT User FROM mysql.user WHERE User='"+user+"';"), 'TARGET_EXISTS');
  // Only extract statements from the exact files pinned by C1. No rows or other tables.
  const ddl = [0,2].flatMap(index => {
    const sql = readFileSync('infra/mysql/'+names[index], 'utf8');
    check(createHash('sha256').update(sql).digest('hex') === expected[index], 'SOURCE_INVALID');
    return sql.split(';').map(statement => statement.trim()).filter(statement =>
      /^CREATE TABLE IF NOT EXISTS (orders|terms_acceptances|order_creation_idempotency) \(/.test(statement) ||
      /^CREATE INDEX \w+ ON (orders|terms_acceptances)\(/.test(statement));
  });
  check(ddl.length === 7, 'DDL_INVALID');
  const state = { uuid, app:random(), session:random() };
  stage?.('schema');
  save(destination, JSON.stringify(state));
  admin('CREATE DATABASE '+database+' CHARACTER SET utf8mb4;\nUSE '+database+';\n'+ddl.join(';\n')+';\n'+
    "CREATE USER '"+user+"'@'%' IDENTIFIED BY '"+state.app+"';\n"+grants.join(';\n')+';');
}

export function verifyIsolation(admin) {
  check(admin('SHOW TABLES FROM '+database+';').split(/\r?\n/).sort().join(',') ===
    [...tables].sort().join(','), 'TABLES_INVALID');
  check(!admin('SHOW TRIGGERS FROM '+database+';'), 'TRIGGERS_INVALID');
  for (const table of tables) {
    const definition = schema => admin('SHOW CREATE TABLE '+schema+'.'+table+';');
    check(definition(database) === definition(journey), 'SCHEMA_MISMATCH');
  }
}

export async function verifyApp({ host, port, uuid }, state) {
  const db = await mysql.createConnection({ host, port, user, password:state.app, database:journey, connectTimeout:4000 });
  try {
    const [[row]] = await db.query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
    check(row.db===journey && row.usr===user+'@%' && row.uuid===uuid && row.v==='8.4.9', 'IDENTITY_INVALID');
    const [rows] = await db.query('SHOW GRANTS');
    const actual = rows.map(row => Object.values(row)[0]);
    const required = ['GRANT USAGE ON *.* TO `'+user+'`@`%`', ...grants];
    check(actual.length===required.length && required.every(grant=>actual.includes(grant)), 'GRANTS_INVALID');
    const [[counts]] = await db.query('SELECT '+tables.map(table =>
      '(SELECT COUNT(*) FROM '+database+'.'+table+') AS '+table).join(', '));
    return counts;
  } finally { await db.end(); }
}

async function run() {
  const action = process.argv[2];
  check(process.argv.length===3 && ['provision','status','app','restore'].includes(action), 'ACTION_INVALID');
  const server = await verifiedC2Host(true, true);
  const { proof, state:cart } = await verifyC2(server);
  if (action==='restore') return launchC2(server, proof, cart, true, 'app');
  if(action==='provision') {
    const {withStorage}=await import('../lib/storage-reservation.mjs');
    await withStorage('c1',false,({stage})=>{
      return provision(server,undefined,stage);
    });
  }
  check(existsSync(stateFile), 'PROVISION_REQUIRED');
  const state = JSON.parse(readFileSync(stateFile,'utf8'));
  check(state.uuid===server.uuid && [state.app,state.session].every(key=>typeof key==='string' &&
    /^[a-f0-9]{64}$/.test(key) && !Object.values(cart).includes(key)) && state.app!==state.session, 'STATE_INVALID');
  verifyIsolation(server.admin);
  const counts = await verifyApp(server, state);
  const c1 = server.c1Counts, c2 = proof.counts;
  for (const [schema, baseline] of [['useruah_c1_disposable', c1], [journey, c2]]) {
    const total = server.admin('SELECT COUNT(*) FROM '+schema+'.terms_acceptances;');
    check(total==='0', 'BASELINE_CHANGED');
    baseline.terms_acceptances = Number(total);
  }
  console.log(JSON.stringify({ status:'PASS', database, port:server.port, c1, c2, counts }));
  if (action==='app') launchLocal({
    ...server.privateEnv, NODE_ENV:'development', QA_NEXT_DIST_DIR:'.next-c2', NEXT_TELEMETRY_DISABLED:'1',
    USERUAH_C2:'1', USERUAH_C2_UUID:server.uuid, USERUAH_K:'1', USERUAH_04A:'1',
    PAYMENT_PERSISTENCE:'mysql', AUTH_SESSION_SECRET:state.session, RBAC_ACTIVE:'true',
    ALLOW_HEADER_ACTOR_FALLBACK:'false',
    DATABASE_URL:'mysql://'+user+':'+state.app+'@'+server.host+':'+server.port+'/'+journey,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch(error => {
  const code = storageErrorCode(error) ?? (/^P04_[A-Z_]+$/.test(error.message) ? error.message :
    /^C[12]: /.test(error.message) ? error.message.slice(0,2)+'_CHECK_FAILED' :
    /^(ER_[A-Z_]+|ECONNREFUSED|ETIMEDOUT|ENOENT|EACCES)$/.test(error.code) ? error.code : 'P04_CHECK_FAILED');
  console.error(code);
  process.exitCode = 1;
});
