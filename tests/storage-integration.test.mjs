import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { diagnose } from '../scripts/ops/storage.mjs';
import { evaluate, limits } from '../scripts/lib/storage-policy.mjs';
import { recoveryDomain } from '../scripts/lib/impact-04b.mjs';

const snapshot = {complete:true,engineId:'test',bytes:0,resources:[],runs:[],activeRuns:[]};
test('all diagnostics can run without write or child process permissions', ()=>{
  // The real collectors have separate contract tests. Run the dispatcher without write privileges.
  const code = `
    import {diagnose} from './scripts/ops/storage.mjs';
    import assert from 'node:assert/strict';
    assert.equal(process.permission.has('fs.write'),false);
    const opts={collect:()=>(${JSON.stringify(snapshot)}), directory:()=>'.',list:async()=>[],measure:async()=>[]};
    for(const mode of ['status','inventory','check']){
      const report=await diagnose(mode,mode==='check'?'04b':undefined,opts);
      assert.equal(report.status,mode==='check'?'blocked':'ok');
    }`;
  const result=spawnSync(process.execPath,['--permission','--allow-fs-read=*','--input-type=module','-e',code],
    {encoding:'utf8',windowsHide:true,timeout:20000});
  assert.equal(result.status,0,result.stderr);
});

test('incomplete inventories never authorize allocations or report missing metadata as free space',async()=>{
  const result = await diagnose('check','04b',{
    directory:()=>'.',collect:()=>({...snapshot,complete:false,issues:['DOCKER_METADATA']}),
  });
  assert.equal(result.status,'incomplete');
  assert.ok(result.budget.blocked.includes('INVENTORY_INCOMPLETE'));
  assert.equal(result.budget.freeBytes,null);
});

test('aggregate threshold and pre-existing excess are checked before side effects',()=>{
  const threshold = limits.docker * limits.warning;
  assert.equal(evaluate({...snapshot,bytes:threshold-1}).status,'ok');
  assert.equal(evaluate({...snapshot,bytes:threshold}).status,'warning');
  const over = {...snapshot,resources:[{kind:'volume',purpose:'d3',bytes:limits.volume+1}]};
  assert.ok(evaluate(over,{purpose:'c1',create:true,freeBytes:limits.docker}).blocked.includes('VOLUME_LIMIT'));
});

test('Compose labels, digests and admission hooks stay aligned with both launchers',()=>{
  for (const [role,file] of [['c1','c1'],['d3','dev']]) {
    const yaml=readFileSync('docker-compose.'+file+'.yml','utf8').replaceAll('\\r\\n','\\n');
    const source=readFileSync('scripts/db/'+role+'.mjs','utf8');
    assert.ok(source.includes(createHash('sha256').update(yaml).digest('hex')));
    for(const name of ['project','environment','stage','purpose','run','owner','created','retention','disposal-condition'])
      assert.equal(yaml.split('useruah.'+name+':').length,3);
    assert.ok(source.includes("withStorage('"+role+"'"));
    assert.ok(source.includes('...storage.labels.compose'));
    assert.ok(source.includes('...storage.labels.args'));
  }
  for (const file of ['scripts/lib/storage-policy.mjs','scripts/ops/storage.mjs','tests/storage-files.test.mjs',
    'scripts/db/c2.mjs','scripts/db/d3.mjs','docker-compose.c1.yml'])
    assert.ok(recoveryDomain.patterns.some(pattern=>pattern.test(file)),file);
});
