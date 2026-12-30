import test from 'node:test';
import assert from 'node:assert/strict';
import { image } from '../scripts/db/c1.mjs';
import { projectNames, reconcileDocker } from '../scripts/lib/storage-docker.mjs';

const run = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const name = 'useruah-04b-'+run;
const id = 'b'.repeat(64);
const records = new Map([[run,id]]);
function snapshot() {
  return {
    containers:[{name,run,id,image,state:'exited',size:'6B',mounts:[[name,'/var/lib/mysql']],
      bindings:[{HostIp:'127.0.0.1',HostPort:'33318'}]}],
    volumes:[{name,run,driver:'local',size:'207.1MB',links:1,options:0}],
    images:new Map([[image,{shared:'123MB',unique:'2GB'}]]), networks:[],
  };
}

test('04B counts writable layers, decimal volumes and image once across runs', () => {
  const s = snapshot();
  const other = run.replace(/^a/,'c');
  const n = 'useruah-04b-'+other;
  const second = 'd'.repeat(64);
  s.containers.push({...s.containers[0],id:second,name:n,run:other,state:'running',mounts:[[n,'/var/lib/mysql']]});
  s.volumes.push({...s.volumes[0],name:n,run:other});
  const r = reconcileDocker(new Map([...records,[other,second]]),s);
  assert.deepEqual(r.issues,[]);
  assert.equal(r.bytes,2537200012);
  assert.ok(r.upperBytes>r.bytes);
  assert.deepEqual(r.activeRuns,[other]);
  assert.deepEqual(r.runs,[run,other]);
});

test('interrupted reservations and unmatched residents still occupy the union', () => {
  const other = run.replace(/^a/,'c');
  const r = reconcileDocker(new Map([[other,null]]),snapshot());
  assert.deepEqual(r.runs,[run,other]);
  assert.equal(r.complete,false);
  assert.ok(r.issues.includes('04B_PAIR'));
  assert.ok(r.issues.includes('04B_RECORD'));
});

test('invalid identity, mounts, size, ownership and missing peers fail closed', () => {
  for (const alter of [
    s=>s.volumes.pop(), s=>s.containers.pop(), s=>s.containers[0].id='f'.repeat(64),
    s=>s.containers[0].mounts=[], s=>s.volumes[0].links=2, s=>s.volumes[0].size='N/A',
    s=>s.volumes[0].run='', s=>s.containers[0].bindings[0].HostPort='33317',
    s=>s.images.clear(), s=>s.volumes.push({...s.volumes[0]}),
  ]) {
    const s = snapshot();
    alter(s);
    assert.equal(reconcileDocker(records,s).complete,false,String(alter));
  }
});

test('unattached historical volume stays accounted and private labels are omitted', () => {
  const s = snapshot();
  s.volumes.push({name:'loja_useruahcombr_mysql_data',driver:'local',size:'1GB',links:0,c1:'private-marker'});
  const r = reconcileDocker(records,s);
  assert.equal(r.complete,true);
  assert.ok(r.resources.some(v=>v.purpose==='history' && v.orphan && v.bytes===1e9));
  assert.ok(!JSON.stringify(r).includes('private-marker'));
  assert.equal(reconcileDocker(records,s,{d3:true}).complete,false);
});

test('discovery includes renamed resources by label and ignores unrelated names', () => {
  for (const kind of ['container','network','volume']) {
    const names = projectNames(kind,(...args)=>{
      const template = args.at(-1);
      for (const key of ['useruah.c1','useruah.d3','useruah.04b','useruah.project','com.docker.compose.project'])
        assert.ok(template.includes(key));
      return 'renamed 1\nother 0\n'+name+' 0';
    });
    assert.deepEqual([...names],['renamed',name]);
  }
  const s = snapshot();
  s.volumes.push({name:'renamed',driver:'local',size:'1GB',links:0,d3:id});
  const r = reconcileDocker(records,s);
  assert.equal(r.complete,false);
  assert.ok(r.issues.includes('DOCKER_UNKNOWN'));
  assert.ok(r.resources.some(v=>v.name==='renamed' && v.bytes===1e9));
});

test('D3 legacy identity is partial, public IDs must match, provisioner still required', () => {
  const s = snapshot();
  const project = 'useruah_d3';
  const db = project+'_mysql';
  const volume = db+'_data';
  const publicId = 'e'.repeat(64);
  s.containers.push({name:db,id:publicId,project,d3:id,image,state:'exited',size:'0B',
    mounts:[[volume,'/var/lib/mysql']],bindings:[{HostIp:'127.0.0.1',HostPort:'33316'}]});
  s.volumes.push({name:volume,driver:'local',size:'1GB',links:1,d3:id});
  s.networks.push({name:project+'_isolated',driver:'bridge',project,id:'f'.repeat(64)});
  const partial = reconcileDocker(records,s,{d3:true});
  assert.equal(partial.complete,true);
  assert.equal(partial.d3Identity,'partial');
  assert.equal(partial.d3RequiresIdentify,true);
  const matched = reconcileDocker(records,s,{d3:publicId});
  assert.equal(matched.complete,true);
  assert.equal(matched.d3Identity,'id');
  assert.equal(matched.d3RequiresIdentify,true);
  assert.equal(reconcileDocker(records,s,{d3:id}).complete,false);
  assert.equal(reconcileDocker(records,s,{}).complete,false);
});
