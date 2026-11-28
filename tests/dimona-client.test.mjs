import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(resolve(process.cwd(), 'lib/dimona-client.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const dimona = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

function withDimonaConfig(run, baseUrl = 'https://admin.camisadimona.com.br') {
  const originalBaseUrl = process.env.DIMONA_API_BASE_URL;
  const originalApiKey = process.env.DIMONA_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.DIMONA_API_BASE_URL = baseUrl;
  process.env.DIMONA_API_KEY = 'test-key';
  return Promise.resolve()
    .then(run)
    .finally(() => {
      if (originalBaseUrl === undefined) delete process.env.DIMONA_API_BASE_URL;
      else process.env.DIMONA_API_BASE_URL = originalBaseUrl;
      if (originalApiKey === undefined) delete process.env.DIMONA_API_KEY;
      else process.env.DIMONA_API_KEY = originalApiKey;
      globalThis.fetch = originalFetch;
    });
}

test('Dimona request uses the approved host, API key header, timeout and redirect rejection', async () => {
  await withDimonaConfig(async () => {
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({ data: [] }, { status: 200 });
    };

    const response = await dimona.dimonaPing();
    assert.equal(response.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://admin.camisadimona.com.br/api/v2/orders');
    assert.equal(calls[0].init.redirect, 'error');
    assert.equal(new Headers(calls[0].init.headers).get('api-key'), 'test-key');
    assert.ok(calls[0].init.signal instanceof AbortSignal);
  });
});

test('Dimona request rejects an unapproved host before making a network call', async () => {
  await withDimonaConfig(async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => { fetchCalls += 1; return Response.json({}); };

    const response = await dimona.dimonaPing();
    assert.deepEqual(response, { ok: false, status: 0, payload: { message: 'provider_unavailable' } });
    assert.equal(fetchCalls, 0);
  }, 'https://127.0.0.1');
});

test('Dimona request rejects HTTP even when the hostname is approved', async () => {
  await withDimonaConfig(async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => { fetchCalls += 1; return Response.json({}); };

    const response = await dimona.dimonaPing();
    assert.deepEqual(response, { ok: false, status: 0, payload: { message: 'provider_unavailable' } });
    assert.equal(fetchCalls, 0);
  }, 'http://admin.camisadimona.com.br');
});

test('Dimona request rejects a non-default port before making a network call', async () => {
  await withDimonaConfig(async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => { fetchCalls += 1; return Response.json({}); };

    const response = await dimona.dimonaPing();
    assert.deepEqual(response, { ok: false, status: 0, payload: { message: 'provider_unavailable' } });
    assert.equal(fetchCalls, 0);
  }, 'https://admin.camisadimona.com.br:8443');
});
