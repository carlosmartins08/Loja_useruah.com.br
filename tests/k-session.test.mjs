import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

const host = '127.0.0.1:3311';
const origin = 'http://' + host;
const anonymous = { owner: null, expiresAt: null };
const cli = fileURLToPath(new URL('../scripts/db/k-code.mjs', import.meta.url));
const require = createRequire(import.meta.url);

function fixture(t, enabled = true) {
  const cwd = mkdtempSync(join(tmpdir(), 'k-session-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, '.c1'));
  writeFileSync(join(cwd, '.c1/c2.json'), '{}');
  const env = { AUTH_SESSION_SECRET: randomBytes(32).toString('hex') };
  function load(file, modules = {}) {
    const source = readFileSync(new URL('../' + file + '.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    compileFunction(outputText, ['exports', 'require', 'process'])(
      exports, id => modules[id] ?? require(id), { cwd: () => cwd, env });
    return exports;
  }
  const route = load('app/api/experimental/session/route', {
    '@/lib/json-request': load('lib/json-request'),
    '@/lib/k-runtime': { isKRuntime: () => enabled },
    '@/lib/k-session': load('lib/k-session'),
  });
  function send(method, cookie = '', body, headers = {}) {
    return route[method](new Request(origin + '/api/experimental/session', {
      method, body: JSON.stringify(body), headers: { host, cookie, 'content-type': 'application/json',
        ...(method === 'GET' ? {} : { origin }), ...headers },
    }));
  }
  function issue(owner) {
    const code = execFileSync(process.execPath, [cli, owner], { cwd, encoding: 'utf8' }).trim();
    assert.match(code, /^[a-f0-9]{32}$/);
    return code;
  }
  return { send, issue };
}

test('only one redemption wins and logout revokes a copied cookie', async t => {
  const { send, issue } = fixture(t);
  const code = issue('A');
  const results = await Promise.all(Array.from({ length: 8 }, () => send('POST', '', { code })));
  assert.equal(results.filter(r => r.status === 401).length, 7);
  const response = results.find(r => r.status === 200);
  const identity = await response.json();
  assert.equal(identity.owner, 'A');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const header = response.headers.get('set-cookie');
  assert.match(header, /^ruah_k_session=.*; Path=\/api\/experimental\/session; HttpOnly; SameSite=Strict; Max-Age=1800$/);
  const cookie = header.split(';')[0];
  const altered = cookie.slice(0, -1) + (cookie.endsWith('0') ? '1' : '0');
  assert.deepEqual(await (await send('GET', altered)).json(), anonymous);
  assert.deepEqual(await (await send('GET', cookie)).json(), identity);
  const logout = await send('DELETE', cookie);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0$/);
  assert.deepEqual(await logout.json(), anonymous);
  assert.deepEqual(await (await send('GET', cookie)).json(), anonymous);
});

test('code and session expire independently and switching accounts revokes A', async t => {
  const { send, issue } = fixture(t);
  const first = issue('A');
  const expired = issue('B');
  const second = issue('B');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const a = (await send('POST', '', { code: first })).headers.get('set-cookie').split(';')[0];
  const b = await send('POST', a, { code: second });
  const cookie = b.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await b.json(), { owner: 'B', expiresAt: Date.now() + 1800000 });
  assert.deepEqual(await (await send('GET', a)).json(), anonymous);
  t.mock.timers.tick(300000);
  assert.equal((await send('POST', '', { code: expired })).status, 401);
  assert.equal((await (await send('GET', cookie)).json()).owner, 'B');
  t.mock.timers.tick(1500000);
  assert.deepEqual(await (await send('GET', cookie)).json(), anonymous);
});

test('session rejects external origins, disabled runtime and untrusted identity fields', async t => {
  assert.equal((await fixture(t, false).send('GET')).status, 404);
  const { send } = fixture(t);
  for (const method of ['GET', 'POST', 'DELETE']) {
    for (const headers of [{ host: 'localhost' }, { origin: 'null' }, { 'sec-fetch-site': 'same-site' },
      { referer: 'http://127.0.0.1:3344/' }]) {
      assert.equal((await send(method, '', undefined, headers)).status, 403);
    }
  }
  assert.equal((await send('POST', '', { code: 'x', owner: 'A' })).status, 400);
  assert.equal((await send('POST', '', { code: 'x'.repeat(512) })).status, 413);
  assert.equal((await send('POST', '', { code: 'x' }, { 'content-type': 'text/plain' })).status, 415);
  assert.deepEqual(await (await send('GET', 'ruah_session=A; ruah_c2_session=B')).json(), anonymous);
});

test('K2 checks a destination without establishing a session or consuming a valid code', async t => {
  const {send,issue} = fixture(t);
  const code = issue('A');
  const preview = () => send('POST','',{code},{'x-k-intent':'reserve'});
  const target = await preview();
  assert.equal(target.headers.get('set-cookie'), null);
  assert.equal((await target.json()).owner,'A');
  assert.equal((await send('POST','',{code})).status,200);
  assert.equal((await preview()).status,401);
});
