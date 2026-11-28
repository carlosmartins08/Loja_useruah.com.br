#!/usr/bin/env node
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
runNpmScript('pr:impact');
