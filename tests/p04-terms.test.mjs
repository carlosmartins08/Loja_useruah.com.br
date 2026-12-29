import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import { NextRequest } from 'next/server.js';
import ts from 'typescript';

const host = '127.0.0.1:3311';
const origin = 'http://' + host;
const path = '/api/experimental/session';
const require = createRequire(import.meta.url);
const env = { USERUAH_04A: '1', USERUAH_C2: '1', USERUAH_K: '1', NODE_ENV: 'development' };
function load(name, modules = {}, cwd, profile = env) {
  const source = readFileSync(new URL('../' + name + '.ts', import.meta.url), 'utf8');
  const exports = {};
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  compileFunction(outputText, ['exports', 'require', 'process'])(exports, id => modules[id] ?? require(id),
    { cwd: () => cwd, env: profile });
  return exports;
}

test('04A allows exact methods and isolates credentials', () => {
  const { middleware } = load('middleware');
  const cookie = 'ruah_session=x; ruah_k_session=y; ruah_p04_session=z';
  const invoke = (url, method) => middleware(new NextRequest(origin + url, { method, headers: { host, origin, cookie } }));
  const id = '11111111-1111-4111-8111-111111111111';
  for (const [suffix, methods] of [['/terms', ['GET', 'POST']], ['/orders', ['POST']], ['/orders/' + id, ['GET']],
    ['/orders/attempts/' + id, ['GET']], ['/orders/bad', []], ['/terms?owner=A', []]]) {
    for (const method of ['GET', 'HEAD', 'POST', 'DELETE', 'PATCH']) {
      const res = invoke(path + suffix, method);
      assert.equal(res.status, methods.includes(method) ? 200 : 403);
      if (res.ok) assert.equal(res.headers.get('x-middleware-request-cookie'), 'ruah_p04_session=z');
    }
  }
  assert.equal(invoke('/api/experimental/cart/quote', 'POST').headers.get('x-middleware-request-cookie'), null);
});

test('D4 explicit, owner-scoped, idempotent acceptance and serialized logout', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'p04-session-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, '.c1'));
  writeFileSync(join(cwd, '.c1/c2.json'), '{}');
  const profile = { ...env, AUTH_SESSION_SECRET: randomBytes(32).toString('hex') };
  const session = load('lib/k-session', {}, cwd, profile);
  const cli = fileURLToPath(new URL('../scripts/db/k-code.mjs', import.meta.url));
  const issue = owner => execFileSync(process.execPath, [cli, owner, '--04a'], { cwd, encoding: 'utf8' }).trim();
  const code = issue('A');
  assert.equal(await load('lib/k-session', {}, cwd, {}).redeem(code), null);
  const a = (await session.redeem(code)).token;
  const b = (await session.redeem(issue('B'))).token;
  const rows = new Map();
  const db = {
    async getConnection() { return this; }, beginTransaction() {}, commit() {}, rollback() {}, release() {},
    async execute(sql, [acceptance_id, user_id, entity_id, term_type, term_version]) {
      assert.match(sql, /useruah_04a_disposable\.terms_acceptances/);
      if (sql.startsWith('SELECT')) return [[rows.get(acceptance_id)]];
      assert.match(sql, /UTC_TIMESTAMP\(3\)/);
      if (rows.has(acceptance_id)) throw Object.assign(new Error(), { code: 'ER_DUP_ENTRY' });
      rows.set(acceptance_id, { acceptance_id, user_id, entity_id, term_type, term_version,
        entity_type: term_type, accepted_at: '2026-01-01 00:00:00.001' });
    },
  };
  const guard = load('lib/p04-session', { '@/lib/k-runtime': { isKRuntime: () => true }, '@/lib/k-session': session });
  const route = load('app/api/experimental/session/terms/route', {
    '@/lib/json-request': load('lib/json-request'), '@/lib/p04-session': guard,
    '@/lib/p04-terms': load('lib/p04-terms'), '@/lib/mysql-runtime': { getMysqlPool: async () => db },
  });
  const request = (token, body) => new Request(origin + path + '/terms', {
    method: body ? 'POST' : 'GET', body: JSON.stringify(body),
    headers: { host, origin, cookie: 'ruah_p04_session=' + token, 'content-type': 'application/json' },
  });
  const { term, acceptance } = await (await route.GET(request(a))).json();
  assert.equal(acceptance, null);
  assert.equal(term.contentId, createHash('sha256').update(term.text).digest('hex'));
  const body = { type: 'consumer_experimental', version: 'v1.0', contentId: term.contentId, accepted: true };
  assert.equal((await route.POST(request(b, body))).status, 403);
  for (const patch of [{ accepted: false }, { owner: 'A' }, { version: 'v2' }, { contentId: 'bad' }]) {
    assert.equal((await route.POST(request(a, { ...body, ...patch }))).ok, false);
  }
  assert.equal(rows.size, 0);
  const responses = await Promise.all([1, 2].map(() => route.POST(request(a, body))));
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 201]);
  const results = await Promise.all(responses.map(r => r.json()));
  assert.equal(rows.size, 1);
  assert.deepEqual(results[0], results[1]);
  assert.equal(results[0].acceptance.acceptedAt, '2026-01-01T00:00:00.001Z');
  assert.equal((await (await route.GET(request(b))).json()).acceptance, null);
  let logout;
  await guard.withP04Session(request(a), async (_, verify) => {
    logout = session.session(a, true);
    await new Promise(resolve => setTimeout(resolve, 50));
    await verify();
    return Response.json({});
  }).then(response => assert.equal(response.status, 200));
  await logout;
  assert.equal((await route.GET(request(a))).status, 401);
});
