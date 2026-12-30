import { execFileSync, spawn } from 'node:child_process';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, realpathSync, lstatSync, unlinkSync, openSync, closeSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { verifySchema } from './d3-schema.mjs';

const host = '127.0.0.1', port = 33316, database = 'useruah_d3_disposable';
const app = 'useruah_d3_app', migrator = 'useruah_d3_migrator';
const container = 'useruah_d3_mysql', volume = 'useruah_d3_mysql_data';
const image = 'sha256:1487abffa4fa011710f99e5ae2135537a5f894b7eb1380758b8915884df00e0c';
const compose = 'docker-compose.dev.yml';
const action = process.argv[2];
const root = realpathSync('.');
const random = () => randomBytes(32).toString('hex');
const read = p => readFileSync(p, 'utf8');
const save = (file, data) => writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
const check = (ok, why) => { if (!ok) throw new Error('D3: ' + why); };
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
function preflight() {
  check(lstatSync('.git').isFile() && ['infra/d3-isolated-mysql','fix/d3-mysql-runtime-recovery'].includes(exec('git',['branch','--show-current'])), 'use a worktree D3');
  check(!readdirSync('.').some(n => /^\.env($|\.)/i.test(n) && n !== '.env.example'), 'arquivo de ambiente indevido');
  check(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT && !process.env.DATABASE_URL &&
    !process.env.PAYMENT_PERSISTENCE && !['APP_ENV','NODE_ENV','APP_ENVIRONMENT','DEPLOY_ENV','VERCEL_ENV'].some(k=>
      /^(prod|production|hml|homolog|homologacao|staging|stage|preview)$/i.test(process.env[k]?.trim()??'')), 'remova configurações herdadas');
  check(docker('context','inspect','--format','{{.Endpoints.docker.Host}}').startsWith('npipe:////./pipe/'), 'Docker local obrigatório');
  check(sha(read(compose).replaceAll('\r\n','\n')) === 'c2b903da6d9086436998f9a520b6af641995ba8b0ec060a28a4925a3c899224b', 'Compose divergente');
  names.forEach((n,i) => check(sha(readFileSync('infra/mysql/'+n)) === expected[i], 'SQL divergente '+n));
}
function free(p) {
  return new Promise((ok,fail) => {
    const socket = createServer();
    socket.once('error', () => fail(new Error('D3: porta ocupada '+p)));
    socket.listen(p,host,()=>socket.close(ok));
  });
}
function loadState() {
  check(!lstatSync('.d3').isSymbolicLink() && realpathSync('.d3') === resolve('.d3'), 'diretório inválido');
  const state = JSON.parse(read('.d3/state.json'));
  check(state.root === root && [state.owner,state.app,state.migrator,read('.d3/root')].every(s=>/^[a-f0-9]{64}$/.test(s)), 'estado local incompatível');
  return state;
}
const inspect = (type,id) => JSON.parse(docker(type,'inspect',id))[0];
function identify(state) {
  const v = inspect('volume',volume);
  check(v.Name===volume && v.Driver==='local' && !Object.keys(v.Options??{}).length && v.Labels?.['useruah.d3']===state.owner, 'volume incorreto');
  const c = inspect('container',container);
  const labels=c.Config.Labels, bindings=c.HostConfig.PortBindings['3306/tcp'];
  check(!existsSync('.d3/container') || c.Id === read('.d3/container'),'identidade local divergente');
  check(c.Name==='/'+container && c.Image===image && labels['useruah.d3']===state.owner &&
    labels['com.docker.compose.project']==='useruah_d3' && labels['com.docker.compose.service']==='mysql' &&
    c.Config.Env.includes('MYSQL_DATABASE='+database) && c.Mounts.length===2 &&
    c.Mounts.some(m=>m.Name===volume && m.Type==='volume' && m.Destination==='/var/lib/mysql') &&
    c.Mounts.some(m=>m.Destination==='/run/secrets/d3_root' && !m.RW) &&
    Object.keys(c.HostConfig.PortBindings).length===1 && bindings?.length===1 &&
    bindings[0].HostIp===host && bindings[0].HostPort===String(port), 'destino divergente');
  check(docker('ps','-a','--filter','volume='+volume,'--format','{{.Names}}')===container,'volume compartilhado');
  return c;
}
async function provision(storage) {
  await free(port); await free(3310);
  check(!docker('ps','-a','--format','{{.Names}}').split(/\r?\n/).includes(container) &&
    !docker('volume','ls','-q').split(/\r?\n/).includes(volume) &&
    !docker('network','ls','--format','{{.Name}}').split(/\r?\n/).includes('useruah_d3_isolated') &&
    !docker('ps','-aq','--filter','label=com.docker.compose.project=useruah_d3'), 'colisão de recursos');
  storage.stage('local');
  mkdirSync('.d3',{mode:0o700});
  const sid = exec('whoami',['/user','/fo','csv','/nh']).match(/S-1-[\d-]+/)[0];
  exec('icacls',['.d3','/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F']);
  save('.d3/root',random());
  const owner=random();
  save('.d3/state.json',JSON.stringify({owner,root,app:random(),migrator:random()}));
  storage.stage('volume');
  docker('volume','create',...storage.labels.args,'--label','useruah.d3='+owner,volume);
  check(inspect('volume',volume).Labels?.['useruah.d3']===owner,'volume sem identificação');
  storage.stage('container');
  exec('docker',['compose','--project-name','useruah_d3','-f',compose,'create','--no-recreate','mysql'],{...privateEnv,...storage.labels.compose,D3_OWNER:owner});
  save('.d3/container',identify({owner}).Id);
}
function admin(id,sql) {
  return exec('docker',['exec','-i',id,'sh','-c','MYSQL_PWD="$(cat /run/secrets/d3_root)" exec mysql --protocol=socket -uroot -BN useruah_d3_disposable'], privateEnv,sql+'\n');
}
function environment(state,user) {
  const key=user===app?state.app:state.migrator;
  return {...privateEnv, USERUAH_D3:'1',USERUAH_D3_UUID:read('.d3/uuid'),NEXT_TELEMETRY_DISABLED:'1',
    PAYMENT_PERSISTENCE:'mysql', DATABASE_URL:'mysql://'+user+':'+key+'@'+host+':'+port+'/'+database,
    APP_ENV:'local_controlled',TMP:resolve('.d3/tmp'),TEMP:resolve('.d3/tmp')};
}
async function connection(state,user) {
  const db=await mysql.createConnection({host,port,database,user,password:user===app?state.app:state.migrator,connectTimeout:4000});
  try {
    const [[row]]=await db.query("SELECT DATABASE() db, CURRENT_USER() usr, @@server_uuid uuid, VERSION() v");
    check(row.db===database && row.usr===user+'@%' && row.uuid===read('.d3/uuid') && row.v==='8.4.9','conexão divergente');
    return db;
  } catch(err){await db.end();throw err;}
}
async function prepare(state,c) {
  const info=admin(c.Id,'SELECT DATABASE(), CURRENT_USER(), VERSION(), @@server_uuid;').split('\t');
  check(info[0]===database && info[1]==='root@localhost' && info[2]==='8.4.9' && /^[a-f0-9-]{36}$/.test(info[3]),'servidor inesperado');
  if(!existsSync('.d3/uuid'))save('.d3/uuid',info[3]);
  check(read('.d3/uuid')===info[3],'UUID divergente');
  if(!existsSync('.d3/accounts')) {
    check(!admin(c.Id,'SHOW TABLES;'),'banco não vazio');
    admin(c.Id,[
      "CREATE USER IF NOT EXISTS '"+app+"'@'%' IDENTIFIED BY '"+state.app+"';",
      "CREATE USER IF NOT EXISTS '"+migrator+"'@'%' IDENTIFIED BY '"+state.migrator+"';",
      "GRANT SELECT ON `useruah\\_d3\\_disposable`.* TO '"+app+"'@'%';",
      "GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, INDEX, REFERENCES ON `useruah\\_d3\\_disposable`.* TO '"+migrator+"'@'%';",
    ].join('\n'));
    save('.d3/accounts','1');
  }
  const env=environment(state,migrator);
  const plan=JSON.parse(exec(process.execPath,['scripts/db/mysql-migrate.mjs','--plan'],env));
  check(plan.migrations.length===4 && plan.migrations.every((m,i)=>m.checksum===expected[i]),'plano divergente');
  console.log('Migrando D3',info[3]);
  const result=JSON.parse(exec(process.execPath,['scripts/db/mysql-migrate.mjs'],env));
  check(result.status==='PASS' && result.total===4,'migrações incompletas');
  console.log('Versões aplicadas nesta execução',result.applied);
}
async function verify(state) {
  const db=await connection(state,app);
  try {
    const [grants]=await db.query('SHOW GRANTS');
    const permissions=grants.map(row=>String(Object.values(row)[0]));
    check(permissions.length===2 && permissions.every(s=>/^GRANT (USAGE|SELECT) ON /.test(s) && !s.includes('GRANT OPTION')), 'permissões da aplicação');
    const proof=await verifySchema(db);
    exec(process.execPath,['scripts/release/mysql-persistence-readiness.mjs'],environment(state,app));
    console.log(JSON.stringify({...proof,uuid:read('.d3/uuid'),appGrants:permissions}));
  } finally {await db.end();}
}
async function healthy(c) {
  for(let i=0;i<65;i++){
    const status=inspect('container',c.Id).State;
    check(status.Running,'contêiner interrompido');
    if(status.Health?.Status==='healthy')return;
    await wait(1200);
  }
  throw new Error('D3: healthcheck expirou');
}
function active() {
  if(!existsSync('.d3/server.json'))return null;
  const state=JSON.parse(read('.d3/server.json'));
  try {process.kill(state.pid,0);return state;} catch(e){if(e.code!=='ESRCH')throw e;return null;}
}
async function stopApp(){
  const server=active();
  if(!server)return;
  writeFileSync('.d3/stop',server.id);
  for(let i=0;i<50;i++){await wait(300); if(!active())return;}
  throw new Error('D3: confirme o processo da aplicação');
}
async function launch(state){
  if(!active()){
    await free(3310);
    const log=openSync('.d3/next.log','a');
    const child=spawn(process.execPath,['scripts/db/d3-next.mjs'],{env:environment(state,app),detached:true,windowsHide:true,stdio:['ignore',log,log]});
    closeSync(log);child.unref();
    for(let i=0;i<90;i++){
      await wait(500);
      if(active()?.pid===child.pid)break;
      check(child.exitCode===null,'falha no Next');
    }
    check(active()?.pid===child.pid,'início do Next expirou');
  }
  console.log('http://127.0.0.1:3310 PID',active().pid);
}
async function control(storage){
  check(['up','status','app','restart','stop','db-stop','db-start','app-stop'].includes(action),'ação inválida');

  if(!existsSync('.d3')){
    check(action==='up','prepare com d3:up');
    await provision(storage);
  }
  const state=loadState();
  const c=identify(state);
  storage?.stage('initialization');
  if(['stop','restart','app-stop'].includes(action))await stopApp();
  if(action==='app-stop')return;
  if(['stop','db-stop','restart'].includes(action)){
    if(c.State.Running)docker('stop','--time','30',c.Id);
    console.log('MySQL D3 parado');
    if(action!=='restart')return;
  }
  if(!c.State.Running || action==='restart'){
    check(['up','db-start','restart'].includes(action),'MySQL D3 parado');
    await free(port);
    docker('start',c.Id);
  }
  await healthy(c);
  check(identify(state).Id===c.Id,'contêiner substituído');
  if(action!=='status')mkdirSync('.d3/tmp',{recursive:true});
  if(action==='up' && !active()){
    await prepare(state,c);
  }
  await verify(state);
  if(action==='app'||action==='restart')await launch(state);
  if(action==='status')console.log('Next PID',active()?.pid??'parado');
}
async function run(){
  preflight();
  if(action==='status') {
    check(!existsSync('.d3-control.lock'),'operação em andamento');
    return control();
  }
  const name='.d3-control.lock';
  const lock=openSync(name,'wx',0o600);
  try {
    if (['up','restart'].includes(action)) {
      const {withStorage}=await import('../lib/storage-reservation.mjs');
      await withStorage('d3', !existsSync('.d3'), control);
    } else await control();
  }
  finally {closeSync(lock);unlinkSync(name);}
}
run().catch(e=>{
  process.exitCode=1;
  const storage = storageErrorCode(e);
  if (storage) return console.error(storage);
  console.error(e.message.startsWith('D3: ') || /^d3_[a-z_]+(:[a-z0-9_]+)?$/.test(e.message)?e.message:'D3: falha '+(e.code??e.status??'interna')+' em '+(e.stack?.split('\n').find(s=>s.includes('d3.mjs:'))?.match(/d3\.mjs:\d+/)?.[0]??action));
});
