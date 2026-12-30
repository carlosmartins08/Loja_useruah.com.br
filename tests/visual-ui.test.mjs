import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compileFunction } from 'node:vm';
import { NextRequest } from 'next/server.js';
import { compile, nodes, text } from './storefront-renderer.mjs';

const require = createRequire(import.meta.url);
const host = '127.0.0.1:3311';
const origin = 'http://' + host;
const status = '/api/experimental/visual/status';
const k = { NODE_ENV: 'development', USERUAH_K: '1', USERUAH_C2: '1' };
const visual = { ...k, USERUAH_VISUAL: '1' };
const middleware = compileFunction(compile('middleware.ts'), ['exports', 'require', 'process']);

function invoke(path, { method = 'GET', headers, env = visual } = {}) {
  const mod = {};
  middleware(mod, require, { env });
  return mod.middleware(new NextRequest(origin + path, { method, headers: { host, origin, ...headers } }));
}

test('visual enables home and a read-only status route on its own development server', () => {
  for (const path of ['/', '/shop', '/product/fixture-shirt', '/cart', status]) {
    const response = invoke(path, { headers: { cookie: 'ruah_visual_session=v; ruah_session=private' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-middleware-request-cookie'), null);
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    assert.equal(invoke(path, { headers: { host: 'localhost:3311' } }).status, 403);
    assert.equal(invoke(path, { headers: { 'next-action': 'x' } }).status, 403);
  }
  for (const env of [k, { ...k, USERUAH_04A: '1' }, { ...visual, USERUAH_K: '0' },
    { ...visual, USERUAH_C2: '0' }, { ...visual, NODE_ENV: 'production' },
    { ...visual, USERUAH_04A: '1' }, { ...visual, USERUAH_04A: '0' }]) {
    assert.equal(invoke('/', { env }).status, 403);
    assert.ok(invoke(status, { env }).status >= 400);
  }
  assert.equal(invoke(status, { env: {} }).status, 404);
  for (const method of ['POST', 'HEAD', 'DELETE', 'OPTIONS']) assert.equal(invoke(status, { method }).status, 403);
  for (const path of [status + '?debug=1', '/?campaignId=a', '/admin', '/checkout', '/api/experimental/session/orders']) {
    assert.equal(invoke(path).status, 403);
  }
});

test('visual only forwards the dedicated cookie to session and restricts HMR upgrades', () => {
  const endpoint = '/api/experimental/session';
  const cookie = 'ruah_p04_session=p; ruah_k_session=k; ruah_visual_session=v';
  assert.equal(invoke(endpoint, { headers: { cookie } }).headers.get('x-middleware-request-cookie'), 'ruah_visual_session=v');
  assert.equal(invoke(endpoint, { headers: { cookie: cookie + '; ruah_visual_session=b' } }).status, 403);
  const hmr = '/_next/webpack-hmr';
  const headers = { upgrade: 'websocket' };
  assert.equal(invoke(hmr, { headers }).status, 200);
  assert.equal(invoke(hmr, { headers, env: k }).status, 403);
  assert.equal(invoke(hmr, { headers: { ...headers, origin: 'null' } }).status, 403);
  assert.equal(invoke(hmr).status, 403);
});

test('visual home renders a live card, distinguishes a failed read from empty and preserves regular failures', async () => {
  const env = { ...visual };
  const errors = [];
  let products = [{ id: 'fixture-shirt', name: 'Peça atual' }];
  const load = path => {
    if (path === 'react/jsx-runtime') return require(path);
    if (path === 'next/link') return { __esModule: true, default: 'a' };
    if (path === '@/lib/k-runtime') return { isKRuntime: () => true };
    if (path === '@/components/shop/VisualCatalog') return catalog;
    if (path === '@/lib/shop-products') return { getPublishedShopProducts: async () => {
      if (!products) throw Error('private details');
      return { products };
    } };
    return new Proxy({}, { get: (_, name) => name });
  };
  function moduleOf(path) {
    const mod = {};
    compileFunction(compile(path), ['exports', 'require', 'process', 'console'])(mod, load, { env }, { error: msg => errors.push(msg) });
    return mod;
  }
  const catalog = moduleOf('components/shop/VisualCatalog.tsx');
  const home = moduleOf('app/page.tsx').default;
  assert.equal(nodes(await home()).find(node => node.type === 'ProductCard').props.name, products[0].name);
  products = [];
  assert.match(text(await home()), /Nenhuma peça/);
  products = null;
  const failed = await home();
  assert.equal(failed.type, catalog.CatalogUnavailable);
  assert.match(text(failed.type()), /MySQL/);
  assert.ok(nodes(failed.type()).some(node => node.type === 'RetryCatalog'));
  assert.deepEqual(errors, ['visual_catalog_read_failed']);
  delete env.USERUAH_VISUAL;
  await assert.rejects(home(), /private details/);
});
