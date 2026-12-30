import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { basename, isAbsolute, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../../', import.meta.url));
const run = promisify(execFile);
const parent = resolve(root, '..');
const key = (path) => process.platform === 'win32' ? path.toLowerCase() : path;

export function gitEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !/^git_/i.test(name)));
}

// Refuse the entire snapshot before downstream consumers can traverse an unsafe registration.
async function validateDirectory(path, fs) {
  let current = parse(path).root;
  for (const part of path.slice(current.length).split(sep)) {
    current = resolve(current, part);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Unsafe worktree directory');
  }
  if (key(await fs.realpath(path)) !== key(path) || (await fs.lstat(resolve(path, '.git'))).isSymbolicLink()) {
    throw new Error('Unsafe worktree link');
  }
}

function registeredPath(raw) {
  if (!raw || !isAbsolute(raw) || /^[\\/]{2}/.test(raw) || raw.split(/[\\/]/).includes('..') ||
      (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(raw))) {
    throw new Error('Unsafe worktree path');
  }
  const path = resolve(raw);
  if (!key(path).startsWith(key(parent + sep))) throw new Error('External worktree');
  return path;
}

async function git(cwd, ...args) {
  const { stdout, stderr } = await run('git', [
    '--no-optional-locks', '--no-lazy-fetch', '-c', 'core.fsmonitor=false', ...args,
  ], { cwd, env: gitEnvironment(process.env), windowsHide: true, timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  if (stderr) throw new Error('Git returned diagnostics');
  return stdout;
}

function registrations(raw) {
  return raw.split('\0\0').filter(Boolean).map((block) => {
    const fields = block.split('\0');
    const get = (key) => fields.find((s) => s.startsWith(key + ' '))?.slice(key.length + 1);
    const flag = (key) => fields.includes(key) || get(key) !== undefined;
    if (!get('worktree')) throw new Error('Invalid worktree metadata');
    return {
      path: registeredPath(get('worktree')), branch: get('branch')?.replace(/^refs\/heads\//, '') ?? null,
      head: get('HEAD') ?? null, locked: flag('locked'), prunable: flag('prunable'),
    };
  });
}

// Count Git entries, including collapsed directories. Never emit paths, diffs or reasons for locks.
function localState(raw, area) {
  const counts = { staged: 0, modified: 0, conflicts: 0, untracked: 0, ignored: 0 };
  const records = raw.split('\0');
  if (!records.includes('# branch.oid ' + area.head) ||
      !records.includes('# branch.head ' + (area.branch ?? '(detached)'))) {
    throw new Error('Worktree changed');
  }
  for (const record of records) {
    if (!record || record.startsWith('# ')) continue;
    if (record.startsWith('1 ')) {
      if (record[2] !== '.') counts.staged++;
      if (record[3] !== '.') counts.modified++;
    } else if (record.startsWith('u ')) counts.conflicts++;
    else if (record.startsWith('? ')) counts.untracked++;
    else if (record.startsWith('! ')) counts.ignored++;
    else throw new Error('Unexpected Git status');
  }
  return counts;
}

function classify(area) {
  if (area.incomplete || area.locked || area.prunable || !area.branch) return 'Indeterminada';
  if (area.operational) return 'Operacional';
  if (area.reserved || area.staged || area.modified || area.conflicts || area.untracked) return 'Trabalho pendente';
  if (area.ahead || area.dependents.length || area.nested.length) return 'Patrimônio histórico';
  if (area.ignored) return 'Indeterminada';
  return 'Recuperável pelo Git';
}

export async function worktrees(read = git, fs = { lstat, realpath }) {
  await validateDirectory(registeredPath(resolve(root)), fs);
  const areas = registrations(await read(root, 'worktree', 'list', '--porcelain', '-z'));
  await Promise.all(areas.map((area) => validateDirectory(area.path, fs)));
  const main = areas.find((a) => a.branch === 'main')?.head ?? (await read(root, 'rev-parse', 'refs/heads/main')).trim();
  const heads = new Set([main, ...areas.map((a) => a.head).filter(Boolean)]);
  // Reuse the same commit graph for every pair, without inspecting working copies for dependencies.
  const trees = new Map();
  const parents = new Map((await read(root, 'log', '--no-show-signature', '--no-notes', '--no-decorate',
    '--format=%H %T %P', ...heads)).trim().split('\n').map((line) => {
    const [sha, tree, ...links] = line.trim().split(' ');
    trees.set(sha, tree);
    return [sha, links];
  }));
  const history = new Map();
  for (const head of heads) {
    const seen = new Set();
    const stack = [head];
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...parents.get(id));
    }
    history.set(head, seen);
  }

  async function inspect(area) {
    const lineage = history.get(area.head);
    const baseline = history.get(main);
    const other = areas.filter((b) => b !== area);
    const branchName = (b) => b.branch ?? b.head;
    area.operational = ['main', 'feat/editorial-storefront'].includes(area.branch);
    area.reserved = ['audit-public-campaign-window-20261111', 'scr-1115'].includes(key(basename(area.path)));
    area.nested = other.filter((b) => key(b.path).startsWith(key(area.path + sep))).map(branchName);
    area.dependencies = other.filter((b) => b.head !== area.head && lineage?.has(b.head)).map(branchName);
    area.dependents = other.filter((b) => history.get(b.head)?.has(area.head)).map(branchName);
    area.incomplete = !lineage || area.prunable;
    if (!area.incomplete) {
      const exclusive = [...lineage].filter((sha) => !baseline.has(sha));
      area.tree = trees.get(area.head);
      area.exclusiveCommits = exclusive;
      // Maximal common ancestors: remove every parent of a shared commit, including criss-cross histories.
      const shared = [...lineage].filter((sha) => baseline.has(sha));
      const bases = new Set(shared);
      for (const sha of shared) for (const parent of parents.get(sha)) bases.delete(parent);
      area.mergeBases = [...bases];
      area.mergeBase = bases.size === 1 ? area.mergeBases[0] : null;
      if (!area.mergeBase) area.incomplete = true;
      area.ahead = exclusive.length;
      area.behind = baseline.size - lineage.size + area.ahead;
      area.ancestorOfMain = baseline.has(area.head);
      area.merges = exclusive.filter((sha) => parents.get(sha).length > 1).length;
      try {
        // Git cherry compares non-merge commits only. Matching patches never imply safe disposal.
        const marks = area.ahead ? (await read(root, 'cherry', main, area.head)).split('\n').filter(Boolean) : [];
        area.patchEquivalent = marks.filter((line) => line.startsWith('- ')).length;
        area.unmatchedCommits = marks.filter((line) => line.startsWith('+ ')).map((line) => line.slice(2));
        area.unmatched = area.unmatchedCommits.length;
        if (area.patchEquivalent + area.unmatched + area.merges !== area.ahead) area.incomplete = true;
      } catch {
        area.incomplete = true;
      }
      try {
        // Untracked/ignored paths are only enumerated by Git. Disable renames to avoid content comparison.
        Object.assign(area, localState(await read(area.path, 'status', '--porcelain=v2', '-z', '--branch',
          '--no-ahead-behind', '--no-renames', '--untracked-files=normal', '--ignored=matching'), area));
      } catch {
        area.incomplete = true;
      }
    }
    area.classification = classify(area);
    area.protected = area.classification !== 'Recuperável pelo Git';
  }

  const queue = areas.values();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const area of queue) await inspect(area);
  }));
  return areas;
}
