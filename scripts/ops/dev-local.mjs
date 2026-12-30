import { execFileSync, spawn } from 'node:child_process';
import { storageErrorCode } from '../lib/storage-errors.mjs';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { basename, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const home = 'http://127.0.0.1:3311';
const root = fileURLToPath(new URL('../../', import.meta.url));
const messages = {
  ROOT: 'Abra o atalho Iniciar UseRuah na pasta useruah-c1.',
  VERSION: 'Versão divergente ou checkout alterado. Confira branch, base e arquivos antes de reiniciar.',
  VISUAL_DB_START_UNCERTAIN: 'Partida do MySQL sem confirmação. Confira o contêiner C1 e a porta 33317 antes de repetir. Nenhuma parada automática.',
  ENV: 'Configuração herdada ou arquivo .env incompatível. Use um terminal limpo.',
  DEPS: 'Confira Node 24 e as dependências do lockfile. Nenhum pacote foi instalado.',
  DOCKER: 'Abra o Docker Desktop no contexto local desktop-linux e tente novamente.',
  PORT: 'Porta 3311 ocupada ou outra inicialização em curso. Nenhum processo externo será encerrado.',
  PRIVATE: 'Confira a pasta privada do perfil local e suas permissões.',
  APP: 'O servidor visual não respondeu como esperado. Confira npm run dev:status.',
  CATALOG: 'Produto de teste indisponível ou não publicado. O catálogo precisa de verificação.',
  DATA: 'Catálogo temporariamente indisponível. Verifique o MySQL antes de repetir.',
  VISUAL_DB_SETUP_REQUIRED: 'O leitor do catálogo ainda não foi preparado.',
  VISUAL_DB_STOP_UNSAFE: 'O MySQL foi mantido. Confira clientes ativos e a identidade do contêiner.',
  CODE: 'Solicite o código em um terminal local com a aplicação aberta.',
  COMMAND: 'Use npm run dev:local, dev:status, dev:code ou dev:stop.',
};
function check(ok, reason) { if (!ok) throw Error(reason); }
function report(error) {
  process.exitCode = 1;
  const storage = storageErrorCode(error);
  if (storage) return console.error(storage);
  const code = Object.hasOwn(messages,error?.message) || /^VISUAL_DB_[A-Z_]+$/.test(error?.message)
    ? error.message : 'APP';
  console.error('UseRuah [' + code + '] ' + (messages[code] ??
    'Confira o contêiner C1, a porta 33317 e o acesso do leitor no runbook. Não use a porta 3306.'));
}
const run = (cmd, args) => execFileSync(cmd,args,{encoding:'utf8',windowsHide:true,
  stdio:['ignore','pipe','pipe'],timeout:12000}).trim();
const git = (...args) => run('git',args);
const read = file => JSON.parse(readFileSync(file,'utf8'));

export function checkVersion({branch,head,base,remote,dirty,descendant}) {
  check(base===remote && /^[a-f0-9]{40}$/.test(base) && descendant &&
    ((branch==='main' && head===base) || branch==='fix/local-development-bootstrap'), 'VERSION');
  check(!dirty && /^[a-f0-9]{40}$/.test(head),'VERSION');
}
// One local Git snapshot per interval, never one command per HTTP request.
export function assertCheckout({head,branch}, snapshot) {
  const lines=snapshot.split(/\r?\n/);
  check(lines.includes('# branch.oid '+head) && lines.includes('# branch.head '+branch) &&
    lines.every(line=>line.startsWith('# ')), 'VERSION');
}
function verifyCheckout(info) {
  assertCheckout(info,git('--no-optional-locks','status','--porcelain=v2','--branch','--no-ahead-behind'));
}

export function remoteStatus(local, query) {
  try {
    const ref=query().trim().match(/^([a-f0-9]{40})\s+refs\/heads\/main$/);
    if(ref)return ref[1]===local?'aligned':'different';
  } catch { /* offline, timeout or missing authentication */ }
  return 'unknown';
}

function diagnoseRemote() {
  const local=git('rev-parse','main');
  const state=remoteStatus(local,()=>execFileSync('git',['ls-remote','--exit-code','--heads','origin','refs/heads/main'],{
    encoding:'utf8',windowsHide:true,timeout:12000,stdio:['ignore','pipe','pipe'],
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'},
  }));
  console.log('main local '+local+' • '+{
    aligned:'igual à main remota.',
    different:'diferente da main remota. Revise o histórico antes de atualizar.',
    unknown:'não foi possível confirmar a main remota. Operação offline preservada.',
  }[state]);
  if(state!=='aligned')process.exitCode=state==='different'?1:2;
}

function version() {
  const branch=git('branch','--show-current'), head=git('rev-parse','HEAD');
  const base=git('rev-parse','main'), remote=git('rev-parse','origin/main');
  const dirty=!!git('--no-optional-locks','status','--porcelain');
  let descendant=false;
  try { git('merge-base','--is-ancestor',base,head); descendant=true; } catch { /* reject below */ }
  checkVersion({branch,head,base,remote,dirty,descendant});
  return {branch,head};
}

export function cleanEnvironment(env,files) {
  check(!files.some(n=>/^\.env($|\.)/i.test(n) && n!=='.env.example') &&
    !Object.keys(env).some(k=>/^(DATABASE_URL|PAYMENT_PERSISTENCE|AUTH_SESSION_SECRET|QA_NEXT_DIST_DIR|DOCKER_HOST|DOCKER_CONTEXT|PORT|NEXT_PUBLIC_USERUAH_VISUAL|USERUAH_.*)$/i.test(k)) &&
    !['APP_ENV','NODE_ENV','APP_ENVIRONMENT','DEPLOY_ENV','VERCEL_ENV'].some(k=>
      /^(prod|production|hml|homolog|homologacao|staging|stage|preview)$/i.test(env[k]?.trim()??'')), 'ENV');
}
function preflight() {
  const info=version();
  console.log('UseRuah visual • '+process.cwd()+'\n'+info.branch+' • '+info.head+
    (info.branch==='main'?' • main local':' • prévia operacional')+'\nReferência origin/main local. Atualização remota não consultada.');
  cleanEnvironment(process.env,readdirSync('.'));
  try {
    const lock=read('package-lock.json').packages;
    const pkg=read('package.json');
    check(process.versions.node.split('.')[0]==='24','DEPS');
    for (const [name,range] of Object.entries({...pkg.dependencies,...pkg.devDependencies})) {
      const dir='node_modules/'+name;
      check((lock[''].dependencies?.[name]??lock[''].devDependencies?.[name])===range &&
        lock[dir]?.version===read(dir+'/package.json').version,'DEPS');
    }
    check(!existsSync('.next') || realpathSync('.next')===resolve('.next'),'DEPS');
  } catch { throw Error('DEPS'); }
  try {
    check(run('docker',['context','show'])==='desktop-linux' &&
      run('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'])==='npipe:////./pipe/dockerDesktopLinuxEngine' &&
      run('docker',['version','--format','{{.Server.Os}}'])==='linux','DOCKER');
  } catch { throw Error('DOCKER'); }
  return info;
}

function privateRoot() {
  check(process.platform==='win32' && realpathSync('.')===realpathSync(root) &&
    basename(process.cwd())==='useruah-c1' && realpathSync(git('rev-parse','--show-toplevel'))===realpathSync('.'),'ROOT');
  check(existsSync('.c1') && realpathSync('.c1')===resolve('.c1') && !lstatSync('.c1').isSymbolicLink(),'PRIVATE');
  const acl=run('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '$a=Get-Acl -LiteralPath .c1; $me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; '+
    'if($a.AreAccessRulesProtected -and !($a.Access | Where-Object {$_.AccessControlType -eq "Allow" -and $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin @($me,"S-1-5-18","S-1-5-32-544")})){"OK"}']);
  check(acl==='OK','PRIVATE');
}

// Control belongs to this checkout. The pipe name is scoped to the private local
// credential, never advertised in the page or passed on the command line.
function channel() {
  if(!existsSync('.c1/visual.json'))return null;
  const file=lstatSync('.c1/visual.json');
  check(file.isFile() && file.nlink===1,'PRIVATE');
  const {session}=read('.c1/visual.json');
  check(/^[a-f0-9]{64}$/.test(session),'PRIVATE');
  return '\\\\.\\pipe\\useruah-'+createHash('sha256').update(process.cwd()+session).digest('hex');
}
function command(pipe,action) {
  if(!pipe) return null;
  return new Promise((done,reject)=>{
    const stream=connect(pipe,()=>stream.write(action+'\n'));
    let reply='';
    stream.setTimeout(65000,()=>stream.destroy(Error('APP')));
    stream.on('data',buf=>{reply+=buf; if(reply.length>512)stream.destroy(Error('APP'));});
    stream.on('error',e=>e.code==='ENOENT'?done(null):reject(Error('APP')));
    stream.on('end',()=>done(reply.trim()));
  });
}
function listen(server,opts) {
  return new Promise((done,reject)=>{
    server.once('error',()=>reject(Error('PORT')));
    server.listen(opts,done);
  });
}

export async function probe(sha, request=fetch) {
  const reply=await request(home+'/api/experimental/visual/status',{redirect:'error',signal:AbortSignal.timeout(35000)});
  const data=await reply.json();
  check(reply.ok,data.error==='catalog'?'CATALOG':'DATA');
  check(data.profile==='visual' && data.sha===sha,'VERSION');
  return data.offer;
}
function show(offer,open) {
  console.log('MySQL 8.4.9 • 33317 • catálogo sintético somente leitura • compra bloqueada');
  if(offer!=='active')console.warn('Oferta vencida ou ausente. Solicite uma nova revisão sintética. Nenhuma renovação automática.');
  console.log('UseRuah pronto • '+home+'\nIdentificação opcional: npm run dev:code em outro terminal. Encerrar: npm run dev:stop');
  if(open) spawn('explorer.exe',[home],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.warn('Abra a URL acima.'));
}

async function launch(pipe,info,db,open) {
  let child,closed,stopping,monitor,ready=false,retiring=false;
  const server=createServer(socket=>{
    socket.setTimeout(65000,()=>socket.destroy());
    socket.on('error',()=>socket.destroy());
    socket.once('data',async data=>{
      if (data.toString()==='stop\n' && (ready || retiring)) {
        try { await stop();socket.end('stopped'); }
        catch(error){report(error);socket.end('failed');}
      } else socket.end(ready && !retiring ? info.branch+'@'+info.head : 'busy');
    });
  });
  function stop(){
    retiring=true;
    clearInterval(monitor);
    return stopping??=Promise.resolve().then(async()=>{
        if(child?.pid && child.exitCode===null && !child.signalCode){
          // Only the still-live CLI created by this supervisor and its children.
          try { run('taskkill.exe',['/PID',String(child.pid),'/T','/F']); }
          catch {
            await Promise.race([closed,wait(500)]);
            check(child.exitCode!==null || child.signalCode,'APP');
          }
          await closed;
        }
        const stopped=await db.stop();
        console.log(stopped?'Aplicação e MySQL visual encerrados.':'Aplicação encerrada. MySQL preexistente preservado.');
        if(server.listening)server.close();
    }).catch(error=>{
      // Keep the private control channel for a safe retry after a refusal.
      stopping=undefined;
      throw error;
    });
  }
  try {
    await listen(server,pipe);
    child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3311'],
      {env:{...db.env,USERUAH_VISUAL_SHA:info.head,USERUAH_DESIGN_VISUAL:'1',NEXT_PUBLIC_USERUAH_VISUAL:'1'},windowsHide:true,stdio:'inherit'});
    closed=new Promise(done=>{child.once('error',done);child.once('exit',done);});
    for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.once(signal,()=>stop().catch(report));
    for(let i=0;;i++) {
      check(child.exitCode===null && child.pid && !stopping && i<90,'APP');
      try {
        const offer=await probe(info.head);
        check((await fetch(home,{redirect:'error',signal:AbortSignal.timeout(40000)})).ok,'APP');
        verifyCheckout(info);
        monitor=setInterval(()=>{
          try { verifyCheckout(info); }
          catch {
            report(Error('VERSION'));
            stop().catch(report);
          }
        },5000);
        ready=true;
        show(offer,open);
        break;
      } catch(e) {
        if(e.cause?.code!=='ECONNREFUSED')throw e;
        await wait(500);
      }
    }
    await closed;
    if(!retiring)throw Error('APP');
  } finally {
    if(!retiring)await stop();
  }
}

export async function main(action,open=false) {
  check(['start','status','stop','code','setup','remote'].includes(action),'COMMAND');
  privateRoot();
  if(action==='remote')return diagnoseRemote();
  const pipe=channel();
  const current=await command(pipe,action==='stop'?'stop':'status');
  if(action==='stop'){
    check(current===null || current==='stopped',current==='failed'?'VISUAL_DB_STOP_UNSAFE':'PORT');
    console.log(current?'UseRuah encerrado.':'Nenhuma instância gerenciada. Portas externas preservadas.');
    return;
  }
  const info=preflight();
  if(current){
    check(current===info.branch+'@'+info.head,current==='busy'?'PORT':'VERSION');
    const offer=await probe(info.head);
    verifyCheckout(info);
    if(action==='code'){
      check(process.stdout.isTTY,'CODE');
      const {issueCode}=await import('../db/visual-code.mjs');
      console.log('Consumidor A • uso único • cinco minutos • '+issueCode());
    } else show(offer,open);
    return true;
  }
  check(action!=='code','CODE');
  if(action!=='status'){
    const test=createServer();
    await listen(test,{host:'127.0.0.1',port:3311});
    await new Promise(done=>test.close(done));
  }
  const {visualDatabase}=await import('../db/visual.mjs');
  if(action==='start')check(pipe,'VISUAL_DB_SETUP_REQUIRED');
  const db=await visualDatabase(action,info.branch);
  if(action==='start'){
    return launch(pipe,info,db,open);
  }
  console.log('Aplicação parada. MySQL visual '+(db.env?'validado.':'parado.')+
    (existsSync('.c1/visual.json')?'':' Preparação pendente.'));
  await db.stop();
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,action,option,...rest]=process.argv;
  main(rest.length || (option && (option!=='--open'||action!=='start'))?'invalid':action,!!option).catch(report);
}
