import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join, parse, sep } from 'node:path';
import test from 'node:test';
import { measureFiles } from '../scripts/lib/storage-files.mjs';

const root = join(parse(process.cwd()).root, 'inventory');
const nested = join(root, 'checkouts', 'nested');
const file = (size, ino = 1n, nlink = 1n) => ({ size: BigInt(size), ino, nlink, dev: 1n, blocks: 8n, mtimeMs: 5000n });

// Virtual filesystem only. The test never opens, creates or removes project data.
function tree(t, entries) {
  const visits = [];
  const nodes = new Map(Object.entries(entries).map(([path, value]) => [join(root, path), value]));
  t.mock.method(fs, 'lstatSync', (path, options) => {
    visits.push(path);
    assert.equal(options.bigint, true);
    const info = nodes.get(path);
    if (!info) throw Object.assign(Error('private path'), { code: 'ENOENT' });
    return { ...info, isDirectory: () => Array.isArray(info), isFile: () => info.size !== undefined,
      isSymbolicLink: () => info === 'junction' };
  });
  t.mock.method(fs, 'readdirSync', path => {
    const children = nodes.get(path);
    return children.slice();
  });
  return visits;
}

test('nested worktrees and cross-checkout hardlinks are attributed once, junctions are never entered', async t => {
  const visits = tree(t, {
    '.': ['.next', 'node_modules', 'checkouts', 'outside', '.git'],
    '.next': ['cache'], '.next/cache': file(10),
    node_modules: ['tool'], 'node_modules/tool': file(42, 9007199254740993n, 2n),
    checkouts: ['nested'], 'checkouts/nested': ['tool', 'distinct'],
    'checkouts/nested/tool': file(42, 9007199254740993n, 2n),
    'checkouts/nested/distinct': file(12, 9007199254740992n, 2n),
    outside: 'junction', '.git': file(3),
  });
  const rows = [{ path: root, head: 'abc', usageByName: { '.next': 'active' } }, { path: nested }];
  const [first, second] = await measureFiles(rows);
  assert.equal(first.head, 'abc');
  assert.equal(first.logicalBytes, 55);
  assert.equal(first.uniqueLogicalBytes, 55);
  assert.equal(first.groups.git.logicalBytes, 3);
  assert.equal(first.groups.dependencies.hardlinks, 1);
  assert.equal(first.skippedLinks, 1);
  assert.equal(first.skippedWorktrees, 1);
  assert.equal(first.complete, false);
  assert.equal(visits.some(p => p.startsWith(join(root, 'outside') + sep)), false);
  assert.deepEqual(first.candidates.map(item => item.name), ['.next', 'node_modules']);
  assert.equal(first.candidates[0].usageEvidence, 'active');
  assert.equal(first.candidates[1].usageEvidence, null);
  assert.equal(second.logicalBytes, 54);
  assert.equal(second.uniqueLogicalBytes, 12);
  assert.equal(second.uniqueAllocatedBytes, process.platform === 'win32' ? null : 4096);
  assert.equal(second.complete, true);
});

test('classify top-level artifacts, suppress private filenames and mark partial results', async t => {
  tree(t, {
    '.': ['.c1', '.d3', '.tmp-browser-shots', 'exports', '.tmp-files', '.next-editorial', 'missing'],
    '.c1': ['hidden-a'], '.c1/hidden-a': file(5),
    '.d3': ['hidden-b'], '.d3/hidden-b': file(6),
    '.tmp-browser-shots': ['proof'], '.tmp-browser-shots/proof': file(15),
    exports: ['copy'], 'exports/copy': file(20),
    '.tmp-files': ['scratch'], '.tmp-files/scratch': file(2),
    '.next-editorial': ['chunk'], '.next-editorial/chunk': { ...file(4), blocks: undefined },
  });
  const [row] = await measureFiles([{ path: root }]);
  assert.equal(row.groups.private.logicalBytes, 11);
  assert.equal(row.groups.evidence.logicalBytes, 15);
  assert.equal(row.groups.exports.logicalBytes, 20);
  assert.equal(row.groups.temporary.logicalBytes, 2);
  assert.equal(row.groups.builds.logicalBytes, 4);
  assert.equal(row.allocatedBytes, null);
  assert.equal(row.lastModifiedAt, '1970-01-01T00:00:05.000Z');
  assert.equal(row.complete, false);
  assert.deepEqual(row.errorCodes, { ENOENT: 1 });
  assert.doesNotMatch(JSON.stringify(row), /hidden-|private path/);
  assert.ok(row.candidates.every(c => c.requirements.length && c.usageEvidence === null));
});

test('reject duplicate and relative roots, stop at linked ancestors and report missing roots', async t => {
  const visits = tree(t, { '.': [], checkouts: 'junction' });
  await assert.rejects(measureFiles([{ path: root }, { path: root + sep }]), /duplicada/);
  await assert.rejects(measureFiles([{ path: 'relative' }]), /absoluto/);
  const [unsafe, missing] = await measureFiles([{ path: nested }, { path: join(root, 'other') }]);
  assert.deepEqual(unsafe.errorCodes, { UNSAFE_ROOT: 1 });
  assert.equal(visits.includes(nested), false);
  assert.deepEqual(missing.errorCodes, { ENOENT: 1 });
  assert.equal(missing.complete, false);
});

test('registered dependency junction is measured once and keeps its owner',async t=>{
  const visits = tree(t, {
    '.':['node_modules','checkouts'],node_modules:['module'],'node_modules/module':file(24),
    checkouts:['nested'],'checkouts/nested':['node_modules'],'checkouts/nested/node_modules':'junction',
  });
  t.mock.method(fs,'readlinkSync',()=>join(root,'node_modules'));
  const [owner,link]=await measureFiles([{path:root,branch:'root'},{path:nested,branch:'audit'}]);
  assert.equal(owner.logicalBytes,24);
  assert.equal(link.logicalBytes,0);
  assert.equal(link.complete,true);
  assert.deepEqual(link.sharedDependencies,['root']);
  assert.ok(!visits.includes(join(nested,'node_modules','module')));
});
