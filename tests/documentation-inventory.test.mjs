import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path/posix';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
}).split('\0').filter((file) => file && existsSync(file));
const documents = files.filter((file) => file.startsWith('docs/') || /\.md$/i.test(file));

test('each document has exactly one classification and each entry has a target', () => {
  const inventory = read('docs/DOCS_CLASSIFICATION.md')
    .split('## Classificacao oficial\n')[1].split('## Regras anti-dupla autoridade')[0];
  const rules = [...inventory.matchAll(/^- \x60([^\x60]+)\x60/gm)].map((match) => match[1]);
  const matches = (rule, file) => rule.endsWith('/**') ? file.startsWith(rule.slice(0, -2)) : file === rule;
  for (const file of documents) {
    assert.equal(rules.filter((rule) => matches(rule, file)).length, 1, file);
  }
  for (const rule of rules) {
    assert.ok(documents.some((file) => matches(rule, file)), rule);
  }
});

test('inline Markdown links resolve to repository paths with matching case', () => {
  const targets = new Set(files);
  for (const file of files) {
    for (let dir = path.dirname(file); dir !== '.'; dir = path.dirname(dir)) targets.add(dir);
  }
  const broken = [];
  for (const file of documents.filter((name) => name.endsWith('.md'))) {
    const source = read(file).replace(/^\x60{3}.*?^\x60{3}\s*$/gms, '');
    for (const [, url] of source.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:https?:|mailto:|#)/i.test(url)) continue;
      const local = decodeURIComponent(url.split(/[?#]/)[0]);
      const target = path.normalize(path.join(path.dirname(file), local)).replace(/\/$/, '');
      if (!targets.has(target)) broken.push(file + ' → ' + url);
    }
  }
  assert.deepEqual(broken, []);
});
