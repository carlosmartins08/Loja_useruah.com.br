#!/usr/bin/env node
import { recoveryDomain } from '../lib/impact-04b.mjs';
import { getChangedFiles } from '../lib/pr-gate-context.mjs';
import { spawnSync } from 'node:child_process';

const npmCliPath = process.env.npm_execpath;
if (!npmCliPath) {
  console.error('npm_execpath is required. Invoke this gate through `npm run pr:premerge`.');
  process.exit(1);
}

const completedChecks = [];

function runNpmScript(scriptName) {
  const env = {
    ...process.env,
    ...(scriptName === 'pr:impact' ? { EXECUTED_CHECKS: completedChecks.join(',') } : {}),
  };
  const result = spawnSync(process.execPath, [npmCliPath, 'run', scriptName], {
    env,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`Could not run npm script ${scriptName}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  if (scriptName !== 'pr:impact') completedChecks.push(scriptName);
}

runNpmScript('check');
runNpmScript('pr:gate');
if (process.env.GITHUB_ACTIONS !== 'true' && getChangedFiles().some(file =>
  /^(scripts\/(lib\/storage-|ops\/storage)|tests\/storage-|docker-compose\.(c1|dev)|scripts\/db\/(c1|d3|c2|p04|visual))/.test(file))) {
  runNpmScript('test:storage-governance');
}
if (getChangedFiles().some((file) => recoveryDomain.patterns.some((pattern) => pattern.test(file)))) {
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_EVENT_NAME === 'pull_request') {
    if (process.env.RECOVERY_04B_OUTCOME !== 'success') {
      throw new Error('Required test:04b step did not succeed.');
    }
    completedChecks.push('test:04b');
  } else {
    runNpmScript('test:04b');
  }
}
runNpmScript('pr:impact');
