#!/usr/bin/env node
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

function splitNullDelimited(buffer) {
  return buffer
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((file) => file.replace(/\\/g, '/'));
}

export function getChangedFiles() {
  const changedFilesFile = process.env.CHANGED_FILES_FILE?.trim();

  if (process.env.GITHUB_EVENT_NAME === 'pull_request' && !changedFilesFile) {
    throw new Error('CHANGED_FILES_FILE is required for pull_request gates.');
  }

  if (changedFilesFile) {
    if (!fs.existsSync(changedFilesFile)) {
      throw new Error(`CHANGED_FILES_FILE does not exist: ${changedFilesFile}`);
    }
    return splitNullDelimited(fs.readFileSync(changedFilesFile));
  }

  const files = new Set();
  const commands = [
    ['diff', '--cached', '--name-only', '-z'],
    ['diff', 'HEAD', '--name-only', '-z'],
    ['ls-files', '--others', '--exclude-standard', '-z'],
  ];

  for (const args of commands) {
    try {
      for (const file of splitNullDelimited(execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'] }))) {
        files.add(file);
      }
    } catch {
      // Local invocations may run outside a Git checkout; CI PR invocations fail closed above.
    }
  }

  return [...files];
}

export function readPullRequestBody() {
  const prBodyFile = process.env.PR_BODY_FILE?.trim();
  if (!prBodyFile) throw new Error('PR_BODY_FILE is required to read pull request governance fields.');
  if (!fs.existsSync(prBodyFile)) throw new Error(`PR_BODY_FILE does not exist: ${prBodyFile}`);
  return fs.readFileSync(prBodyFile, 'utf8');
}

export function parsePrField(body, label) {
  const prefix = `- ${label}:`;
  const line = body.split(/\r?\n/).find((candidate) => candidate.trimStart().startsWith(prefix));
  if (!line) return '';
  return line.slice(line.indexOf(':') + 1).trim();
}
