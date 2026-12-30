import { pathToFileURL } from 'node:url';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { verifiedC2Host } from './c1.mjs';
import { verifyC2Schema } from './d3-schema.mjs';

const database = 'useruah_journey_disposable';
const localState = '.c1/c2.json'; // Inherits C1's owner-only ACL.
const action = ({'k-status':'status','k-app':'app'})[process.argv[2]] ?? process.argv[2];
const grants = {
  migrator: ['SELECT, INSERT, UPDATE, CREATE, REFERENCES, INDEX, ALTER ON `useruah\\_journey\\_disposable`.*'],
  app: Object.entries({
    schema_migrations: 'SELECT',
    catalog_items: 'SELECT, INSERT, UPDATE',
    artworks: 'SELECT, INSERT',
    impact_reviews: 'SELECT, INSERT, UPDATE',
    integration_logs: 'INSERT',
  }).map(([table, permissions]) => permissions+' ON `'+database+'`.`'+table+'`'),
};

function check(ok, message) {
  if (!ok) throw Error('C2: '+message);
}
const user = role => 'useruah_c2_'+role;
function createAccount(server, state, role) {
  const account = "'"+user(role)+"'@'%'";
  server.admin("CREATE USER "+account+" IDENTIFIED BY '"+state[role]+"';\n"+
    grants[role].map(scope => 'GRANT '+scope+' TO '+account+';').join('\n'));
}
async function verify(server, state, role, inspectSchema=true) {
  const { host, port, uuid } = server;
  const db = await mysql.createConnection({host, port, database, user:user(role), password:state[role], connectTimeout:4000});
  try {
    const [[row]] = await db.query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
    check(row.db===database && row.usr===user(role)+'@%' && row.uuid===uuid && row.v==='8.4.9','destino divergente');
    const [rows] = await db.query('SHOW GRANTS');
    const actual = rows.map(row => Object.values(row)[0]);
    const required = ['USAGE ON *.*', ...grants[role]].map(scope => 'GRANT '+scope+' TO `'+user(role)+'`@`%`');
    check(actual.length===required.length && required.every(grant=>actual.includes(grant)), 'permissoes divergentes '+role);
    if (role==='migrator' && inspectSchema) {
      const proof = await verifyC2Schema(db);
      const [[row]] = await db.query('SELECT COUNT(*) total FROM integration_logs');
      proof.counts.integration_logs = Number(row.total);
      return proof;
    }
  } finally { await db.end(); }
}
function environment(server, state, role) {
  return {...server.privateEnv, USERUAH_C2:'1', USERUAH_C2_UUID:server.uuid, PAYMENT_PERSISTENCE:'mysql',
    DATABASE_URL:'mysql://'+user(role)+':'+state[role]+'@'+server.host+':'+server.port+'/'+database};
}
async function provision(server,stage) {
  const { admin, random, save, exec, uuid, expected, names } = server;
  check(!existsSync(localState) &&
    !admin("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='useruah_journey_disposable';"+
      "SELECT User FROM mysql.user WHERE User IN ('useruah_c2_app','useruah_c2_migrator');"),'estado ou destino existente');
  const state = { uuid, migrator:random(), app:random(), session:random() };
  const env = environment(server,state,'migrator');
  const args = ['scripts/db/mysql-migrate.mjs'];
  const plan = JSON.parse(exec(process.execPath,[...args,'--plan'],env));
  check(plan.migrations.length===4 && plan.migrations.every((m,i)=>m.checksum===expected[i] &&
    names[i].endsWith('/'+m.name)), 'plano divergente');
  stage('schema');
  save(localState,JSON.stringify(state));
  admin('CREATE DATABASE useruah_journey_disposable CHARACTER SET utf8mb4;');
  createAccount(server,state,'migrator');
  await verify(server,state,'migrator',false);
  const result = JSON.parse(exec(process.execPath,args,env));
  check(result.status==='PASS' && result.applied.join(',')==='001,002,003,004','migracoes incompletas');
  createAccount(server,state,'app');
}
async function run() {
  check(process.argv.length===3 && ['status','provision','app','qa'].includes(action),'acao invalida');
  const cart = process.argv[2]?.startsWith('k-');
  const server = await verifiedC2Host(cart);
  if(action==='provision') {
    const {withStorage}=await import('../lib/storage-reservation.mjs');
    await withStorage('c1',false,({stage})=>{
      return provision(server,stage);
    });
  }
  const { proof, state } = await verifyC2(server);
  launchC2(server, proof, state, cart, action);
}

export async function verifyC2(server) {
  check(existsSync(localState),'execute provision');
  const state = JSON.parse(readFileSync(localState,'utf8'));
  check(state.uuid===server.uuid && [state.app,state.migrator,state.session].every(key=>/^[a-f0-9]{64}$/.test(key)), 'estado invalido');
  await verify(server,state,'app');
  const proof = await verify(server,state,'migrator');
  return { proof, state };
}

export function launchC2(server, proof, state, cart, action) {
  console.log(JSON.stringify({status:'PASS', database, port:server.port, c1:server.c1Counts, counts:proof.counts,
    migrations:proof.migrations.map(m=>m.version)}));
  if(action!=='app' && action!=='qa') return;
  const env = {...environment(server,state,'app'), NODE_ENV:'development', QA_NEXT_DIST_DIR:'.next-c2',
    USERUAH_K:cart?'1':'0', AUTH_SESSION_SECRET:state.session, RBAC_ACTIVE:'true', ALLOW_HEADER_ACTOR_FALLBACK:'false', NEXT_TELEMETRY_DISABLED:'1'};
  launchLocal(env, action);
}

export function launchLocal(env, action='app') {
  const args = action==='app'
    ? ['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3311']
    : ['scripts/qa/qa-c2.mjs'];
  const child = spawn(process.execPath,args,{env,stdio:'inherit',windowsHide:true});
  child.on('error',()=>{ process.exitCode=1; });
  child.on('exit',code=>{ process.exitCode=code??1; });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch(error=>{
  console.error(storageErrorCode(error) ?? (/^C[12]: /.test(error.message) ? error.message : 'C2: falha '+(error.code??error.status??'interna')+
    ' em '+(error.stack?.match(/c2\.mjs:\d+/)?.[0]??'controle')));
  process.exitCode=1;
});
