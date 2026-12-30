import { pathToFileURL } from 'node:url';
import { dockerInventory } from '../lib/storage-docker.mjs';
import { measureFiles } from '../lib/storage-files.mjs';
import { worktrees } from '../lib/storage-worktrees.mjs';
import { commonDirectory, inspectBudget, reservation } from '../lib/storage-reservation.mjs';
import { limits } from '../lib/storage-policy.mjs';

export function summarizeAreas(areas) {
  const classes = {}, warnings = [], over = [];
  let logicalBytes = 0, allocatedBytes = 0, auditBytes = 0;
  for (const row of areas) {
    classes[row.classification] = (classes[row.classification] ?? 0) + 1;
    logicalBytes += row.logicalBytes;
    if (row.branch?.startsWith('audit/')) auditBytes += row.logicalBytes;
    allocatedBytes = allocatedBytes == null || row.uniqueAllocatedBytes == null ? null :
      allocatedBytes + row.uniqueAllocatedBytes;
    for (const item of row.candidates) {
      const limit = limits[item.group === 'builds' ? 'build' : item.group];
      if (!limit || item.logicalBytes < limit * limits.warning) continue;
      (item.logicalBytes > limit ? over : warnings).push({branch:row.branch,group:item.group,
        name:item.name,logicalBytes:item.logicalBytes,limit});
    }
  }
  return {count:areas.length, classes, logicalBytes, allocatedBytes, auditBytes, warnings, over};
}

export async function diagnose(action, target, {
  collect = dockerInventory, directory = commonDirectory, list = worktrees, measure = measureFiles,
} = {}) {
  const dir = directory();
  const docker = collect();
  const lock = reservation(dir);
  const request = action === 'check' ? {purpose:target,create:target==='04b' ||
    !docker.resources.some(r=>r.kind==='volume' && r.purpose===target)} : {};
  const budget = inspectBudget(docker,request,dir);
  const report = {version:1, measuredAt:new Date().toISOString(), action, target, docker, budget,
    reservation:lock, runLimit:limits.runs, status:docker.complete ? budget.status : 'incomplete'};
  if (action === 'inventory') {
    report.areas = await measure(await list());
    report.summary = summarizeAreas(report.areas);
    if (report.areas.some(a=>a.incomplete || !a.complete)) report.status='incomplete';
    else if (report.status==='ok' && (report.summary.warnings.length || report.summary.over.length))
      report.status='warning';
  }
  return report;
}

function print(report) {
  const { docker, budget, summary, areas } = report;
  console.log('UseRuah ·',report.status,'·',report.measuredAt);
  console.log('Docker local (bytes)',docker.complete ? docker.bytes : 'incompleto','/ limite',budget.limitBytes,
    '· previsão conservadora',budget.projectedBytes);
  console.log('Por finalidade (bytes)',budget.byPurpose);
  console.log('Identidade D3',docker.d3Identity ?? 'indeterminada');
  console.log('04B',docker.runs.length,'/',report.runLimit,'· ativos',docker.activeRuns.length);
  console.log('Capacidade física verificável (bytes)',budget.freeBytes ?? 'indeterminada');
  console.log([...docker.issues,...budget.warnings,...budget.blocked].join(' '));
  if (summary) {
    console.log(summary);
    console.table(areas.map(({branch,classification,logicalBytes,complete}) =>
      ({branch,classification,logicalBytes,complete})));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action,...args] = process.argv.slice(2);
  const json = args.includes('--json');
  const params = args.filter(a=>a!=='--json');
  const target = action==='check' ? params[0] ?? '04b' : undefined;
  try {
    if (!['status','inventory','check'].includes(action) || params.length > (target ? 1 : 0) ||
        (target && !['04b','c1','d3'].includes(target))) throw Error('COMMAND');
    const report = await diagnose(action,target);
    if (json) console.log(JSON.stringify(report));
    else print(report);
    process.exitCode = {ok:0,warning:0,blocked:2,incomplete:3}[report.status];
  } catch {
    console.log(json ? '{"version":1,"status":"incomplete","reason":"STORAGE_DIAGNOSTIC"}' :
      'STORAGE_DIAGNOSTIC · diagnóstico incompleto. Nenhuma alocação autorizada.');
    process.exitCode = 3;
  }
}
