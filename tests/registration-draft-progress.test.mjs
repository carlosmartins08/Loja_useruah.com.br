import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/registration-draft-progress.ts');
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const {
  INITIAL_REGISTRATION_PROGRESS,
  parseRegistrationProgress,
  serializeRegistrationProgress,
} = await import(moduleUrl);

test('registration progress defaults safely and restores only the supported step/persona values', () => {
  assert.deepEqual(parseRegistrationProgress(null), INITIAL_REGISTRATION_PROGRESS);
  assert.deepEqual(parseRegistrationProgress('{'), INITIAL_REGISTRATION_PROGRESS);
  assert.deepEqual(parseRegistrationProgress('{"step":2,"persona":"SOPRO"}'), { step: 2, persona: 'SOPRO' });
  assert.deepEqual(parseRegistrationProgress('{"step":3,"persona":"UNKNOWN"}'), { step: 1, persona: null });
  assert.deepEqual(parseRegistrationProgress('{"step":2,"persona":"UNKNOWN"}'), INITIAL_REGISTRATION_PROGRESS);
  assert.deepEqual(parseRegistrationProgress('{"step":2}'), INITIAL_REGISTRATION_PROGRESS);
});

test('only form steps are persisted and the completion step clears stale progress', () => {
  assert.equal(serializeRegistrationProgress({ step: 1, persona: null }), '{"step":1,"persona":null}');
  assert.equal(serializeRegistrationProgress({ step: 2, persona: 'FAROL' }), '{"step":2,"persona":"FAROL"}');
  assert.equal(serializeRegistrationProgress({ step: 3, persona: 'FAROL' }), null);
});
