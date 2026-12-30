import { closeSync, existsSync, lstatSync, renameSync, openSync, readFileSync, unlinkSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { withStorage } from '../lib/storage-reservation.mjs';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import { visualHost } from './c1.mjs';

const database = 'useruah_journey_disposable';
const user = 'useruah_visual_reader';
const file = '.c1/visual.json';
const pending = '.c1/visual.pending.json';
const lock = '.c1-control.lock';
const account = ' TO `'+user+'`@`%`';
const grants = ['schema_migrations','catalog_items'].map(table =>
  'GRANT SELECT ON `'+database+'`.`'+table+'`'+account);

class VisualError extends Error {}
function check(ok, reason) {
  if (!ok) throw new VisualError('VISUAL_DB_'+reason);
}

// Only pending state may authorize repair. A completed reader is never recreated or re-granted.
async function setup(server, stage) {
  const { uuid, random, save } = server;
  const resume = existsSync(pending);
  const state = resume ? credentials(uuid,pending) : {uuid,reader:random(),session:random()};
  const hosts = server.setup("SELECT Host FROM mysql.user WHERE User='"+user+"';");
  check(!hosts || (resume && hosts==='%'), 'ACCOUNT_EXISTS');
  stage('reader');
  if (!resume) save(pending,JSON.stringify(state));
  if (!hosts) server.setup("CREATE USER '"+user+"'@'%' IDENTIFIED BY '"+state.reader+"';");
  // USAGE alone cannot open the database. Authenticate without a default schema first.
  const missing = await verify(server,state.reader,true);
  if (missing.length) server.setup(missing.join(';\n')+';');
  return state;
}

function credentials(uuid,path=file) {
  check(existsSync(path), 'SETUP_REQUIRED');
  const info = lstatSync(path);
  check(info.isFile() && info.nlink===1, 'STATE_INVALID');
  const state = JSON.parse(readFileSync(path,'utf8'));
  check(state.uuid===uuid && state.reader!==state.session &&
    [state.reader,state.session].every(value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value)), 'STATE_INVALID');
  return state;
}

async function verify({host,port,uuid,names,expected}, password, preparing=false) {
  const db = await mysql.createConnection({host,port,...(preparing?{}:{database}),user,password,connectTimeout:4000});
  const query = async sql => (await db.query({sql,timeout:5000}))[0];
  try {
    const [row] = await query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
    check(row?.db===(preparing?null:database) && row.usr===user+'@%' && row.uuid===uuid && row.v==='8.4.9', 'IDENTITY_INVALID');
    const actual = (await query('SHOW GRANTS')).map(r => Object.values(r)[0]);
    const required = ['GRANT USAGE ON *.*'+account, ...grants];
    if (preparing) {
      check(actual.includes(required[0]) && new Set(actual).size===actual.length &&
        actual.every(g => required.includes(g)), 'GRANTS_INVALID');
      return grants.filter(g => !actual.includes(g));
    }
    check(actual.length===required.length && required.every(g => actual.includes(g)), 'GRANTS_INVALID');
    const history = await query('SELECT version, migration_name, checksum FROM schema_migrations ORDER BY version');
    check(history.length===expected.length && history.every(({version,migration_name,checksum},i) =>
      checksum===expected[i] && migration_name===names[i].split('/')[1] &&
      version===migration_name.slice(0,3)), 'MIGRATIONS_INVALID');
    await query('SELECT 1 FROM catalog_items LIMIT 0');
  } finally { await db.end(); }
}

function environment({privateEnv,host,port,uuid}, {reader,session}) {
  return {...privateEnv, USERUAH_VISUAL:'1', USERUAH_K:'1', USERUAH_C2:'1', USERUAH_C2_UUID:uuid,
    NODE_ENV:'development', QA_NEXT_DIST_DIR:'.next', NEXT_TELEMETRY_DISABLED:'1',
    RBAC_ACTIVE:'true', ALLOW_HEADER_ACTOR_FALLBACK:'false', AUTH_SESSION_SECRET:session,
    PAYMENT_PERSISTENCE:'mysql', DATABASE_URL:'mysql://'+user+':'+reader+'@'+host+':'+port+'/'+database};
}

async function exclusive(operation) {
  const fd = openSync(lock,'wx',0o600);
  try { return await operation(); }
  finally { closeSync(fd); unlinkSync(lock); }
}

async function connect(action, branch, stage) {
  let server;
  try { server = visualHost(branch,action==='setup'); }
  catch { throw new VisualError('VISUAL_DB_HOST_INVALID'); }
  const { containerId, uuid, running } = server;
  let startedAt;
  const release = async () => {
    if (!startedAt) return false;
    try {
      const stopped = await server.stop(startedAt);
      startedAt = undefined;
      return stopped;
    } catch { throw new VisualError('VISUAL_DB_STOP_UNSAFE'); }
  };
  const stop = async () => {
    if (!startedAt) return false;
    try { return await exclusive(release); }
    catch { throw new VisualError('VISUAL_DB_STOP_UNSAFE'); }
  };
  if (!running && action==='status') return {env:null,started:false,containerId,uuid,stop};
  const create = action==='setup' && !existsSync(file);
  check(!create || stage,'SETUP_REQUIRED');
  let phase = 'STATE';
  try {
    const existing = create ? null : credentials(uuid);
    phase = 'START';
    if (!running) {
      if (create) stage('starting');
      const observedStart = await server.start();
      check(observedStart, 'START_UNCERTAIN');
      startedAt = observedStart;
    }
    phase = 'HEALTH';
    const observed = await server.ready();
    check(running || (startedAt && startedAt===observed), 'START_CONFLICT');
    phase = 'SETUP';
    const state = existing ?? await setup(server,stage);
    phase = 'READER';
    await verify(server,state.reader);
    if (create) {
      phase = 'SETUP';
      check(!existsSync(file), 'STATE_INVALID');
      renameSync(pending,file);
    }
    return {env:environment(server,state),started:!running,containerId,uuid,stop};
  } catch (error) {
    await release();
    if (error instanceof VisualError) throw error;
    throw new VisualError('VISUAL_DB_'+phase+'_FAILED');
  }
}

export async function visualDatabase(action, branch) {
  check(['start','status','setup'].includes(action), 'ACTION_INVALID');
  try {
    if (action==='status') {
      check(!existsSync(lock),'BUSY');
      return await connect(action,branch);
    }
    if (action==='setup' && !existsSync(file)) {
      let opened;
      try {
        return await withStorage('c1',false,async ({stage})=>{
          opened = await exclusive(() => connect(action,branch,stage));
          return opened;
        });
      } catch (error) {
        // Reconciliation may fail after connect succeeds. Stop only our own start.
        await opened?.stop();
        throw error;
      }
    }
    return await exclusive(() => connect(action, branch));
  }
  catch (error) {
    if (error instanceof VisualError) throw error;
    const storage = storageErrorCode(error);
    if (storage) throw Error(storage);
    throw new VisualError('VISUAL_DB_CHECK_FAILED');
  }
}
