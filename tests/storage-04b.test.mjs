import test from 'node:test';
import assert from 'node:assert/strict';
import { compileFunction } from 'node:vm';
import { readFileSync } from 'node:fs';
import { authorizePilot, readApproval, generatedTypesOnly } from '../scripts/lib/storage-04b.mjs';
import { transactionProof } from '../scripts/db/p04b.mjs';
import { prove } from '../scripts/qa/p04b-transaction.mjs';

const head='a'.repeat(40), tree='b'.repeat(40), image='sha256:'+'c'.repeat(64);
const run='11111111-1111-4111-8111-111111111111',engineId='22222222-2222-4222-8222-222222222222';
const checkout='C:/useruah-d3';
const approval={decision:'synthetic',expiresAt:'2026-12-31T00:00:00Z',head,tree,image,run,engineId,checkout,operations:['audit']};
function verify(change={},operation='audit',overrides={},scenario) {
  const values={'HEAD':head,'HEAD^{tree}':tree,'refs/remotes/origin/main':head,'--show-toplevel':checkout,
    status:'','ls-files':'H tracked',context:'npipe:////./pipe/dockerDesktopLinuxEngine',
    '{{.OSType}}':'linux','{{.ID}}':engineId,image,...overrides};
  const git=(command,arg,...rest)=>{
    if(command==='merge-base'){
      if (values[rest.at(-1)]==='unrelated' || overrides.ancestor===false) throw Error('ancestry');
      return '';
    }
    if(command==='show')return './.next/types/routes.d.ts';
    return values[command==='rev-parse'?arg:command];
  };
  return authorizePilot({...approval,...change},operation,operation==='new'?undefined:run,{
    now:Date.parse('2026-12-30T00:00:00Z'),checkout,git,image,scenario,read:()=> './.next-c2/types/routes.d.ts',
    docker:(cmd,...args)=>values[cmd==='info'?args.at(-1):cmd],
  });
}
test('04B requires explicit, unexpired run-specific authority and clean dedicated checkout',()=>{
  assert.equal(verify(),head);
  assert.throws(()=>readApproval(import.meta.filename),/04B_APPROVAL/);
  for(const fields of [{decision:''},{expiresAt:'invalid'},{expiresAt:'2026-12-30T00:00:00Z'},
    {checkout:'C:/daily'},{run:null},{operations:['other']},{head:tree},{tree:head},{image:'other'},{engineId:run}])
    assert.throws(()=>verify(fields),/04B_/);
  for(const status of [' M a','M  b','?? file']) assert.throws(()=>verify({},'audit',{status}),/04B_DIRTY/);
  for(const flags of ['S a','h b']) assert.throws(()=>verify({},'audit',{'ls-files':flags}),/04B_DIRTY/);
  assert.throws(()=>verify({},'audit',{ancestor:false}),/ancestry/);
});
test('04B rejects wrong endpoint, OS, image, revision, tree and engine',()=>{
  for(const key of ['context','{{.OSType}}','{{.ID}}','image','HEAD','HEAD^{tree}','--show-toplevel','refs/remotes/origin/main'])
    assert.throws(()=>verify({},'audit',{[key]:'different'}),/04B_/);
});
test('04B explicit stop can follow main advance only for integrated revision',()=>{
  const fields={operations:['stop']};
  assert.equal(verify(fields,'stop',{'refs/remotes/origin/main':tree}),head);
  assert.equal(verify(fields,'stop',{status:'M next-env.d.ts'}),head);
  assert.throws(()=>verify(fields,'stop',{status:'M scripts/db/p04b.mjs'}),/DIRTY/);
  assert.throws(()=>verify({},'audit',{status:'M next-env.d.ts'}),/DIRTY/);
  assert.throws(()=>verify(fields,'stop',{'refs/remotes/origin/main':'unrelated'}),/ancestry/);
});
test('04B separates new, audit, stop, launch, offer and SQL proof before startup',()=>{
  for(const op of ['new','stop','launch','offer','commit','rollback']) assert.throws(()=>verify({},op),/APPROVAL/);
  assert.throws(()=>verify({scenario:'rollback',operations:['commit']},'commit'),/SCENARIO/);
  assert.equal(verify({operations:['new'],run:null},'new'),head);
  assert.throws(()=>verify({operations:['new','audit'],run:null},'new'),/APPROVAL/);
  for(const scenario of ['journey','rollback','equal','distinct','loss','commit','recover']){
    const operations=['audit','launch',...(scenario==='recover'?[]:['offer'])];
    if(['commit','rollback'].includes(scenario))operations.push(scenario);
    assert.equal(verify({scenario,operations},'launch',{},scenario),head);
    assert.throws(()=>verify({scenario,operations},'launch',{},'wrong'),/SCENARIO/);
    for(const skip of operations) assert.throws(()=>verify({scenario,operations:operations.filter(v=>v!==skip)},'launch',{},scenario),/04B_/);
  }
});
test('04B forged audit and transaction objects cannot supply a writer',async()=>{
  await assert.rejects(transactionProof({}, {path:checkout},'commit'),/04B_TRANSACTION/);
  await assert.rejects(prove({}, {connection:()=>assert.fail()}),/04B_TRANSACTION/);
});

const source=readFileSync(new URL('../scripts/db/p04b.mjs',import.meta.url),'utf8');
test('04B synthetic start labels both resources and forwards revision into initialization',async()=>{
  const actions=[];
  const labels={'useruah.04b':run,'useruah.04b.revision':head};
  const docker=(cmd,...args)=>{
    if(cmd==='volume'&&args[0]==='inspect')return JSON.stringify([{Labels:labels,Driver:'local'}]);
    if(cmd==='run'||args[0]==='create'){
      assert.ok(args.includes('useruah.04b.revision='+head));actions.push(cmd);
    }
    return '';
  };
  const noop=()=>{};
  const fake={free:noop,port:33318,host:'127.0.0.1',docker,label:'useruah.04b',revisionLabel:'useruah.04b.revision',
    guard:()=>head,check:assert.ok,names:[],prepareRoot:noop,root:'fake',mkdirSync:noop,console:{log:noop},
    save:noop,secret:noop,resolve:noop,image,wait:noop,database:'fake',
    identify:(id,rev)=>{assert.equal(rev,head);return {admin:q=>q.includes('@@server_uuid')?run+'\t8.4.9\t3306\t0':''};},
    initializeEmpty:(id,uuid,sql,rev)=>{assert.equal(rev,head);actions.push('init');}};
  const start=compileFunction(source.slice(source.indexOf('async function start('),source.indexOf('async function initializeEmpty('))+'\nreturn start;',Object.keys(fake))(...Object.values(fake));
  await start({run,labels:{args:[]},stage:noop});
  assert.deepEqual(actions,['volume','run','init']);
});
test('04B offer checks directories before using the synthetic store',()=>{
  const checked=[],writes=[];
  const write=compileFunction(source.slice(source.indexOf('function writeOffer('),source.indexOf('async function connect('))+'\nreturn writeOffer;',
    ['dir','save','check','readdirSync','unlinkSync'])(p=>checked.push(p),p=>writes.push(p),assert.ok,()=>[],()=>{});
  write('fake','base');
  assert.deepEqual(checked,['fake/store','fake/store/k-offers']);
  assert.deepEqual(writes,['fake/store/p04-offer.lock','fake/store/k-offers/1.json']);
});

test('only the exact Next QA routes and include delta are accepted during an active run',()=>{
  const status='M next-env.d.ts\n M tsconfig.json';
  const git=(cmd,file)=>cmd==='diff'?'':file.endsWith('.ts')?'./.next/types/routes.d.ts':'{"include":["a"]}';
  const read=file=>file.endsWith('.ts')?'./.next-c2/types/routes.d.ts':'{"include":["a",".next-c2/types/**/*.ts"]}';
  assert.equal(generatedTypesOnly(status,git,read),true);
  assert.equal(generatedTypesOnly(status,git,()=> 'other'),false);
  assert.equal(generatedTypesOnly(status+'\n M scripts/db/p04b.mjs',git,read),false);
  assert.equal(generatedTypesOnly(status,()=> 'staged',read),false);
  assert.equal(generatedTypesOnly('M tsconfig.json',git,()=> '{"include":["a",".next-c2/types/**/*.ts"],"strict":false}'),false);
});
