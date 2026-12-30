import test from 'node:test';
import assert from 'node:assert/strict';
import { compileFunction } from 'node:vm';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server.js';
import { compile } from './storefront-renderer.mjs';
import { verifySnapshot, previewEnvironment, permit } from '../scripts/ops/dev-design-system.mjs';

const require = createRequire(import.meta.url);
const sha = 'a'.repeat(40);
const preview = previewEnvironment({}, 'start', sha);
const visual = { NODE_ENV: 'development', USERUAH_VISUAL: '1', USERUAH_K: '1', USERUAH_C2: '1',
  USERUAH_DESIGN_VISUAL: '1', USERUAH_VISUAL_SHA: sha };
const host = '127.0.0.1:3312';
const daily = '127.0.0.1:3311';
const page = '/design-system';
const middleware = compile('middleware.ts');
const access = compile('lib/design-system-access.ts');
function load(code, env, loader = require) {
  const mod = {};
  compileFunction(code, ['exports', 'require', 'process'])(mod, loader, { env });
  return mod;
}
function invoke(url, env = preview, headers = {}, method = 'GET') {
  const req = new NextRequest('http://' + host + url, { method, headers: { host, ...headers } });
  return load(middleware, env).middleware(req);
}

test('only explicit preview and daily visual profiles can read the gallery', () => {
  for (const [env, expected, valid] of [[preview, host, true], [visual, daily, true],
    [{ ...preview, USERUAH_DS: 'work' }, host, true], [{}, daily, false],
    [{ ...visual, USERUAH_DESIGN_VISUAL: undefined }, daily, false],
    [{ ...visual, USERUAH_K: '0' }, daily, false], [visual, host, false], [preview, daily, false],
    [{ ...preview, NODE_ENV: 'production' }, host, false], [{ ...preview, USERUAH_DS_SHA: 'x' }, host, false],
    [{ ...preview, USERUAH_C2: '1' }, host, false], [{ ...preview, USERUAH_04A: '1' }, host, false],
    [{ ...preview, DATABASE_URL: 'unexpected' }, host, false], [{ ...preview, AUTH_SESSION_SECRET: 'unexpected' }, host, false]]) {
    const result = load(access, env).designSystemAccess(expected);
    assert.equal(!!result, valid);
    const response = invoke(page, env, { host: expected, cookie: 'a=b', authorization: 'private' });
    assert.equal(response.ok, valid);
    if (!valid) continue;
    assert.equal(result.sha, sha);
    assert.equal(result.working, env.USERUAH_DS === 'work');
    assert.equal(response.headers.get('x-middleware-request-x-useruah-design'), '1');
    assert.equal(response.headers.get('x-middleware-request-cookie'), null);
    assert.equal(response.headers.get('x-middleware-request-authorization'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(response.headers.get('content-security-policy'), /form-action 'none'/);
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
  }
});

test('preview permits only the gallery, fixed artwork, local Next resources and same-origin HMR', () => {
  const request = (url, headers = {}) => ({ method: 'GET', url, headers: { host, ...headers } });
  for (const url of [page, '/_next/static/media/font.woff2', '/qa/fixture-black.svg', '/qa/fixture-sand.svg',
    '/brand/SVG/logo-wordmark-dark.svg', '/brand/SVG/logo-wordmark-light.svg']) {
    const req = request(url, { cookie: 'a=b', authorization: 'private' });
    assert.ok(permit(req));
    assert.deepEqual(req.headers, { host });
    assert.equal(invoke(url).status, 200);
    assert.equal(invoke(url, visual, { host: daily }).status, 200);
  }
  for (const url of ['/', '/api/auth/session', '/api/catalog-items', '/cart', '/shop', '/checkout', '/admin',
    '/api/experimental/visual/status', '/_next/image', '/__nextjs_original-stack-frames', '/qa/fixture-red.svg',
    '/assets/editorial/hero-center-canvas.svg', '/assets/editorial/editorial-atelier.svg',
    '/assets/editorial/hero-manifesto-square.svg', '/assets/editorial/ai-lab.svg', '/brand/SVG/logo-mark-dark.svg']) {
    assert.equal(permit(request(url)), false);
    assert.equal(invoke(url).status, 403);
  }
  for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    assert.equal(permit({ ...request(page), method }), false);
    assert.equal(invoke(page, preview, {}, method).status, 403);
  }
  for (const headers of [{ 'next-action': 'x' }, { origin: 'null' }, { host: 'localhost:3312' }]) {
    assert.equal(permit(request(page, headers)), false);
    assert.equal(invoke(page, preview, headers).status, 403);
  }
  assert.equal(invoke(page + '?campaignId=1').status, 403);
  const socket = '/_next/webpack-hmr';
  const headers = { origin: 'http://' + host, upgrade: 'websocket' };
  assert.equal(permit(request(socket, headers), true), true);
  assert.equal(invoke(socket, preview, headers).status, 200);
  assert.equal(permit(request(socket, { ...headers, origin: 'null' }), true), false);
  assert.equal(invoke(socket).status, 403);
});

test('gallery never mounts storefront providers or invokes commerce runtime', async () => {
  for (const env of [preview, visual]) {
    const layout = load(compile('app/layout.tsx'), env, name => {
      if (name === 'react/jsx-runtime') return require(name);
      if (name === 'next/headers') return { headers: async () => new Headers({ 'x-useruah-design': '1' }) };
      return {};
    }).default;
    const html = await layout({ children: 'gallery' });
    assert.equal(html.props.children.type, 'body');
    assert.equal(html.props.children.props.children, 'gallery');
  }
});

test('launcher isolates secrets and verifies SHA and branch even in working mode', () => {
  assert.deepEqual(previewEnvironment({ USERUAH_C2: '1', DATABASE_URL: 'secret', NODE_OPTIONS: 'bad',
    AUTH_SESSION_SECRET: 'private', NEXT_PUBLIC_GA_ID: 'private' }, 'start', sha), preview);
  const snapshot = '# branch.oid ' + sha + '\n# branch.head feat/living-design-system';
  assert.equal(verifySnapshot(snapshot, 'start'), sha);
  assert.throws(() => verifySnapshot(snapshot + '\n? file', 'start', sha));
  assert.equal(verifySnapshot(snapshot + '\n? file', 'work', sha), sha);
  for (const mode of ['start', 'work']) {
    assert.throws(() => verifySnapshot(snapshot.replace('feat/living-design-system', 'main'), mode, sha));
    assert.throws(() => verifySnapshot(snapshot, mode, 'b'.repeat(40)));
  }
});
