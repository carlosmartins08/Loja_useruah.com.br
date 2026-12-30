import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { join, resolve } from 'node:path';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const operations = ['new','audit','stop','launch','offer','rollback','commit'];

function requirePilot(condition, code) {
  if (!condition) throw Error('04B_' + code);
}

// Private operator attestation, never sourced from the candidate or its environment.
export function readApproval(common) {
  try {
    const file = join(common,'useruah-04b-approval.json');
    const stat = lstatSync(file);
    if (stat.isFile() && stat.nlink === 1 && stat.size <= 4096)
      return JSON.parse(readFileSync(file,'utf8'));
  } catch { /* An unreadable approval grants nothing. */ }
  throw Error('04B_APPROVAL');
}

export function dedicatedCheckout(common) {
  const cwd = resolve('.');
  return process.platform === 'win32' && cwd === resolve(common,'..','..','useruah-d3') &&
    realpathSync(cwd) === cwd && !lstatSync(cwd).isSymbolicLink() &&
    !readdirSync(cwd).some(n=>/^\.env($|\.)/i.test(n) && n!=='.env.example') ? cwd : null;
}

// Next 15 generates these two exact changes while the isolated QA server runs.
export function generatedTypesOnly(status,git,read) {
  if (git('diff','--cached','--name-only','HEAD')) return false;
  for (const line of status.split(/\r?\n/)) {
    const match=/^M (next-env\.d\.ts|tsconfig\.json)$/.exec(line.trim());
    if (!match) return false;
    const file=match[1], original=git('show','HEAD:'+file), actual=read(file);
    if (file==='next-env.d.ts') {
      if (actual.replaceAll('\r\n','\n').trim()!==original.trim().replace('./.next/types/routes.d.ts','./.next-c2/types/routes.d.ts')) return false;
    } else {
      const expected=JSON.parse(original);
      expected.include.push('.next-c2/types/**/*.ts');
      if (!isDeepStrictEqual(JSON.parse(actual),expected)) return false;
    }
  }
  return true;
}

function readTypes(file) {
  const stat=lstatSync(file);
  requirePilot(stat.isFile() && stat.nlink===1 && stat.size<65536,'DIRTY');
  return readFileSync(file,'utf8');
}

export function authorizePilot(approval, operation, run, {checkout, git, docker, image, scenario, activeRun, read=readTypes, now=Date.now()}) {
  requirePilot(checkout && checkout === approval?.checkout,'WORKTREE');
  const {operations: allowed, head, tree, engineId, expiresAt, decision} = approval;
  requirePilot(typeof decision === 'string' && decision.trim() &&
    typeof expiresAt === 'string' && Date.parse(expiresAt)>now &&
    Array.isArray(allowed) && allowed.every(op=>operations.includes(op)) &&
    allowed.includes(operation) && (operation==='new'
      ? allowed.length===1 && approval.run===null && run===undefined
      : !allowed.includes('new') && typeof run==='string' && uuid.test(run) && approval.run===run),
    'APPROVAL');
  if (operation==='rollback' || operation==='commit')
    requirePilot(approval.scenario===operation,'SCENARIO');
  if (operation==='launch') {
    const required=['audit'];
    if (scenario==='rollback' || scenario==='commit') required.push(scenario);
    if (scenario!=='recover') required.push('offer');
    requirePilot(['journey','rollback','equal','distinct','loss','commit','recover'].includes(scenario) &&
      scenario===approval.scenario && required.every(op=>allowed.includes(op)), 'SCENARIO');
  }
  requirePilot(/^[a-f0-9]{40}$/.test(head) && /^[a-f0-9]{40}$/.test(tree) &&
    git('rev-parse','HEAD')===head && git('rev-parse','HEAD^{tree}')===tree &&
    (operation==='stop' || git('rev-parse','refs/remotes/origin/main')===head) &&
    git('rev-parse','--show-toplevel').replaceAll('\\','/')===checkout.replaceAll('\\','/'),
    'REVISION');
  git('merge-base','--is-ancestor','e9555d77bd1fbd095360cb8e85e2313a57e86bb8','HEAD');
  if (operation==='stop') git('merge-base','--is-ancestor','HEAD','refs/remotes/origin/main');
  const status=git('status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none');
  requirePilot((!status || (run && (activeRun===run || operation==='stop') && generatedTypesOnly(status,git,read))) &&
    !/^[a-zS] /m.test(git('ls-files','-v')), 'DIRTY');
  requirePilot(uuid.test(engineId) && approval.image===image &&
    docker('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}')==='npipe:////./pipe/dockerDesktopLinuxEngine' &&
    docker('info','--format','{{.OSType}}')==='linux' && docker('info','--format','{{.ID}}')===engineId &&
    docker('image','inspect','mysql:8.4.9','--format','{{.Id}}')===image,'IMAGE');
  return head;
}
