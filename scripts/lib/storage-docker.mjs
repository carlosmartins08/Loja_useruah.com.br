import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { image, privateEnv } from '../db/c1.mjs';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const idPattern = /^[a-f0-9]{64}$/;
const prefix = 'useruah-04b-';
const history = ['useruah-db2-20261222', 'useruah_db2_history_20261222',
  'loja_useruahcombr_mysql_data', 'loja_useruahcombr_default', 'useruah_mysql', 'useruah_adminer'];
const owned = name => /^(?:useruah[-_]|loja_useruahcombr_)/i.test(name);

function present(path, directory=false) {
  const stat = lstatSync(path,{throwIfNoEntry:false});
  if (!stat) return false;
  if (realpathSync(path)!==path || !(directory ? stat.isDirectory() : stat.isFile() && stat.nlink===1)) throw Error('PATH');
  return true;
}

function localRecords() {
  const records = new Map(), legacy = {};
  const trees = execFileSync('git',['--no-optional-locks','worktree','list','--porcelain','-z'],
    {cwd:root,env:privateEnv,stdio:'pipe',windowsHide:true,timeout:10000,encoding:'utf8'})
    .split('\0').filter(s=>s.startsWith('worktree ')).map(s=>resolve(s.slice(9)));
  if (!trees.length || !trees.includes(root)) throw Error('CHECKOUT');
  const parent = dirname(trees[0]);
  for (const tree of new Set(trees)) {
    // Only Git-registered local checkouts. Refuse links before inspecting descendants.
    const path = relative(parent,tree);
    if (!path || isAbsolute(path) || path.split(sep).includes('..')) throw Error('EXTERNAL');
    let current = parent;
    for (const part of path.split(sep)) {
      current = resolve(current,part);
      if (!present(current,true)) throw Error('CHECKOUT');
    }
    for (const key of ['c1','d3']) {
      const dir = resolve(tree,'.'+key);
      if (!present(dir,true)) continue;
      const state = present(resolve(dir,'state.json'));
      const file = resolve(dir,'container');
      const hasId = present(file);
      if (state || hasId) {
        if (!state || legacy[key] || (key==='c1' && !hasId)) throw Error('PROFILE');
        legacy[key] = true;
        if (hasId) {
          if (lstatSync(file).size!==64) throw Error('ID');
          const id = readFileSync(file,'utf8');
          if (!idPattern.test(id)) throw Error('ID');
          legacy[key] = id;
        }
      }
      const base = resolve(dir,'04b');
      if (key==='c1' && present(base,true)) readRuns(base,records);
    }
  }
  return {records,legacy};
}

function readRuns(base,records) {
  for (const run of readdirSync(base)) {
    const duplicate = records.has(run);
    records.set(run, null);
    if (duplicate) continue;
    if (!uuid.test(run)) continue;
    const dir = resolve(base,run);
    const file = resolve(dir,'container.json');
    try {
      if (!present(dir,true) || !present(file) || lstatSync(file).size !== 66) continue;
      const id = JSON.parse(readFileSync(file,'utf8'));
      if (idPattern.test(id)) records.set(run,id);
    } catch { /* An interrupted reservation still occupies a slot. */ }
  }
}

function docker(...args) {
  return execFileSync('docker',['--context','desktop-linux',...args], {
    env:privateEnv, encoding:'utf8', windowsHide:true, timeout:60000, stdio:'pipe',
  }).trim();
}

const lines = output => output ? output.split(/\r?\n/) : [];
const labels = key => ['useruah.04b','useruah.c1','useruah.d3','com.docker.compose.project']
  .map(label => '{{json (index '+key+' "'+label+'")}}').join(',');
const formats = {
  container: '[{{json .Name}},{{json .Id}},{{json .Image}},{{json .State.Status}},' +
    '[{{range .Mounts}}{{if eq .Type "volume"}}[{{json .Name}},{{json .Destination}}],{{end}}{{end}}null],' +
    '{{json (index .HostConfig.PortBindings "3306/tcp")}},'+labels('.Config.Labels')+']',
  volume: '[{{json .Name}},{{json .Driver}},{{len .Options}},'+labels('.Labels')+']',
  network: '[{{json .Name}},{{json .Id}},{{json .Driver}},'+labels('.Labels')+']',
};

function inspect(kind, names) {
  const keys = [...names];
  if (!keys.length) return [];
  if (keys.some(name => !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name))) throw Error('NAME');
  return lines(docker(kind,'inspect','--format',formats[kind],...keys)).map(line => {
    const parts = JSON.parse(line);
    const [run,c1,d3,project] = parts.splice(-4);
    const [name,id,driver,state,mounts,bindings] = parts;
    const common = {name:name.replace(/^\//,''),run,c1,d3,project};
    if (kind === 'volume') return {...common,driver:id,options:driver};
    if (kind === 'network') return {...common,id,driver};
    return {...common,id,image:driver,state,mounts:mounts.filter(Boolean),bindings};
  });
}

// Ask Docker for selected columns only. Never retrieve Config.Env, commands or bind sources.
export function projectNames(kind, execute = docker) {
  // Repeated Docker label filters are conjunctive. Test alternatives in the CLI template.
  const relevant = ['(.Label "useruah.04b")','(.Label "useruah.c1")','(.Label "useruah.d3")',
    '(eq (.Label "useruah.project") "useruah")',
    '(eq (.Label "com.docker.compose.project") "useruah_c1" "useruah_d3" "loja_useruahcombr")'];
  const field = kind==='container' ? '.Names' : '.Name';
  const format = '{{'+field+'}} {{if or '+relevant.join(' ')+'}}1{{else}}0{{end}}';
  const rows = lines(execute(kind,'ls',...(kind==='container'?['-a']:[]),'--format',format));
  const names = new Set();
  for (const row of rows) {
    const [name,matched] = row.split(' ');
    if (!['0','1'].includes(matched)) throw Error('LABELS');
    if (matched==='1' || owned(name)) names.add(name);
  }
  return names;
}

function collect() {
  if (execFileSync('docker',['context','show'],{env:privateEnv,encoding:'utf8',timeout:10000,windowsHide:true,stdio:'pipe'}).trim() !== 'desktop-linux' ||
      docker('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}') !== 'npipe:////./pipe/dockerDesktopLinuxEngine')
    throw Error('CONTEXT');
  const engineId = docker('info','--format','{{.ID}}');
  if (!uuid.test(engineId)) throw Error('ENGINE');
  const df = docker('system','df','-v','--format',
    '{{range .Volumes}}v {{.Name}} {{.Size}} {{.Links}}{{println}}{{end}}'+
    '{{range .Containers}}c {{.Names}} {{.ID}} {{.Size}}{{println}}{{end}}'+
    '{{range .Images}}i {{.ID}} {{.SharedSize}} {{.UniqueSize}}{{println}}{{end}}');
  const volumes = new Map(), containers = new Map(), images = new Map();
  for (const line of lines(df)) {
    const [type,name,a,b] = line.split(' ');
    if (type === 'v') volumes.set(name,{size:a,links:Number(b)});
    if (type === 'c') containers.set(name,{id:a,size:b});
    if (type === 'i') images.set(name,{shared:a,unique:b});
  }
  const volumeNames = projectNames('volume');
  const containerNames = projectNames('container');
  const networkNames = projectNames('network');
  if ([...volumes.keys()].some(n=>owned(n) && !volumeNames.has(n)) ||
      [...containers.keys()].some(n=>owned(n) && !containerNames.has(n))) throw Error('SNAPSHOT');
  const projectImages = lines(docker('image','ls','-a','--no-trunc','--filter','label=useruah.project=useruah','--format','{{.ID}}'));
  return {
    engineId, projectImages, volumes:inspect('volume',volumeNames).map(v => ({...v,...volumes.get(v.name)})),
    containers:inspect('container',containerNames).map(c => ({...c,size:
      containers.get(c.name)?.id === c.id ? containers.get(c.name).size : undefined})),
    networks:inspect('network',networkNames), images,
  };
}

function bytes(value) {
  const m = /^(\d+(?:\.\d+)?)(B|kB|MB|GB|TB)$/.exec(value);
  if (!m) return NaN;
  return Math.round(Number(m[1]) * 1000 ** ['B','kB','MB','GB','TB'].indexOf(m[2]));
}

export function reconcileDocker(records, {engineId,containers,volumes,networks,images,projectImages=[]}, legacy) {
  const issues = new Set(), resources = [], active = new Set(), runs = new Set();
  const check = (ok,issue) => { if (!ok) issues.add(issue); };
  const add = (kind,name,id,purpose,amount,details={}) => {
    check(Number.isSafeInteger(amount),'DOCKER_SIZE');
    resources.push({kind,name,id,purpose,bytes:Number.isSafeInteger(amount)?amount:0,...details});
  };
  for (const [run,id] of records) {
    check(uuid.test(run) && idPattern.test(id),'04B_RECORD');
    if (uuid.test(run)) runs.add(run);
  }
  function purposeOf(row) {
    const {name,run} = row;
    if (name.startsWith(prefix) || run) {
      const suffix = name.slice(prefix.length);
      if (uuid.test(suffix)) runs.add(suffix);
      if (uuid.test(run)) runs.add(run);
      check(uuid.test(run) && name === prefix+run,'04B_LABEL');
      return '04b';
    }
    if (history.includes(name)) return 'history';
    const match = /^useruah_(c1|d3)_(mysql|mysql_data|isolated)$/.exec(name);
    if (match) return match[1];
    issues.add('DOCKER_UNKNOWN');
    return 'shared';
  }
  for (const c of containers) {
    const purpose = purposeOf(c);
    const run = purpose === '04b' && uuid.test(c.run) ? c.run : undefined;
    if (run && c.state !== 'exited') active.add(run);
    add('container',c.name,c.id,purpose,bytes(c.size),{run,state:c.state,image:c.image});
    if (['04b','c1','d3'].includes(purpose)) {
      const port = {c1:'33317',d3:'33316','04b':'33318'}[purpose];
      check(c.image === image && c.bindings?.length === 1 && c.bindings[0].HostIp === '127.0.0.1' &&
        c.bindings[0].HostPort === port && c.mounts.length === 1,'DOCKER_IDENTITY');
      if (!run) check(c.project === 'useruah_'+purpose && c.name === c.project+'_mysql','COMPOSE_IDENTITY');
    }
    for (const [name] of c.mounts) check(volumes.some(v => v.name === name),'DOCKER_MISSING_VOLUME');
  }
  for (const v of volumes) {
    const purpose = purposeOf(v);
    const consumers = containers.filter(c => c.mounts.some(([name]) => name === v.name));
    const run = purpose === '04b' && uuid.test(v.run) ? v.run : undefined;
    add('volume',v.name,v.name,purpose,bytes(v.size),{run,links:v.links,orphan:v.links===0});
    check(v.driver==='local' && !v.options && v.links === consumers.length,'DOCKER_VOLUME');
    if (purpose !== 'history' || v.links) {
      const c = consumers[0];
      check(consumers.length===1 && c.mounts.some(([name,path]) =>
        name===v.name && path==='/var/lib/mysql'),'DOCKER_MOUNT');
      if (purpose==='c1' || purpose==='d3') check(idPattern.test(v[purpose]) &&
        c?.[purpose] === v[purpose] && v.name === c.name+'_data','COMPOSE_OWNER');
      if (purpose==='04b') check(c?.name===v.name,'04B_MOUNT');
    }
  }
  for (const run of runs) {
    const cs = containers.filter(c=>c.run===run), vs = volumes.filter(v=>v.run===run);
    check(cs.length===1 && vs.length===1 && cs[0].id===records.get(run),'04B_PAIR');
  }
  for (const n of networks) {
    const purpose = purposeOf(n);
    if (purpose==='c1' || purpose==='d3') check(n.project==='useruah_'+purpose &&
      n.name===n.project+'_isolated' && n.driver==='bridge','COMPOSE_NETWORK');
    add('network',n.name,n.id,purpose,0);
  }
  if (legacy) {
    for (const key of ['c1','d3']) {
      const name = 'useruah_'+key;
      const c = containers.find(row=>row.name===name+'_mysql');
      check(Boolean(legacy[key])===Boolean(c) && Boolean(c)===networks.some(n=>n.name===name+'_isolated') &&
        Boolean(c)===volumes.some(v=>v.name===name+'_mysql_data') &&
        ((key==='d3' && legacy.d3===true) || legacy[key]===c?.id),'DOCKER_LEGACY');
    }
  }
  const ids = new Set(containers.map(c=>c.image));
  for (const id of projectImages) {
    check(ids.has(id) || id===image,'DOCKER_UNKNOWN_IMAGE');
    ids.add(id);
  }
  if (images.has(image)) ids.add(image);
  for (const id of ids) {
    const entry = images.get(id);
    const shared = bytes(entry?.shared);
    check(ids.size === 1 || shared === 0,'DOCKER_SHARED_LAYERS');
    add('image',id===image?'mysql:8.4.9':id,id,'shared',bytes(entry?.unique)+shared,{sharedBytes:shared});
  }
  // Storage accounting never grants mutation rights. The D3 controller must identify(state).
  const d3Identity = !legacy?.d3 ? 'absent' : legacy.d3===true ? 'partial' : 'id';
  return {d3Identity,d3RequiresIdentify:Boolean(legacy?.d3),complete:!issues.size,issues:[...issues],estimated:true,engineId,resources,
    upperBytes:resources.reduce((sum,r)=>sum+r.bytes+(r.bytes?Math.ceil(r.bytes/1000):0),0),
    bytes:resources.reduce((sum,r)=>sum+r.bytes,0),runs:[...runs].sort(),activeRuns:[...active].sort()};
}

export function dockerInventory() {
  let records;
  try {
    const local = localRecords();
    records = local.records;
    return reconcileDocker(records,collect(),local.legacy);
  } catch {
    return {complete:false,issues:[records?'DOCKER_METADATA':'04B_REGISTRY'],estimated:true,
      bytes:0,resources:[],runs:[...(records?.keys() ?? [])].filter(run=>uuid.test(run)),activeRuns:[]};
  }
}
