import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const cacheHeadersUrl = `data:text/javascript;base64,${Buffer.from(
  "export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };"
).toString('base64')}`;
const source = (await readFile(resolve(libRoot, 'admin-api/registration-action-response.ts'), 'utf8')).replace(
  "from '@/lib/http-cache'",
  `from '${cacheHeadersUrl}'`
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { createAdminRegistrationActionSuccessResponse } = await import(moduleUrl);

test('admin registration action response is minimal and private', async () => {
  const response = createAdminRegistrationActionSuccessResponse();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { ok: true });
});
