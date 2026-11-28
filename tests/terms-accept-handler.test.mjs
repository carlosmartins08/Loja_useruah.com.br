import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const nextUrl = dataUrl('export const NextResponse = { json: (body, init) => Response.json(body, init) };');
const loaded = new Map();

async function loadLib(name) {
  if (loaded.has(name)) return loaded.get(name);
  const source = await readFile(resolve(root, 'lib', `${name}.ts`), 'utf8');
  let compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [, alias] of [...compiled.matchAll(/from ['"]@\/lib\/([^'"]+)['"]/g)]) {
    const url = await loadLib(alias);
    compiled = compiled.replaceAll(`'@/lib/${alias}'`, `'${url}'`);
    compiled = compiled.replaceAll(`"@/lib/${alias}"`, `'${url}'`);
  }
  compiled = compiled.replaceAll("'next/server'", `'${nextUrl}'`);
  const url = dataUrl(compiled);
  loaded.set(name, url);
  return url;
}

const mocks = {
  'next/server': nextUrl,
  '@/lib/terms-acceptance-store': dataUrl(`export const registerTermsAcceptance = async (input) => {
    globalThis.__termsAcceptTest.calls.push(['write', input]);
    return input;
  };`),
  '@/lib/access-control': dataUrl('export const getActorFromRequest = () => globalThis.__termsAcceptTest.actor;'),
  '@/lib/registration-flow': dataUrl('export const normalizeTermVersion = () => "v1";'),
  '@/lib/csrf-protection': await loadLib('csrf-protection'),
  '@/lib/json-request': await loadLib('json-request'),
  '@/lib/http-cache': await loadLib('http-cache'),
  '@/lib/term-publication': await loadLib('term-publication'),
};
const routeSource = await readFile(resolve(root, 'app/api/terms/accept/route.ts'), 'utf8');
let routeCompiled = ts.transpileModule(routeSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
for (const [specifier, url] of Object.entries(mocks)) {
  routeCompiled = routeCompiled.replaceAll(`'${specifier}'`, `'${url}'`);
}
const { POST } = await import(dataUrl(routeCompiled));
after(() => { delete globalThis.__termsAcceptTest; });

async function invoke({
  actor = { actorId: 'user-1', actorRole: 'artist' },
  body = '{}',
  origin = 'https://example.test',
  fetchSite,
} = {}) {
  const state = { actor, calls: [] };
  globalThis.__termsAcceptTest = state;
  const request = new Request('https://example.test/api/terms/accept', {
    method: 'POST',
    headers: {
      cookie: 'ruah_session=test-token',
      ...(origin ? { origin } : {}),
      ...(fetchSite ? { 'sec-fetch-site': fetchSite } : {}),
      'content-type': 'application/json',
    },
    body,
  });
  return { response: await POST(request), state };
}

test('same-origin and authentication gates run before acceptance', async () => {
  for (const origin of [null, 'https://foreign.test']) {
    const { response, state } = await invoke({ origin });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
    assert.deepEqual(state.calls, []);
  }
  const crossSite = await invoke({ fetchSite: 'cross-site' });
  assert.equal(crossSite.response.status, 403);
  assert.deepEqual(crossSite.state.calls, []);

  const anonymous = await invoke({ actor: null });
  assert.equal(anonymous.response.status, 401);
  assert.deepEqual(anonymous.state.calls, []);
});

test('invalid body and unsupported role cannot register acceptance', async () => {
  for (const [body, status] of [
    ['{', 422],
    ['null', 422],
    ['[]', 422],
    ['{"termType":"artist_base"}', 422],
    [`{"padding":"${'x'.repeat(2048)}"}`, 413],
  ]) {
    const { response, state } = await invoke({ body });
    assert.equal(response.status, status, body.slice(0, 20));
    assert.deepEqual(state.calls, []);
  }
  const unsupported = await invoke({ actor: { actorId: 'support-1', actorRole: 'support_agent' } });
  assert.equal(unsupported.response.status, 403);
  assert.deepEqual(await unsupported.response.json(), { error: 'forbidden_role_context' });
  assert.deepEqual(unsupported.state.calls, []);
});

test('each suspended specific term returns private 409 before a write', async () => {
  for (const role of ['artist', 'customer', 'community_manager']) {
    const { response, state } = await invoke({ actor: { actorId: `${role}-1`, actorRole: role } });
    assert.equal(response.status, 409, role);
    assert.equal(response.headers.get('cache-control'), 'private, no-store', role);
    assert.deepEqual(await response.json(), { error: 'term_not_published' }, role);
    assert.deepEqual(state.calls, [], role);
  }
});
