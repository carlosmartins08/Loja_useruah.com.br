import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { observedVisualStart, waitForIdle } from '../scripts/db/c1.mjs';
import { storageErrorCode } from '../scripts/lib/storage-errors.mjs';

function compile(file) {
  const code = ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'), {
    compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, esModuleInterop:true },
  }).outputText;
  return compileFunction(code,['exports','require','process']);
}
const loadVisual = compile('../scripts/db/visual.mjs');
const loadRuntime = compile('../lib/mysql-runtime.ts');
const uuid = '12345678-1234-1234-1234-123456789abc';
const db = 'useruah_journey_disposable';
const user = 'useruah_visual_reader';
const reader = 'a'.repeat(64), session = 'b'.repeat(64);
const branch = 'fixture';

function fixture(running=false) {
  const state = {
    stored:{reader,session,uuid}, starts:0, stops:0, admin:[], busy:false,
    identity:{uuid, db, usr:user+'@%', v:'8.4.9'},
    history:[{version:'001',migration_name:'001_fixture.sql',checksum:'hash'}],
    grants:['USAGE ON *.*', ...['schema_migrations','catalog_items'].map(table =>
      'SELECT ON `'+db+'`.`'+table+'`')].map(scope => ({g:'GRANT '+scope+' TO `'+user+'`@`%`'})),
  };
  const secrets = [reader,session];
  const server = {
    running, host:'127.0.0.1', port:33317, uuid, containerId:'c'.repeat(64), privateEnv:{},
    names:['init/001_fixture.sql'], expected:['hash'],
    random:()=>secrets.shift(), save:(path,json)=>{ assert.equal(path,'.c1/visual.pending.json'); state.pending=JSON.parse(json); },
    setup(sql) {
      state.admin.push(sql);
      if (sql.startsWith('SELECT Host')) return state.hosts ?? '';
      if (sql.startsWith('CREATE USER')) { state.hosts='%'; state.grants.length=1; }
      if (sql.startsWith('GRANT')) {
        for (const g of sql.slice(0,-1).split(';\n')) {
          state.grants.push({g});
          if (state.interrupt) throw Error('sensitive');
        }
      }
      return '';
    },
    start() { state.starts++; return 'instance'; },
    ready() { return 'instance'; },
    stop(at) {
      assert.equal(at,'instance');
      if (state.busy) throw Error('sensitive');
      state.stops++;
      return true;
    },
  };
  const mocks = {
    'node:fs':{openSync(){},closeSync(){},unlinkSync(){},
      lstatSync:()=>({isFile:()=>true,nlink:1}),
      renameSync(from,to) {
        assert.equal(from,'.c1/visual.pending.json');
        assert.equal(to,'.c1/visual.json');
        state.stored=state.pending;
        delete state.pending;
      },
      existsSync:path=>path!=='.c1-control.lock' && !!(path.endsWith('pending.json')?state.pending:state.stored),
      readFileSync:path=>JSON.stringify(path.endsWith('pending.json')?state.pending:state.stored)},
    '../lib/storage-errors.mjs':{storageErrorCode},
    '../lib/storage-reservation.mjs':{async withStorage(purpose,create,operation){
      if(state.refusal) throw Object.assign(Error(state.refusal),{stderr:'private'});
      assert.equal(purpose,'c1');
      assert.equal(create,false);
      const result=await operation({stage:phase=>{state.phase=phase;}});
      if(state.failedReconciliation) throw Error('STORAGE_RECONCILE');
      return result;
    }},
    './c1.mjs':{visualHost(actual){ assert.equal(actual,branch); return server; }},
    'mysql2/promise':{createConnection(options){
      assert.equal(options.user,user);
      assert.equal(options.password,reader);
      return {
        query({sql}) {
          if (sql.includes('@@server_uuid')) return [[{...state.identity,db:options.database??null}]];
          if (sql==='SHOW GRANTS') return [state.grants];
          if (sql.includes('FROM schema_migrations')) return [state.history];
          if (sql==='SELECT 1 FROM catalog_items LIMIT 0') return [[]];
          throw Error('unexpected SQL');
        }, end(){},
      };
    }},
  };
  const mod = {};
  loadVisual(mod,key=>mocks[key],{env:{}});
  return {state, server, run:action=>mod.visualDatabase(action,branch)};
}

test('status never starts C1 and start requires a provisioned reader before starting',async()=>{
  const {state,run} = fixture();
  state.stored=null;
  assert.equal((await run('status')).env,null);
  await assert.rejects(run('start'),/SETUP_REQUIRED/);
  assert.equal(state.starts,0);
  assert.deepEqual(state.admin,[]);
});

test('setup creates only the reader with two SELECT grants and never repeats writes',async()=>{
  const {state,run} = fixture(true);
  state.stored=null;
  await run('setup');
  await run('setup');
  assert.equal(state.admin.length,3);
  assert.match(state.admin[1],/^CREATE USER 'useruah_visual_reader'@'%'/);
  assert.deepEqual(state.admin[2].slice(0,-1).split(';\n'),['schema_migrations','catalog_items'].map(table=>
    'GRANT SELECT ON `'+db+'`.`'+table+'` TO `'+user+'`@`%`'));
  assert.equal(await (await run('start')).stop(),false);
  assert.equal(state.stops,0);
});

test('reader checks fail closed and undo only a start owned by this invocation',async()=>{
  for (const running of [false,true]) {
    const {state,run,server} = fixture(running);
    state.identity.uuid='wrong';
    await assert.rejects(run('start'),/IDENTITY_INVALID/);
    state.identity.uuid=uuid;
    state.grants.push({g:'GRANT INSERT'});
    await assert.rejects(run('start'),/GRANTS_INVALID/);
    state.grants.pop();
    state.history[0].checksum='wrong';
    await assert.rejects(run('start'),/MIGRATIONS_INVALID/);
    server.ready=()=>{throw Error('sensitive');};
    await assert.rejects(run('start'),{message:'VISUAL_DB_HEALTH_FAILED'});
    assert.equal(state.stops,running?0:4);
    assert.deepEqual(state.admin,[]);
  }
});

test('unverified start never authorizes health checks, setup or stop',async()=>{
  const timestamp = '2026-12-29T12:00:00.123456789Z';
  assert.equal(observedVisualStart(()=>{},()=>({Running:true,StartedAt:timestamp})),timestamp);
  const noop = ()=>{};
  const fail = ()=>{throw Error('sensitive');};
  for (const [start,snapshot] of [
    [fail,()=>({Running:true,StartedAt:timestamp})],
    [noop,fail],
    [noop,()=>({Running:false,StartedAt:timestamp})],
    [noop,()=>({Running:true})],
    [noop,()=>({Running:true,StartedAt:'invalid'})],
    [noop,()=>({Running:true,StartedAt:'0001-01-01T00:00:00Z'})],
  ]) {
    const {state,server,run} = fixture();
    state.stored=null;
    server.start=()=>observedVisualStart(start,snapshot);
    server.ready=()=>assert.fail('unexpected health check');
    server.stop=()=>assert.fail('unexpected stop');
    await assert.rejects(run('setup'),{message:'VISUAL_DB_START_UNCERTAIN'});
    assert.deepEqual(state.admin,[]);
  }
});

test('stop preserves busy instance, hides details and releases ownership once',async()=>{
  const {state,run} = fixture();
  const {stop} = await run('start');
  state.busy=true;
  await assert.rejects(stop(),{message:'VISUAL_DB_STOP_UNSAFE'});
  state.busy=false;
  assert.equal(await stop(),true);
  assert.equal(await stop(),false);
  assert.equal(state.stops,1);
});

test('runtime accepts only the isolated visual environment, rejecting mixed profiles before bootstrap',async()=>{
  const {env} = await fixture(true).run('status');
  assert.equal(env.USERUAH_04A,undefined);
  assert.equal(env.QA_NEXT_DIST_DIR,'.next');
  const require = createRequire(import.meta.url);
  const runtime = {};
  const processMock = {env,cwd:process.cwd};
  loadRuntime(runtime,key=>key==='@/lib/runtime-environment'?{isProductionLikeEnvironment:()=>false}:require(key),processMock);
  assert.equal(runtime.shouldUseMysql(),true);
  for (const change of [{USERUAH_04A:'1'},{USERUAH_VISUAL:undefined},{USERUAH_K:'0'},{USERUAH_D3:'1'},
    {USERUAH_C1:'1'},{USERUAH_C2:'0'},{NODE_ENV:'production'},{RBAC_ACTIVE:'false'},{QA_NEXT_DIST_DIR:'.next-c2'},
    {DATABASE_URL:env.DATABASE_URL.replace(user,'useruah_c2_app')},{DATABASE_URL:env.DATABASE_URL+'?host=other'},
    {USERUAH_VISUAL:undefined, USERUAH_C2:undefined, USERUAH_C2_UUID:undefined,
      DATABASE_URL:env.DATABASE_URL.replace(db,'legacy').replace('33317','3306')}]) {
    processMock.env={...env,...change};
    assert.throws(runtime.shouldUseMysql,/CONFIGURATION_INVALID/);
  }
});

test('stop rechecks transient MySQL sockets and refuses persistent clients or unverifiable state',async()=>{
  const idle = 'sl local_address rem_address st\n0: 00000000:0CEA 00000000:0000 0A\n1: 00000000:0CEA 00000000:1234 06';
  const busy = idle+'\n2: 00000000000000000000000000000000:8124 00000000:5678 01';
  let reads=0;
  const immediate = async()=>{};
  await waitForIdle(()=>++reads===1?busy:idle,immediate);
  assert.equal(reads,2);
  reads=0;
  await assert.rejects(waitForIdle(()=>{reads++;return busy;},immediate),/clientes ativos/);
  assert.equal(reads,4);
  await assert.rejects(waitForIdle(()=>'',immediate),/TCP/);
  reads=0;
  await assert.rejects(waitForIdle(()=>{if (++reads===2) throw Error('changed'); return busy;},immediate),/changed/);
});

test('only setup resumes an interrupted grant and validates the reader before completion',async()=>{
  const {state,run} = fixture(true);
  state.stored=null;
  state.interrupt=true;
  await assert.rejects(run('setup'),{message:'VISUAL_DB_SETUP_FAILED'});
  assert.equal(state.stored,null);
  assert.equal(state.grants.length,2);
  await assert.rejects(run('start'),/SETUP_REQUIRED/);
  state.interrupt=false;
  await run('setup');
  assert.equal(state.pending,undefined);
  assert.deepEqual(state.stored,{reader,session,uuid});
  assert.equal(state.admin.filter(sql=>sql.startsWith('CREATE USER')).length,1);
  assert.equal(state.admin.at(-1),'GRANT SELECT ON `'+db+'`.`catalog_items` TO `'+user+'`@`%`;');
});

test('pending recovery rejects mismatched account, password, identity and unexpected grants before writes',async()=>{
  for (const failure of ['host','password','uuid','extra']) {
    const {state,run} = fixture(true);
    state.pending=state.stored;
    state.stored=null;
    state.hosts=failure==='host'?'localhost':'%';
    state.grants.length=1;
    if (failure==='password') state.pending.reader='f'.repeat(64);
    if (failure==='uuid') state.identity.uuid='other';
    if (failure==='extra') state.grants.push({g:'GRANT INSERT'});
    await assert.rejects(run('setup'),/VISUAL_DB_(ACCOUNT_EXISTS|SETUP_FAILED|IDENTITY_INVALID|GRANTS_INVALID)/);
    assert.equal(state.admin.length,1);
    assert.match(state.admin[0],/^SELECT Host/);
    assert.equal(state.stored,null);
  }
});

test('completed state never authorizes recreation or grant repair',async()=>{
  const {state,run} = fixture(true);
  state.grants.length=1;
  await assert.rejects(run('setup'),/GRANTS_INVALID/);
  state.stored.reader='f'.repeat(64);
  await assert.rejects(run('setup'),/READER_FAILED/);
  assert.deepEqual(state.admin,[]);
});

test('failed storage reconciliation stops only a visual server started for setup',async()=>{
  for(const running of [true,false]){
    const {state,run}=fixture(running);
    state.stored=null;
    state.failedReconciliation=true;
    await assert.rejects(run('setup'),/STORAGE_RECONCILE/);
    assert.equal(state.phase,'reader');
    assert.equal(state.stops,running?0:1);
  }
});

test('visual setup preserves allowed storage codes without leaking provider diagnostics', async () => {
  for (const refusal of ['STORAGE_04B_LIMIT_CAPACITY_UNKNOWN', 'STORAGE_04B_ACTIVE\nprivate']) {
    const {state,run}=fixture();
    state.stored=null;
    state.refusal=refusal;
    await assert.rejects(run('setup'), error =>
      error.message === (refusal.includes('\n') ? 'STORAGE_INVALID' : refusal) && !error.stderr);
    assert.equal(state.starts,0);
    assert.deepEqual(state.admin,[]);
  }
});
