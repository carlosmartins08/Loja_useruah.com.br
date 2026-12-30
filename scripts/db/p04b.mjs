// Local Windows pilot only. No connection to the C1 server, including during recovery.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, unlinkSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { compileFunction } from 'node:vm';
import { commonDirectory } from '../lib/storage-reservation.mjs';
import { authorizePilot, dedicatedCheckout, readApproval } from '../lib/storage-04b.mjs';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import mysql from 'mysql2/promise';
import ts from 'typescript';
import * as fixture from '../../lib/c2-catalog-fixture.mjs';
import { verifyC2Schema } from './d3-schema.mjs';
import { executeStatements, statementsFrom } from './mysql-migrate.mjs';
import { expected, names, image, privateEnv } from './c1.mjs';
import { provision, verifyApp, verifyIsolation } from './p04.mjs';

const host='127.0.0.1', port=33318, database='useruah_journey_disposable', orders='useruah_04a_disposable';
const root='.c1/04b', label='useruah.04b';
const secret=()=>randomBytes(32).toString('hex');
const digest=data=>createHash('sha256').update(data).digest('hex');
const save=(path,data)=>writeFileSync(path,data,{flag:'wx',mode:0o600});
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const exec=(file,args,input)=>execFileSync(file,args,{env:privateEnv,input,encoding:'utf8',windowsHide:true,timeout:90000,stdio:'pipe'}).trim();
const docker=(...args)=>exec('docker',['--context','desktop-linux',...args]);
function check(ok,msg){if(!ok)throw Error('04B_'+msg);}
function dir(p){check(!lstatSync(p).isSymbolicLink()&&realpathSync(p)===resolve(p),'PATH');}
let activeRun;
function guard(operation,run,scenario){
  check(import.meta.url===pathToFileURL(resolve('scripts/db/p04b.mjs')).href,'WORKTREE');
  const common=commonDirectory();
  return authorizePilot(readApproval(common),operation,run,{
    checkout:dedicatedCheckout(common),image,docker,scenario,activeRun,
    git:(...args)=>exec('git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args]),
  });
}
const revisionLabel='useruah.04b.revision';
const contexts=new WeakMap();
function prepareRoot(){
  if(!existsSync('.c1'))mkdirSync('.c1');
  dir('.c1');
  if(!existsSync(root))mkdirSync(root);
  dir(root);
  const sid=exec('whoami',['/user','/fo','csv','/nh']).match(/S-1-[\d-]+/)[0];
  exec('icacls',[root,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F']);
}
async function free(p){
  await new Promise((ok,fail)=>{
    const s=createServer();
    s.once('error',()=>fail(Error('04B_BUSY')));
    s.listen(p,host,()=>s.close(ok));
  });
}
function identify(run,revision){
  dir('.c1');dir(root);
  check(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run),'RUN');
  const path=root+'/'+run, name='useruah-04b-'+run;
  dir(path);
  const id=read(path+'/container.json');
  check(/^[a-f0-9]{64}$/.test(id),'ID');
  const c=JSON.parse(docker('container','inspect',id))[0];
  const v=JSON.parse(docker('volume','inspect',name))[0];
  const mounts=c.Mounts.filter(m=>m.Destination==='/var/lib/mysql');
  const bindings=c.HostConfig.PortBindings['3306/tcp'];
  check(revision && c.Config.Labels[revisionLabel]===revision && v.Labels?.[revisionLabel]===revision && c.Id===id && c.Image===image && c.Name==='/'+name && c.Config.Labels[label]===run &&
    v.Labels[label]===run && v.Driver==='local' && !Object.keys(v.Options??{}).length &&
    mounts.length===1 && mounts[0].Name===name && mounts[0].Type==='volume' &&
    bindings.length===1 && bindings[0].HostIp===host && bindings[0].HostPort===String(port) &&
    c.State.Running,'IDENTITY');
  const admin=sql=>exec('docker',['--context','desktop-linux','exec','-i',id,'sh','-c',
    'MYSQL_PWD="$(cat /run/secrets/pilot)" exec mysql --protocol=socket -uroot -BN'],sql+'\n');
  return {path,id,admin};
}
export function load(file,deps={}){
  const out={};
  const {outputText}=ts.transpileModule(readFileSync('lib/'+file+'.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  compileFunction(outputText,['exports','require'])(out,k=>{
    check(Object.hasOwn(deps,k),'IMPORT');return deps[k];
  });
  return out;
}
export function storeModule(){return load('p04-store');}
async function seed(db){
  const {makeC2Draft}=load('c2-catalog',{'node:util':await import('node:util'),
    '@/lib/c2-catalog-fixture.mjs':fixture,'@/lib/product-variant-resolution':{}});
  const {insertCatalogItemMysql}=load('catalog-item-store',{crypto:await import('node:crypto'),
    '@/lib/mysql-runtime':{},'@/lib/dev-store':{},'@/lib/product-artwork':{}});
  const now=new Date().toISOString();
  const draft=makeC2Draft(Date.now()+86400000);
  await insertCatalogItemMysql(db,{...draft,createdAt:now,updatedAt:now});
  const [result]=await db.execute("UPDATE catalog_items SET publication_status='published',published_at=UTC_TIMESTAMP(3),publication_reason='synthetic_04b' WHERE catalog_item_id=? AND publication_status='draft'",[draft.catalogItemId]);
  check(result.affectedRows===1,'PUBLISH');
}
async function start({run,labels,stage}){
  await free(port);
  check(!docker('ps','--filter','label='+label,'-q'),'BUDGET');
  const sql=names.map((f,i)=>{
    const data=readFileSync('infra/mysql/'+f,'utf8');
    check(digest(data)===expected[i],'SQL');return data.trim();
  });
  const revision=guard('new');
  const args=[...labels.args,'--label',revisionLabel+'='+revision];
  stage('local');
  prepareRoot();
  const name='useruah-04b-'+run,path=root+'/'+run;
  mkdirSync(path);
  console.log('04B run',run);
  save(path+'/root',secret());
  check(!docker('volume','ls','--format','{{.Name}}').split(/\r?\n/).includes(name),'VOLUME');
  stage('volume');
  docker('volume','create',...args,'--label',label+'='+run,name);
  const owned=JSON.parse(docker('volume','inspect',name))[0];
  check(owned.Labels?.[revisionLabel]===revision && owned.Labels?.[label]===run && owned.Driver==='local' && !Object.keys(owned.Options??{}).length,'VOLUME_OWNER');
  stage('container');
  const id=docker('run','-d','--pull=never',...args,'--name',name,'--label',label+'='+run,
    '-p',host+':'+port+':3306','--mount','type=volume,src='+name+',dst=/var/lib/mysql',
    '--mount','type=bind,src='+resolve(path,'root')+',dst=/run/secrets/pilot,readonly',
    '-e','MYSQL_ROOT_PASSWORD_FILE=/run/secrets/pilot',image,'--skip-log-bin','--mysqlx=OFF');
  save(path+'/container.json',JSON.stringify(id));
  stage('initialization');
  const {admin}=identify(run,revision);
  let identity;
  for(let i=0;i<75;i++){
    await wait(1000);
    try{ identity=admin('SELECT @@server_uuid,VERSION(),@@port,@@skip_networking;'); }catch{continue;}
    if(identity.endsWith('\t3306\t0'))break;
  }
  check(/^[a-f0-9-]{36}\t8\.4\.9\t3306\t0$/.test(identity??''),'START');
  const uuid=identity.split('\t')[0];
  console.log('04B server',uuid);
  const auditor=secret();
  save(path+'/audit',auditor);
  check(!admin("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'useruah%';"),'NOT_EMPTY');
  admin('CREATE DATABASE '+database+' CHARACTER SET utf8mb4;');
  await initializeEmpty(run,uuid,sql,revision);
}
async function initializeEmpty(run,uuid,sql,revision){
  const {admin,path}=identify(run,revision),writer=secret(),auditor=readFileSync(path+'/audit','utf8');
  check(admin('SELECT @@server_uuid;')===uuid && !admin('SHOW TABLES FROM '+database+';'),'EMPTY_REQUIRED');
  const migrationKey=secret();
  admin("CREATE USER 'pilot_schema'@'%' IDENTIFIED BY '"+migrationKey+"'; GRANT SELECT, CREATE, REFERENCES, INDEX, ALTER ON `useruah\\_journey\\_disposable`.* TO 'pilot_schema'@'%';");
  const schema=await connect('pilot_schema',migrationKey,uuid);
  try{for(const script of sql)await executeStatements(schema,statementsFrom(script));}
  finally{await schema.end();}
  admin("ALTER USER 'pilot_schema'@'%' ACCOUNT LOCK; USE "+database+";"+
    '\nCREATE TABLE schema_migrations (version VARCHAR(32) PRIMARY KEY,migration_name VARCHAR(255) NOT NULL,checksum CHAR(64) NOT NULL,applied_at DATETIME(3) NOT NULL);\n'+
    names.map((f,i)=>"INSERT INTO schema_migrations VALUES ('00"+(i+1)+"','"+f.split('/')[1]+"','"+expected[i]+"',UTC_TIMESTAMP(3));").join('\n')+
    "\nCREATE USER 'pilot_seed'@'%' IDENTIFIED BY '"+writer+"'; GRANT SELECT, INSERT, UPDATE ON "+database+".catalog_items TO 'pilot_seed'@'%';");
  provision({admin,uuid,random:secret,save,names,expected},path+'/app.json');
  verifyIsolation(admin);
  admin("USE "+database+"; START TRANSACTION; INSERT INTO artworks (artwork_id, author_id, status, source_asset, metadata_json, submitted_at, reviewed_at, review_reason, created_at, updated_at) VALUES ('art1','fixture-author','approved','/qa/fixture-black.svg','{\"synthetic\":true}',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),'synthetic_04b',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3));"+
    "INSERT INTO impact_reviews VALUES ('IMPACT-"+randomUUID()+"','supplier_catalog','CatalogItem','fixture-shirt','[]','approved','normal',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),'c2-fixture','c2-platform_admin',NULL,'synthetic_04b'); COMMIT;");
  const db=await connect('pilot_seed',writer,uuid);
  try{await seed(db);}finally{await db.end();}
  admin("ALTER USER 'pilot_seed'@'%' ACCOUNT LOCK; CREATE USER 'pilot_audit'@'%' IDENTIFIED BY '"+auditor+"';"+
    "GRANT SELECT ON `useruah\\_journey\\_disposable`.* TO 'pilot_audit'@'%';"+
    "GRANT SELECT ON `useruah\\_04a\\_disposable`.* TO 'pilot_audit'@'%';");
  mkdirSync(path+'/store/k-offers',{recursive:true});
  writeOffer(path,'base');
  await inspectRun(run,revision);
}
export function offer(path,scenario){
  const run=path.split('/').at(-1);
  const revision=guard('offer',run);
  check(identify(run,revision).path===path,'PATH');
  writeOffer(path,scenario);
}
function writeOffer(path,scenario){
  dir(path+'/store');dir(path+'/store/k-offers');
  check(['base','price','unavailable','expired'].includes(scenario),'OFFER');
  const offers=path+'/store/k-offers',lock=path+'/store/p04-offer.lock';
  save(lock,'');
  try{
    const index=readdirSync(offers).length+1,issuedAtMs=Date.now();
    save(offers+'/'+index+'.json',JSON.stringify({index,issuedAtMs,scenario,expiresAtMs:issuedAtMs+(scenario==='expired'?0:86400000)}));
  }finally{unlinkSync(lock);}
}
async function connect(user,password,uuid){
  const db=await mysql.createConnection({host,port,user,password,database,dateStrings:true,timezone:'Z',connectTimeout:4000});
  const [[r]]=await db.query('SELECT @@server_uuid uuid,VERSION() v,CURRENT_USER() account,DATABASE() db');
  if(r.uuid!==uuid||r.v!=='8.4.9'||r.account!==user+'@%'||r.db!==database){db.destroy();throw Error('04B_DESTINATION');}
  return db;
}
export async function audit(run){
  const revision=guard('audit',run);
  const {path,state,counts}=await inspectRun(run,revision);
  const proof=Object.freeze({path,counts});
  contexts.set(proof,{run,revision,state});
  return proof;
}
const tickets=new WeakSet();
export function consumeTicket(ticket){
  check(tickets.delete(ticket),'TRANSACTION');
}
export async function transactionProof(valid,proof,operation){
  const {prove}=await import('../qa/p04b-transaction.mjs');
  const record=contexts.get(proof);
  check(record && ['commit','rollback'].includes(operation),'TRANSACTION');
  const {run,revision,state}=record;
  check(guard(operation,run)===revision,'REVISION');
  const {path}=identify(run,revision);
  dir(path+'/store');dir(path+'/store/k-offers');
  const ticket={path,state,commit:operation==='commit',connection:()=>connect('useruah_04a_app',state.app,state.uuid)};
  tickets.add(ticket);
  return prove(valid,ticket);
}
async function inspectRun(run,revision){
  const {path,admin}=identify(run,revision);
  const state=read(path+'/app.json'),uuid=state.uuid;
  check(admin('SELECT @@server_uuid;')===uuid,'SERVER');
  const counts=await verifyApp({host,port,uuid},state);
  const db=await connect('pilot_audit',readFileSync(path+'/audit','utf8'),uuid);
  try{
    await verifyC2Schema(db);
    const [tables]=await db.query('SHOW TABLES');
    const all=tables.map(t=>Object.values(t)[0]);
    check(all.includes('payments')&&all.includes('production_jobs')&&all.every(t=>/^[a-z0-9_]+$/.test(t)),'TABLES');
    const [[r]]=await db.query('SELECT '+all.map(t=>'(SELECT COUNT(*) FROM '+t+') '+t).join(',')+','+
      Object.keys(counts).map(t=>'(SELECT COUNT(*) FROM '+orders+'.'+t+') pilot_'+t).join(','));
    check(all.every(t=>r[t]===(['catalog_items','artworks','impact_reviews'].includes(t)?1:t==='schema_migrations'?4:0))&&
      Object.keys(counts).every(t=>counts[t]===r['pilot_'+t]&&counts[t]<=1)&&counts.orders===counts.order_creation_idempotency,'COUNTS');
    console.log({run,uuid,counts,otherTablesEmpty:all.length-4});
    return {path,state,counts};
  }finally{await db.end();}
}

export async function launch(run,scenario){
  const revision=guard('launch',run,scenario);
  await free(3311);
  const {state,path}=await inspectRun(run,revision);
  dir(path+'/store');dir(path+'/store/k-offers');
  const env={...privateEnv,NODE_OPTIONS:'--require="./scripts/qa/p04b-egress.cjs"', NODE_ENV:'development', QA_NEXT_DIST_DIR:'.next-c2', NEXT_TELEMETRY_DISABLED:'1',
    USERUAH_C2:'1', USERUAH_C2_UUID:state.uuid, USERUAH_K:'1', USERUAH_04A:'1',USERUAH_04B:'1',USERUAH_04B_RUN:run,
    PAYMENT_PERSISTENCE:'mysql', AUTH_SESSION_SECRET:state.session, RBAC_ACTIVE:'true',ALLOW_HEADER_ACTOR_FALLBACK:'false',
    DATABASE_URL:'mysql://useruah_04a_app:'+state.app+'@'+host+':'+port+'/'+database};
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname',host,'--port','3311'],
    {env,windowsHide:true,stdio:['ignore','ignore','pipe']});
  activeRun=run;
  child.stderr.on('data',data=>{
    const code=data.toString().match(/04B_EGRESS_DENIED|P04B_[A-Z_]+|mysql_pool_[a-z_]+|p04_dependency_failure|EADDRINUSE|Module not found/);
    if(code)console.error(code[0]);
  });
  return {child,stop:async()=>{
    if(child.pid&&child.exitCode===null&&!child.signalCode)exec('taskkill.exe',['/PID',String(child.pid),'/T','/F']);
    await wait(1000);await free(3311);
  }};
}
async function main([action,run,...rest]){
  if(action==='new' && run===undefined && !rest.length){
    guard('new');
    const {withStorage}=await import('../lib/storage-reservation.mjs');
    return withStorage('04b',true,start);
  }
  check(run&&rest.length===0,'ACTION');
  if(action==='stop'){
    const revision=guard('stop',run);
    const {id}=identify(run,revision);
    return docker('stop',id);
  }
  if(action==='audit')return audit(run);
  throw Error('04B_ACTION');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv.slice(2)).catch(e=>{
  const known=/^(?:04B|P04)_[A-Z0-9_]{1,48}$/;
  console.error(storageErrorCode(e) ?? (known.test(e.message) ? e.message : '04B_CHECK_FAILED'));
  process.exitCode=1;
});
