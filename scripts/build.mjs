#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const npmCliPath = process.env.npm_execpath;
if (!npmCliPath) {
  console.error('npm_execpath is required. Invoke the build through `npm run build`.');
  process.exit(1);
}

const env = { ...process.env, CI: '1' };
const commands = [
  {
    label: 'utf8:check',
    command: process.execPath,
    args: [npmCliPath, 'run', 'utf8:check'],
  },
  {
    label: 'qa:product:guardrails',
    command: process.execPath,
    args: [npmCliPath, 'run', 'qa:product:guardrails'],
  },
  {
    label: 'next build',
    command: process.execPath,
    args: ['--trace-uncaught', resolve(process.cwd(), 'node_modules/next/dist/bin/next'), 'build'],
  },
];

for (const step of commands) {
  const result = spawnSync(step.command, step.args, { env, stdio: 'inherit' });

  if (result.error) {
    console.error(`Could not run ${step.label}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
