import assert from 'node:assert/strict';
import { basename, resolve } from 'node:path';
import test from 'node:test';
import { gitEnvironment, worktrees } from '../scripts/lib/storage-worktrees.mjs';

function inventory({ status = {}, cherry = '- b\n', metadata = '', topic, link, calls = [] } = {}) {
  const areas = [['primary', 'main', 'c'], ['topic', 'audit/topic', 'b'], ['history', 'docs/history', 'a'],
    ['archive', 'docs/archive', 'd'], ['scr-1115', 'audit/reserved', 'a']];
  return worktrees(async (cwd, command, ...args) => {
    if (command === 'worktree') return areas.map(([dir, branch, head]) =>
      'worktree ' + (dir === 'topic' && topic ? topic : resolve(cwd, '..', dir)) + '\0HEAD ' + head + '\0branch refs/heads/' + branch + '\0' +
      (dir === 'archive' ? metadata : '') + '\0').join('');
    if (command === 'log') return 'b t1 a\nc t2 a\na t3 d\nd t4 \n';
    if (command === 'cherry') return cherry;
    calls.push(command);
    if (command !== 'status' || !args.includes('--ignored=matching') || !args.includes('--untracked-files=normal')) {
      throw new Error('Unexpected command');
    }
    const [dir, branch, head] = areas.find(([name]) => name === basename(cwd));
    if (status[dir] === false) throw new Error('private diagnostic');
    return '# branch.oid ' + head + '\0# branch.head ' + branch + '\0' + (status[dir] ?? '');
  }, {
    realpath: async (path) => path,
    lstat: async (path) => ({ isDirectory: () => true, isSymbolicLink: () => basename(path) === link }),
  });
}

test('an equivalent patch on a divergent branch never establishes ancestry or eligibility', async () => {
  const [main, topic, history] = await inventory();
  assert.equal(main.classification, 'Operacional');
  assert.deepEqual([topic.ahead, topic.behind, topic.patchEquivalent, topic.unmatched], [1, 1, 1, 0]);
  assert.equal(topic.tree, 't1');
  assert.equal(topic.mergeBase, 'a');
  assert.deepEqual(topic.exclusiveCommits, ['b']);
  assert.deepEqual(topic.unmatchedCommits, []);
  assert.equal(topic.ancestorOfMain, false);
  assert.equal(topic.classification, 'Patrimônio histórico');
  assert.ok(topic.protected && history.ancestorOfMain);
  assert.ok(topic.dependencies.includes(history.branch));
  assert.ok(history.dependents.includes(topic.branch));
});

test('only counts are emitted for index, working copy, conflicts and local entries', async () => {
  const rows = await inventory({ status: { topic: '1 MM private\0u UU private\0? private/\0! private/\0' } });
  const topic = rows[1];
  assert.deepEqual([topic.staged, topic.modified, topic.conflicts, topic.untracked, topic.ignored], [1, 1, 1, 1, 1]);
  assert.equal(topic.classification, 'Trabalho pendente');
  assert.equal(rows[4].protected, true);
  assert.doesNotMatch(JSON.stringify(rows), /private/);
});

test('unreadable status, locks and missing cherry results fail closed without leaking diagnostics', async () => {
  const rows = await inventory({ status: { primary: false }, cherry: '', metadata: 'locked private reason\0' });
  for (const i of [0, 1, 3]) {
    assert.equal(rows[i].classification, 'Indeterminada');
    assert.equal(rows[i].protected, true);
  }
  assert.doesNotMatch(JSON.stringify(rows), /private/);
});

test('Git subprocesses ignore inherited repository, index and configuration overrides', () => {
  assert.deepEqual(gitEnvironment({ Path: 'ok', GIT_DIR: 'x', Git_Index_File: 'y', GIT_CONFIG_COUNT: '1' }), { Path: 'ok' });
});

test('external, UNC and linked worktrees are refused before individual Git inspection', async () => {
  for (const input of [{ topic: resolve('..', '..', 'outside') }, { topic: '//server/share' },
    { link: 'topic' }, { link: '.git' }]) {
    const calls = [];
    await assert.rejects(inventory({ ...input, calls }), /Unsafe|External/);
    assert.deepEqual(calls, []);
  }
});
