import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { storageErrorCode } from '../scripts/lib/storage-errors.mjs';
import { evaluate } from '../scripts/lib/storage-policy.mjs';

const source = path => readFileSync(new URL('../scripts/' + path + '.mjs', import.meta.url), 'utf8');
const snapshot = { complete:true, bytes:0, resources:[], runs:Array(8).fill('fixture'), activeRuns:['fixture'] };
const combined = 'STORAGE_' + evaluate(snapshot, {purpose:'04b',create:true}).blocked.join('_');

test('storage allowlist covers all reservation failures and policy reasons, including combined 04B errors', () => {
  assert.equal(combined,'STORAGE_04B_LIMIT_04B_ACTIVE_CAPACITY_UNKNOWN');
  assert.equal(storageErrorCode(Error(combined)), combined);
  const reasons = [...source('lib/storage-policy').matchAll(/blocked\.push\('([A-Z0-9_]+)'\)/g)];
  const failures = [...source('lib/storage-reservation').matchAll(/throw Error\('STORAGE_([A-Z0-9_]+)'\)/g)];
  assert.ok(reasons.length && failures.length);
  for (const [,code] of [...reasons,...failures]) {
    assert.equal(storageErrorCode(Error('STORAGE_' + code)), 'STORAGE_' + code);
  }
});

test('reject unknown tokens, malformed combinations, control characters and appended details', () => {
  for (const suffix of ['', 'PRIVATE', '04B_LIMIT_', '_04B_LIMIT', '04B_LIMIT_04B_LIMIT',
    '04B_ACTIVE_PRIVATE', 'POLICY_04B_LIMIT', 'DISK_FULL\n', 'DISK_FULL\rprivate',
    'RECONCILE\x1b[31m', 'ENGINE_CHANGED:private', 'RECEIPT\0', '04B_ACTIVE/secret']) {
    assert.equal(storageErrorCode(Error('STORAGE_' + suffix)), 'STORAGE_INVALID', suffix);
  }
  for (const error of [null, {}, {message:42}, Error('not STORAGE_04B_LIMIT')]) {
    assert.equal(storageErrorCode(error), null);
  }
});

// Exercise only the CLI's error callback. Running the entry points would touch real services.
function reporter(path) {
  const code = source(path);
  const callback = path === 'ops/dev-local'
    ? code.slice(code.indexOf('const messages ='),code.indexOf('const run =')) + '\nreturn report;'
    : 'return (' + code.slice(code.lastIndexOf('.catch(') + 7).trim().slice(0,-2) + ');';
  const load = compileFunction(callback,['storageErrorCode','console','process','action']);
  return error => {
    const lines = [], runtime = {};
    const report = load(storageErrorCode,{error:(...args) => lines.push(args)},runtime,'test');
    report(error);
    assert.equal(runtime.exitCode,1);
    return lines;
  };
}

for (const path of ['db/c1','db/c2','db/d3','db/p04','db/p04b','ops/dev-local']) {
  test(path + ' emits a single sanitized storage error and exits unsuccessfully', () => {
    const report = reporter(path);
    for (const message of ['STORAGE_04B_LIMIT',combined,'STORAGE_RECONCILE','STORAGE_PRIVATE','STORAGE_04B_LIMIT\nprivate']) {
      const error = Object.assign(Error(message), {stderr:'private',code:'private'});
      assert.deepEqual(report(error),[[storageErrorCode(error)]]);
    }
  });
}

test('C1 never copies raw Compose stderr into the diagnostic', () => {
  const lines = reporter('db/c1')(Object.assign(Error('Command failed: docker compose create'),{stderr:'private'}));
  assert.equal(lines.length,1);
  assert.doesNotMatch(JSON.stringify(lines),/private/);
});
