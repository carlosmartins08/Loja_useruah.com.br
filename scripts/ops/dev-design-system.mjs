import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, createServer as createControl } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const host = '127.0.0.1:3312';
const pipe = '\\\\.\\pipe\\useruah-ds-' + createHash('sha256').update(root).digest('hex');
const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
  encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
}).trim();

export function verifySnapshot(snapshot, mode, expected) {
  const lines = snapshot.split(/\r?\n/);
  const sha = /^# branch\.oid ([a-f0-9]{40})$/.exec(lines[0])?.[1];
  if (!sha || (expected && expected !== sha) || !lines.includes('# branch.head feat/living-design-system'))
    throw Error('Branch ou SHA incompatível com a prévia.');
  if (mode !== 'work' && lines.some(line => !line.startsWith('# ')))
    throw Error('A prévia exige checkout limpo. Use o modo work para alterações locais.');
  return sha;
}

function checkout(mode, expected) {
  if (readdirSync('.').some(name => /^\.env($|\.)/i.test(name) && name !== '.env.example'))
    throw Error('Arquivo de ambiente incompatível com a prévia.');
  if (existsSync('.next-ds') && (lstatSync('.next-ds').isSymbolicLink() ||
      realpathSync('.next-ds') !== resolve('.next-ds'))) throw Error('Cache inválido.');
  return verifySnapshot(git('status', '--porcelain=v2', '--branch', '--no-ahead-behind'), mode, expected);
}

export function previewEnvironment(env, mode, sha) {
  const safe = Object.fromEntries(Object.entries(env).filter(([key]) =>
    /^(path|pathext|systemroot|windir|comspec|temp|tmp|userprofile|appdata|localappdata|home)$/i.test(key)));
  return { ...safe, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', QA_NEXT_DIST_DIR: '.next-ds',
    USERUAH_DS: mode, USERUAH_DS_SHA: sha };
}

// Next handles some development endpoints before middleware, including WebSocket upgrades.
export function permit(req, upgrade = false) {
  const h = req.headers;
  delete h.cookie;
  delete h.authorization;
  if (req.method !== 'GET' || h.host !== host || h['next-action'] !== undefined ||
      (h.origin !== undefined && h.origin !== 'http://' + host)) return false;
  if (upgrade) return req.url === '/_next/webpack-hmr' && h.origin === 'http://' + host &&
    h.upgrade?.toLowerCase() === 'websocket';
  if (h.upgrade !== undefined) return false;
  const path = req.url.split('?')[0];
  if (path.startsWith('/_next/static/')) return !/\\|%2f|%5c|%2e|\.\./i.test(path);
  return path === '/design-system' || /^\/qa\/fixture-(black|sand)\.svg$/.test(path) ||
    /^\/brand\/SVG\/logo-wordmark-(dark|light)\.svg$/.test(path);
}

function stop() {
  const socket = connect(pipe, () => socket.write('stop\n'));
  socket.setTimeout(5000, () => socket.destroy(Error('timeout')));
  socket.on('error', error => {
    if (error.code === 'ENOENT') console.log('Nenhuma prévia gerenciada neste checkout.');
    else { console.error('Falha ao consultar a prévia.'); process.exitCode = 1; }
  });
  socket.on('data', data => console.log(data.toString()));
}

async function main(mode) {
  if (process.platform !== 'win32' || realpathSync('.') !== root || !['start', 'work', 'stop'].includes(mode))
    throw Error('Use start, work ou stop na raiz da worktree de prévia no Windows.');
  if (mode === 'stop') return stop();
  if (process.versions.node.split('.')[0] !== '24' || realpathSync(git('rev-parse', '--show-toplevel')) !== root)
    throw Error('Confira a raiz do projeto e o Node 24.');
  const sha = checkout(mode);
  const env = previewEnvironment(process.env, mode, sha);
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  const types = 'next-env.d.ts';
  const original = readFileSync(types, 'utf8');
  const generated = original.replace('./.next/types/routes.d.ts', './.next-ds/types/routes.d.ts');
  if (original === generated || !lstatSync(types).isFile() || lstatSync(types).nlink !== 1 ||
      !JSON.parse(readFileSync('tsconfig.json', 'utf8')).include.includes('.next-ds/types/**/*.ts'))
    throw Error('Revise next-env.d.ts e tsconfig.json antes de iniciar.');
  function restoreTypes() {
    // Only undo the exact distDir substitution made by Next 15.5.
    if (lstatSync(types).isFile() && readFileSync(types, 'utf8') === generated) writeFileSync(types, original);
  }
  const control = createControl(socket => {
    socket.setTimeout(2000, () => socket.destroy());
    socket.on('error', () => socket.destroy());
    socket.once('data', data => {
      if (data.toString() !== 'stop\n') return socket.destroy();
      socket.end('Prévia encerrada.', () => process.exit(0));
    });
  });
  await new Promise((done, reject) => {
    control.once('error', reject);
    control.listen(pipe, done);
  });
  process.once('exit', restoreTypes);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(0));
  console.log(root, sha, mode === 'work' ? 'TRABALHO LOCAL • pode conter alterações sem commit' : 'Prévia limpa');
  const { default: next } = await import('next');
  const app = next({ dev: true, hostname: '127.0.0.1', port: 3312 });
  await app.prepare();
  restoreTypes();
  checkout(mode, sha);
  const handle = app.getRequestHandler();
  const server = createServer({ shouldUpgradeCallback: req => permit(req, true) }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!permit(req)) return res.writeHead(403).end();
    handle(req, res).catch(() => res.destroy());
  });
  server.on('error', () => { console.error('Porta 3312 indisponível.'); process.exit(1); });
  server.listen(3312, '127.0.0.1', () => console.log('http://' + host + '/design-system'));
  setInterval(() => {
    try { checkout(mode, sha); }
    catch { console.error('Checkout alterado ou inválido. Prévia encerrada.'); process.exit(1); }
  }, 5000);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.length === 3 && process.argv[2]).catch(error => {
    console.error(error.code ? 'Inicialização interrompida. Confira o checkout, dependências e prévia já ativa.' : error.message);
    process.exit(1);
  });
}
