import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertCheckout, remoteStatus, checkVersion, cleanEnvironment, probe } from '../scripts/ops/dev-local.mjs';

const sha='a'.repeat(40);
const base={branch:'main',head:sha,base:sha,remote:sha,dirty:false,descendant:true};
test('Visual requires current local references and explicit branch',()=>{
  checkVersion(base);
  const preview={...base,branch:'fix/local-development-bootstrap'};
  checkVersion(preview);
  assert.throws(()=>checkVersion({...preview,dirty:true}),/VERSION/);
  for(const patch of [{dirty:true},{branch:'audit/old'},{remote:'b'.repeat(40)},{head:'old'},{descendant:false}])
    assert.throws(()=>checkVersion({...base,...patch}),/VERSION/);
});
test('Running app rejects changed branch at same SHA, dirty files and unreadable snapshots',()=>{
  const snapshot='# branch.oid '+sha+'\n# branch.head main\n# branch.upstream origin/main';
  assertCheckout(base,snapshot);
  for(const changed of ['',snapshot.replace(sha,'b'.repeat(40)),snapshot.replace('head main','head fix/local-development-bootstrap'),
    snapshot+'\n? new',snapshot+'\n1 .M changed',snapshot+'\n1 M. staged'])
    assert.throws(()=>assertCheckout(base,changed),/VERSION/);
});
test('Remote diagnosis distinguishes drift from offline and never assumes freshness',()=>{
  assert.equal(remoteStatus(sha,()=>sha+'\trefs/heads/main\n'),'aligned');
  assert.equal(remoteStatus(sha,()=>'b'.repeat(40)+'\trefs/heads/main'),'different');
  assert.equal(remoteStatus(sha,()=>''),'unknown');
  assert.equal(remoteStatus(sha,()=>{throw Error('offline');}),'unknown');
});
test('No historical, external or 04A configuration inherited',()=>{
  cleanEnvironment({},['.env.example']);
  for(const key of ['DATABASE_URL','USERUAH_04A','USERUAH_VISUAL','NEXT_PUBLIC_USERUAH_VISUAL','DOCKER_HOST','PORT','AUTH_SESSION_SECRET'])
    assert.throws(()=>cleanEnvironment({[key]:'1'},[]),/ENV/);
  assert.throws(()=>cleanEnvironment({},['.env.local']),/ENV/);
});
test('Visual readiness requires the selected profile and commit',async()=>{
  const fake=(patch,status=200)=>async()=>Response.json({profile:'visual',sha,offer:'active',...patch},{status});
  assert.equal(await probe(sha,fake({})),'active');
  assert.equal(await probe(sha,fake({offer:'expired'})),'expired');
  await assert.rejects(probe(sha,fake({profile:'other'})),/VERSION/);
  await assert.rejects(probe(sha,fake({sha:'stale'})),/VERSION/);
  await assert.rejects(probe(sha,fake({error:'catalog'},503)),/CATALOG/);
  await assert.rejects(probe(sha,fake({},503)),/DATA/);
});
