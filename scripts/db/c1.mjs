import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, realpathSync, lstatSync, unlinkSync, openSync, closeSync } from 'node:fs';
import { createServer } from 'node:net';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { verifyC1Schema } from './d3-schema.mjs';

const host = '127.0.0.1', port = 33317, database = 'useruah_c1_disposable';
const reader = 'useruah_c1_reader', writer = 'useruah_c1_writer', migrator = 'useruah_c1_migrator';
const container = 'useruah_c1_mysql', volume = 'useruah_c1_mysql_data';
const image = 'sha256:1487abffa4fa011710f99e5ae2135537a5f894b7eb1380758b8915884df00e0c';
const compose = 'docker-compose.c1.yml';
const action = process.argv[2];
const root = realpathSync('.');
const random = () => randomBytes(32).toString('hex');
const read = p => readFileSync(p, 'utf8');
const save = (file, data) => writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
const check = (ok, why) => { if (!ok) throw new Error('C1: ' + why); };
const privateEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(path|systemroot|windir|comspec|pathext|userprofile|home|appdata|localappdata|programfiles|programfiles\(x86\)|temp|tmp|username|userdomain|os|processor_architecture|number_of_processors)$/i.test(key)));
function exec(binary, args, env = privateEnv, input) {
  return execFileSync(binary, args, { env, input, windowsHide: true, encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'], timeout: 90000 }).trim();
}
const docker = (...args) => exec('docker', args);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const expected = [
  '8b2b396be06a08eef9cb01f0fd57188762b065cf3950c723e60cd9d657d25b3a',
  '080fb7b75ff7b28079cd1f8a760899a0329326badc69d916b337318c04e5cf07',
  '98810949fba840453aa3850e4873f9bc82963630fa63c1f1475e30a70b8326c1',
  'aa798d9ff0fd530c3527551fcce00c1c30b5869b196bbd62a5e402dd93613eab',
];
const names = ['init/001_payments.sql','migrations/002_distribution_authority.sql',
  'migrations/003_order_creation_idempotency.sql','migrations/004_payment_approved_outbox.sql'];
export { image, names, expected, privateEnv };
function preflight(branch = 'feat/c1-isolated-synthetic-catalog') {
  check(lstatSync('.git').isFile() && exec('git',['branch','--show-current']) === branch, 'use a worktree C1');
  check(!readdirSync('.').some(n => /^\.env($|\.)/i.test(n) && n !== '.env.example'), 'arquivo de ambiente indevido');
  check(!['USERUAH_04A','USERUAH_C2','USERUAH_C2_UUID','USERUAH_D3','USERUAH_D3_UUID','USERUAH_C1','USERUAH_C1_UUID','C1_READER_URL','C1_WRITER_URL'].some(k => process.env[k]) &&
    !process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT && !process.env.DATABASE_URL &&
    !process.env.PAYMENT_PERSISTENCE && !['APP_ENV','NODE_ENV','APP_ENVIRONMENT','DEPLOY_ENV','VERCEL_ENV'].some(k=>
      /^(prod|production|hml|homolog|homologacao|staging|stage|preview)$/i.test(process.env[k]?.trim()??'')), 'remova configurações herdadas');
  check(docker('context','inspect','--format','{{.Endpoints.docker.Host}}').startsWith('npipe:////./pipe/'), 'Docker local obrigatório');
  check(sha(read(compose).replaceAll('\r\n','\n')) === '80190346520ea2ec4d7912a417490feb5f45dfd9580dcef27c6938605b63dbec', 'Compose divergente');
  names.forEach((n,i) => check(sha(readFileSync('infra/mysql/'+n)) === expected[i], 'SQL divergente '+n));
}
function free(p) {
  return new Promise((ok,fail) => {
    const socket = createServer();
    socket.once('error', () => fail(new Error('C1: porta ocupada '+p)));
    socket.listen(p,host,()=>socket.close(ok));
  });
}
function loadState() {
  check(!lstatSync('.c1').isSymbolicLink() && realpathSync('.c1') === resolve('.c1'), 'diretório inválido');
  for (const name of readdirSync('.c1')) {
    const file = lstatSync(resolve('.c1',name));
    check(file.isFile() && file.nlink === 1,'arquivo privado inválido');
  }
  const state = JSON.parse(read('.c1/state.json'));
  check(state.root === root && [state.owner,state.reader,state.writer,state.migrator,read('.c1/root')].every(s=>/^[a-f0-9]{64}$/.test(s)), 'estado local incompatível');
  return state;
}
const inspect = (type,id) => JSON.parse(docker(type,'inspect',id))[0];
function identify(state) {
  const v = inspect('volume',volume);
  check(v.Name===volume && v.Driver==='local' && !Object.keys(v.Options??{}).length && v.Labels?.['useruah.c1']===state.owner, 'volume incorreto');
  const c = inspect('container',container);
  const labels=c.Config.Labels, bindings=c.HostConfig.PortBindings['3306/tcp'];
  check(c.Name==='/'+container && c.Image===image && labels['useruah.c1']===state.owner &&
    labels['com.docker.compose.project']==='useruah_c1' && labels['com.docker.compose.service']==='mysql' &&
    c.Config.Env.includes('MYSQL_DATABASE='+database) && c.Mounts.length===2 &&
    c.Mounts.some(m=>m.Name===volume && m.Type==='volume' && m.Destination==='/var/lib/mysql') &&
    c.Mounts.some(m=>m.Destination==='/run/secrets/c1_root' && !m.RW) &&
    Object.keys(c.HostConfig.PortBindings).length===1 && bindings?.length===1 &&
    bindings[0].HostIp===host && bindings[0].HostPort===String(port), 'destino divergente');
  check(docker('ps','-a','--filter','volume='+volume,'--format','{{.Names}}')===container,'volume compartilhado');
  check(c.Id===read('.c1/container') && c.HostConfig.NetworkMode==='useruah_c1_isolated' &&
    (!c.State.Running || (Object.keys(c.NetworkSettings.Networks).length===1 && c.NetworkSettings.Networks.useruah_c1_isolated)) &&
    c.Config.Env.includes('MYSQL_ROOT_HOST=localhost') &&
    c.Config.Env.includes('MYSQL_ROOT_PASSWORD_FILE=/run/secrets/c1_root'), 'identidade divergente');
  const network = inspect('network','useruah_c1_isolated');
  check(network.Labels?.['com.docker.compose.project']==='useruah_c1' &&
    network.Driver==='bridge' && Object.keys(network.Containers??{}).every(id=>id===c.Id),'rede compartilhada');
  return c;
}
async function provision(storage) {
  await free(port);
  check(!docker('ps','-a','--format','{{.Names}}').split(/\r?\n/).includes(container) &&
    !docker('volume','ls','-q').split(/\r?\n/).includes(volume) &&
    !docker('network','ls','--format','{{.Name}}').split(/\r?\n/).includes('useruah_c1_isolated') &&
    !docker('ps','-aq','--filter','label=com.docker.compose.project=useruah_c1'), 'colisão de recursos');
  storage.stage('local');
  mkdirSync('.c1',{mode:0o700});
  const sid = exec('whoami',['/user','/fo','csv','/nh']).match(/S-1-[\d-]+/)[0];
  exec('icacls',['.c1','/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F']);
  save('.c1/root',random());
  const owner=random();
  save('.c1/state.json',JSON.stringify({owner,root,reader:random(),writer:random(),migrator:random()}));
  storage.stage('volume');
  docker('volume','create',...storage.labels.args,'--label','useruah.c1='+owner,volume);
  check(inspect('volume',volume).Labels?.['useruah.c1']===owner,'volume sem identificação');
}
async function createContainer(state,storage) {
  const {owner}=state;
  await free(port);
  const v=inspect('volume',volume);
  check(v.Driver==='local' && !Object.keys(v.Options??{}).length && v.Labels?.['useruah.c1']===owner &&
    !docker('ps','-aq','--filter','volume='+volume) &&
    !docker('ps','-aq','--filter','label=com.docker.compose.project=useruah_c1') &&
    !docker('ps','-a','--format','{{.Names}}').split(/\r?\n/).includes(container), 'reserva C1 divergente');
  storage.stage('container');
  exec('docker',['compose','--project-name','useruah_c1','-f',compose,'create','--no-recreate','mysql'],{...privateEnv,...storage.labels.compose,C1_OWNER:owner});
  const c = inspect('container',container);
  check(c.Config.Labels['useruah.c1']===owner,'contêiner sem identificação');
  save('.c1/container',c.Id);
}
function admin(id,sql) {
  return exec('docker',['exec','-i',id,'sh','-c','MYSQL_PWD="$(cat /run/secrets/c1_root)" exec mysql --protocol=socket -uroot -BN useruah_c1_disposable'], privateEnv,sql+'\n');
}

const grants = {
  reader: 'SELECT ON `useruah\\_c1\\_disposable`.*',
  writer: 'SELECT, INSERT ON `useruah_c1_disposable`.`catalog_items`',
  migrator: 'SELECT, INSERT, UPDATE, CREATE, REFERENCES, INDEX, ALTER ON `useruah\\_c1\\_disposable`.*',
};
const users = { reader, writer, migrator };
function createAccount(id,state,role) {
  const account = "'" + users[role] + "'@'%'";
  admin(id, "CREATE USER " + account + " IDENTIFIED BY '" + state[role] + "';\n" +
    'GRANT ' + grants[role] + ' TO ' + account + ';');
}
function url(state,role) {
  return 'mysql://' + users[role] + ':' + state[role] + '@' + host + ':' + port + '/' + database;
}
function environment() {
  return {...privateEnv, USERUAH_C1:'1', USERUAH_C1_UUID:read('.c1/uuid')};
}
async function validateRole(state,role) {
  const user = users[role];
  const db = await mysql.createConnection({host,port,database,user,password:state[role],connectTimeout:4000,dateStrings:true,timezone:'Z'});
  try {
    const [[row]] = await db.query('SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v');
    check(row.db===database && row.usr===user+'@%' && row.uuid===read('.c1/uuid') && row.v==='8.4.9','conexão divergente');
    const [rows] = await db.query('SHOW GRANTS');
    const permissions = rows.map(r=>Object.values(r)[0]);
    const account = ' TO `' + user + '`@`%`';
    const [privileges,scope] = grants[role].split(' ON ');
    const suffix = ' ON '+scope+account;
    const grant = permissions.find(p=>p.startsWith('GRANT ') && p.endsWith(suffix));
    check(permissions.length===2 && permissions.includes('GRANT USAGE ON *.*'+account) &&
      grant?.slice(6,-suffix.length).split(', ').sort().join(',')===privileges.split(', ').sort().join(','),
      'permissões divergentes para '+role);
    return role==='reader' ? {permissions,proof:await verifyC1Schema(db)} : {permissions};
  } finally {await db.end();}
}
function identity(id,initial) {
  const [db,user,version,uuid] = admin(id,'SELECT DATABASE(), CURRENT_USER(), VERSION(), @@server_uuid;').split('\t');
  check(db===database && user==='root@localhost' && version==='8.4.9' &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uuid),'servidor inesperado');
  if(initial) {
    check(!admin(id,'SHOW TABLES;'),'banco não vazio');
    save('.c1/uuid',uuid);
  }
  check(uuid===read('.c1/uuid'),'UUID divergente');
}
async function prepare(state,id) {
  if(!existsSync('.c1/migration')) {
    check(!admin(id,'SHOW TABLES;'),'banco não vazio');
    createAccount(id,state,'migrator');
    save('.c1/migration','1');
  }
  await validateRole(state,'migrator');
  const env = {...environment(), PAYMENT_PERSISTENCE:'mysql', DATABASE_URL:url(state,'migrator')};
  const plan = JSON.parse(exec(process.execPath,['scripts/db/mysql-migrate.mjs','--plan'],env));
  check(plan.migrations.length===4 && plan.migrations.every((m,i)=>m.checksum===expected[i] &&
    names[i].endsWith('/'+m.name)),'plano divergente');
  const result = JSON.parse(exec(process.execPath,['scripts/db/mysql-migrate.mjs'],env));
  check(result.status==='PASS' && result.total===4,'migrações incompletas');
  console.log('Versões aplicadas nesta execução',result.applied);
  for(const role of ['reader','writer']) {
    if(!existsSync('.c1/'+role)) {
      createAccount(id,state,role);
      save('.c1/'+role,'1');
    }
  }
  save('.c1/ready','1');
}
async function verify(state) {
  check(read('.c1/ready')==='1','preparação incompleta');
  const {proof,permissions:readerGrants} = await validateRole(state,'reader');
  const {permissions:writerGrants} = await validateRole(state,'writer');
  const {permissions:migratorGrants} = await validateRole(state,'migrator');
  return {...proof,uuid:read('.c1/uuid'),container,volume,host,port,readerGrants,writerGrants,migratorGrants};
}
async function healthy(c) {
  for(let i=0;i<65;i++){
    const status=inspect('container',c.Id).State;
    check(status.Running,'contêiner interrompido');
    if(status.Health?.Status==='healthy')return;
    await wait(1200);
  }
  throw new Error('C1: healthcheck expirou');
}

async function control(storage) {
  const initial = !existsSync('.c1');
  if(initial) {
    check(action==='up','prepare com c1:up');
    await provision(storage);
  }
  const state = loadState();
  if(action==='up' && !existsSync('.c1/container') && !existsSync('.c1/uuid')) await createContainer(state,storage);
  const c = identify(state);
  storage?.stage('initialization');
  if(!c.State.Running) {
    check(action==='up','MySQL C1 parado');
    await free(port);
    docker('start',c.Id);
  }
  await healthy(c);
  identify(state);
  identity(c.Id,action==='up' && !existsSync('.c1/uuid'));
  if(action==='up' && !existsSync('.c1/ready')) await prepare(state,c.Id);
  let proof = await verify(state);
  if(action==='restart') {
    docker('restart','--time','30',c.Id);
    await healthy(c);
    identify(state);
    identity(c.Id,false);
    const after = await verify(state);
    check(JSON.stringify(after.counts)===JSON.stringify(proof.counts),'contagens divergentes após reinício');
    proof = after;
  }
  if(['seed','verify','stress'].includes(action)) {
    const env = {...environment(), C1_READER_URL:url(state,'reader'), ...(action==='verify'?{}:{C1_WRITER_URL:url(state,'writer')})};
    const report = exec(process.execPath,['scripts/qa/qa-c1.mjs',action],env);
    identify(state);
    proof = await verify(state);
    console.log(report);
  }
  console.log(JSON.stringify(proof));
}
async function run() {
  check(process.argv.length===3 && ['up','status','restart','verify','seed','stress'].includes(action),'ação inválida');
  preflight();
  if(action==='status') {
    check(!existsSync('.c1-control.lock'),'operação em andamento');
    return control();
  }
  const name = '.c1-control.lock';
  const lock = openSync(name,'wx',0o600);
  try {
    if ((action==='up' && !existsSync('.c1/ready')) || ['restart','seed','stress'].includes(action)) {
      const {withStorage}=await import('../lib/storage-reservation.mjs');
      await withStorage('c1', !existsSync('.c1'), control);
    } else await control();
  }
  finally {closeSync(lock);unlinkSync(name);}
}

// A closing reader or a health probe may briefly retain a TCP socket.
export async function waitForIdle(snapshot, sleep=wait) {
  for (let attempt=0; attempt<4; attempt++) {
    const sockets = snapshot();
    check(sockets.includes('local_address'), 'estado TCP indisponivel');
    const busy = sockets.split(/\r?\n/).some(line => {
      const [,local,,status] = line.trim().split(/\s+/);
      return /:(0CEA|8124)$/i.test(local) && !['0A','06'].includes(status);
    });
    if (!busy) return;
    if (attempt<3) await sleep(350);
  }
  throw new Error('C1: clientes ativos');
}

// A successful start alone does not prove which instance we may stop.
export function observedVisualStart(start, snapshot) {
  try {
    start();
    const state = snapshot();
    return state.Running === true && typeof state.StartedAt === 'string' && Date.parse(state.StartedAt) > 0
      ? state.StartedAt : null;
  } catch {
    return null;
  }
}

// Visual mode needs only the existing host's public identity. Keep root and C1 credentials out of this path.
export function visualHost(branch, allowSetup=false) {
  check(typeof branch === 'string' && branch.length > 0, 'branch');
  preflight(branch);
  check(!lstatSync('.c1').isSymbolicLink() && realpathSync('.c1') === resolve('.c1'), 'estado C1');
  for (const name of ['state.json','container','uuid','ready','visual.json']) {
    if (name==='visual.json' && !existsSync('.c1/'+name)) continue;
    const file = lstatSync('.c1/'+name);
    check(file.isFile() && file.nlink === 1, 'arquivo privado');
  }
  const {owner,root:directory} = JSON.parse(read('.c1/state.json'));
  const uuid = read('.c1/uuid');
  check(directory === root && read('.c1/ready') === '1' && /^[a-f0-9]{64}$/.test(owner) &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uuid), 'estado C1');
  const current = () => identify({owner});
  const c = current();
  check(/^[a-f0-9]{64}$/.test(c.Id) && ['running','exited'].includes(c.State.Status), 'container C1');
  const same = () => {
    const next = current();
    check(next.Id === c.Id && read('.c1/uuid') === uuid, 'identidade C1');
    return next.State;
  };
  return {
    host, port, uuid, containerId:c.Id, running:c.State.Running, privateEnv, names, expected, random, save,
    async start() {
      await free(port);
      check(!same().Running, 'inicio concorrente');
      return observedVisualStart(()=>docker('start',c.Id), same);
    },
    async ready() {
      await healthy(c);
      const state = same();
      check(state.Running && state.Health?.Status==='healthy', 'healthcheck C1');
      return state.StartedAt;
    },
    setup(sql) {
      check(allowSetup && same().Running, 'setup');
      identity(c.Id,false);
      return admin(c.Id,sql);
    },
    async stop(startedAt) {
      const state = same();
      if (!state.Running) return false;
      check(startedAt && startedAt === state.StartedAt, 'reinicio externo');
      // The isolated network admits only C1. Check both IP families, including MySQL X.
      await waitForIdle(() => {
        check(same().StartedAt === startedAt, 'reinicio externo');
        return docker('exec',c.Id,'sh','-ec',
          'cat /proc/net/tcp; if [ -e /proc/net/tcp6 ]; then cat /proc/net/tcp6; fi');
      });
      check(same().StartedAt === startedAt, 'reinicio externo');
      docker('stop','--time','30',c.Id);
      check(!same().Running, 'falha ao parar');
      return true;
    },
  };
}

// Reuse the attested local instance without allowing C1 lifecycle or seed actions on C2.
export async function verifiedC2Host(cart = false, p04 = false) {
  preflight(p04 ? 'feat/04a-isolated-experimental-order' : cart ? 'feat/k1-k2-experimental-cart' : 'feat/c2-experimental-storefront');
  const state = loadState();
  const c = identify(state);
  check(c.State.Running && c.State.Health?.Status === 'healthy', 'MySQL C1 indisponivel');
  identity(c.Id, false);
  const proof = await verify(state);
  return { host, port, uuid: proof.uuid, c1Counts: proof.counts, privateEnv, expected, names,
    admin: sql => admin(c.Id, sql), exec, random, save };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch(e=>{
  if (/^c1_check_failed [A-Z_0-9a-z]+ qa-c1.mjs:\d+$/.test(e.stderr?.trim())) console.error(e.stderr.trim());
  if (e.stderr && e.message.startsWith('Command failed: docker compose ')) {
    console.error(String(e.stderr).replace(/[a-f0-9]{32,}/gi,'[redacted]').slice(-450));
  }
  const line = e.stack?.match(/c1\.mjs:\d+/)?.[0] ?? 'controle';
  if(/^STORAGE_[A-Z_]+$/.test(e.message))console.error(e.message);
  console.error(e.message.startsWith('C1: ') || /^c1_[a-z_]+(:[a-z0-9_]+)?$/.test(e.message)
    ? e.message : 'C1: falha '+(e.code??e.status??'interna')+' em '+line);
  process.exitCode=1;
});
