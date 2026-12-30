import fs from 'node:fs';
import { isAbsolute, parse, resolve, sep } from 'node:path';

const requirements = {
  builds: ['Confirmar inatividade e reconstrução do perfil pelo mesmo código e ambiente.'],
  dependencies: ['Verificar consumidores, lockfile, runtime, plataforma e reinstalação reproduzível.'],
  evidence: ['Preservar prova mínima, falhas únicas, aceites e histórico. Revisar apenas excedentes comprovados.'],
  temporary: ['Identificar produtor, consumidores e dados exclusivos antes de propor retirada.'],
  exports: ['Verificar destino, integridade, ausência de consumidores e recuperação.'],
};

function classify(name) {
  if (/^\.git$/i.test(name)) return 'git';
  if (/^(?:\.c1|\.d3|\.c2-store|\.tmp-store|\.env|\.aws|\.codex|\.agents)(?:[.-]|$)/i.test(name)) return 'private';
  if (/^node_modules$/i.test(name)) return 'dependencies';
  if (/^(?:\.next(?:-[\w-]+)?|dist|build|out|\.turbo|tsconfig\.tsbuildinfo)$/i.test(name)) return 'builds';
  if (/^(?:\.tmp-browser-shots|\.c2-evidence|artifacts|coverage|playwright-report|test-results|evidence|screenshots)$/i.test(name)) return 'evidence';
  if (/^(?:\.?exports?|\.tmp-exports?)(?:[._-]|$)/i.test(name) || /\.(?:zip|tar|tgz|gz|csv|xlsx)$/i.test(name)) return 'exports';
  if (/^(?:\.?tmp|temp|\.cache|\.npm-audit-cache)(?:[._-]|$)/i.test(name) || /\.(?:log|tmp)$/i.test(name)) return 'temporary';
  return 'other';
}

const windows = process.platform === 'win32';
const key = path => windows ? path.toLowerCase() : path;
const stat = path => fs.lstatSync(path, { bigint: true });
const counts = ['files', 'hardlinks', 'skippedLinks', 'skippedWorktrees', 'errors', 'logicalBytes',
  'allocatedBytes', 'uniqueLogicalBytes', 'uniqueAllocatedBytes'];

function metrics() {
  return { files: 0, hardlinks: 0, skippedLinks: 0, skippedWorktrees: 0, errors: 0, errorCodes: {},
    logicalBytes: 0, allocatedBytes: windows ? null : 0, uniqueLogicalBytes: 0,
    uniqueAllocatedBytes: windows ? null : 0, lastModifiedAt: null, complete: true };
}

function fail(m, code) {
  m.complete = false;
  m.errors++;
  m.errorCodes[code] = (m.errorCodes[code] ?? 0) + 1;
}

function merge(m, part) {
  for (const field of counts) {
    m[field] = m[field] === null || part[field] === null ? null : m[field] + part[field];
  }
  for (const [code, n] of Object.entries(part.errorCodes)) m.errorCodes[code] = (m.errorCodes[code] ?? 0) + n;
  if (part.lastModifiedAt && (!m.lastModifiedAt || m.lastModifiedAt < part.lastModifiedAt)) m.lastModifiedAt = part.lastModifiedAt;
  m.complete &&= part.complete;
}

// No paths from a private subtree enter diagnostics. Only multiply linked files need an identity ledger.
function scan(path, roots, links) {
  const m = metrics();
  const stack = [path];
  let latest = null;
  while (stack.length) {
    const current = stack.pop();
    if (roots.has(key(current))) {
      m.skippedWorktrees++;
      continue;
    }
    let info;
    try {
      info = stat(current);
      if (info.isSymbolicLink()) {
        m.skippedLinks++;
        m.complete = false;
        continue;
      }
      if (info.isDirectory()) {
        for (const name of fs.readdirSync(current)) stack.push(current + sep + name);
        continue;
      }
    } catch (error) {
      fail(m, error.code ?? 'IO');
      continue;
    }
    if (!info.isFile()) {
      fail(m, 'SPECIAL_FILE');
      continue;
    }
    if (latest === null || info.mtimeMs > latest) latest = info.mtimeMs;
    const size = Number(info.size);
    const allocated = !windows && typeof info.blocks === 'bigint' && info.blocks >= 0n ? Number(info.blocks) * 512 : null;
    m.files++;
    m.logicalBytes += size;
    if (allocated === null) m.allocatedBytes = m.uniqueAllocatedBytes = null;
    else if (m.allocatedBytes !== null) m.allocatedBytes += allocated;
    if (info.nlink > 1n) {
      m.hardlinks++;
      if (!info.ino || info.dev == null) {
        m.uniqueLogicalBytes = m.uniqueAllocatedBytes = null;
        fail(m, 'UNKNOWN_FILE_ID');
        continue;
      }
      const id = info.dev + ':' + info.ino;
      if (links.has(id)) continue;
      links.add(id);
    }
    if (m.uniqueLogicalBytes !== null) m.uniqueLogicalBytes += size;
    if (m.uniqueAllocatedBytes !== null) m.uniqueAllocatedBytes += allocated;
  }
  if (latest !== null) m.lastModifiedAt = new Date(Number(latest)).toISOString();
  return m;
}

// Reject a registered root reached through a link, including a junction in an ancestor.
function rootEntries(root) {
  let prefix = parse(root).root;
  for (const name of root.slice(prefix.length).split(sep)) {
    prefix = resolve(prefix, name);
    const info = stat(prefix);
    if (info.isSymbolicLink() || !info.isDirectory()) return null;
  }
  return fs.readdirSync(root).sort();
}

// unique* attributes shared files to the first occurrence across the input, never to reclaimable space.
export async function measureFiles(rows) {
  const paths = rows.map(({ path }) => {
    if (!isAbsolute(path) || /^[/\\]{2}/.test(path) || resolve(path) === parse(path).root) {
      throw Error('Caminho local absoluto de worktree obrigatório.');
    }
    return resolve(path);
  });
  const roots = new Set(paths.map(key));
  if (roots.size !== rows.length) throw Error('Worktree duplicada.');
  const links = new Set();
  return rows.map((row, index) => {
    const total = metrics();
    const candidates = [], sharedDependencies = [];
    const groups = Object.fromEntries([...Object.keys(requirements), 'private', 'git', 'other'].map(g => [g, metrics()]));
    let names;
    try {
      names = rootEntries(paths[index]);
      if (!names) fail(total, 'UNSAFE_ROOT');
    } catch (error) {
      fail(total, error.code ?? 'IO');
    }
    for (const name of names ?? []) {
      const group = classify(name);
      const path = paths[index] + sep + name;
      if (group==='dependencies') {
        try {
          if (stat(path).isSymbolicLink()) {
            const dest = resolve(paths[index],fs.readlinkSync(path));
            const source = paths.findIndex((base,i)=>i!==index && key(base+sep+'node_modules')===key(dest));
            if (source>=0 && rootEntries(paths[source]) && stat(dest).isDirectory() && !stat(dest).isSymbolicLink()) {
              sharedDependencies.push(rows[source].branch);
              continue; // Account at the registered owner. Never descend through this junction.
            }
          }
        } catch { /* scan reports inaccessible or unclassified links below. */ }
      }
      const part = scan(path, roots, links);
      merge(groups[group], part);
      merge(total, part);
      if (requirements[group] && part.files) {
        candidates.push({ name, group, ...part, usageEvidence: row.usageByName?.[name] ?? null,
          requirements: [...requirements[group], 'Confirmar vínculos, uso, retenção e autorização nominal.'] });
      }
    }
    return { ...row, ...total, groups, candidates, sharedDependencies };
  });
}
