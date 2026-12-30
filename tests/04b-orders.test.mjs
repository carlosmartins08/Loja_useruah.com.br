import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { NextRequest } from 'next/server.js';
import * as fixture from '../lib/c2-catalog-fixture.mjs';
import { compile } from './storefront-renderer.mjs';

const require = createRequire(import.meta.url);
const env = { USERUAH_04A:'1', USERUAH_04B:'1', USERUAH_04B_RUN:randomUUID(), USERUAH_C2:'1', USERUAH_K:'1', NODE_ENV:'development' };
const host = '127.0.0.1:3311';
const url = 'http://' + host + '/api/experimental/session/orders';
function load(file, modules = {}, profile = env) {
  const exports = {};
  compileFunction(compile(file + '.ts'), ['exports','require','process'])(exports,
    id => modules[id] ?? require(id), { env: profile });
  return exports;
}
const store = load('lib/p04-store');
const terms = load('lib/p04-terms');
const contract = load('lib/p04-contract', { './p04-store':store, './k-quote':{}, './c2-catalog':{},
  './product-variant-resolution':{} });
const key = randomUUID();
const orderId = '8aa65fb0-101a-47e6-9fdf-9345e395b089';
const cartRevision = randomUUID();
const confirmedAt = '2026-01-01T00:00:00.000Z';
const payload_hash = 'a'.repeat(64);
const order = {
  orderId, cartRevision, confirmedAt, schema:'experimental_order.v1', owner:'A', currency:'BRL',
  version:'r1', subtotalCents:2000, shippingCents:100, totalCents:2100, days:5,
  acceptance:{ type:terms.term.type, version:terms.term.version, contentId:terms.term.contentId, acceptedAt:confirmedAt,
    acceptanceId:createHash('sha256').update('04a:A:consumer_experimental:v1.0').digest('hex') },
  lines:fixture.variants.filter(v => v.sizeId === 'M').map(v => ({
    variantId:v.variantId, sku:v.sku, color:v.colorId === 'black' ? 'Preta' : 'Areia', size:'M',
    name:'Camiseta', quantity:1, unitCents:1000, totalCents:1000, sellerId:'private',
  })),
};

function setup({ owner='A', absent=false, fail=false, revoked=false, hash=payload_hash, snapshot=order } = {}) {
  let reads = 0;
  const statements = [];
  const session = load('lib/p04-session', {
    '@/lib/k-runtime':{ isKRuntime:()=>true },
    '@/lib/k-session':{ trustedRequest:()=>true, tokenFrom:()=>'', withSessionLock:(_, run)=>run(),
      session:async ()=>owner && !(revoked && reads) ? { owner, expiresAt:1000 } : null },
  });
  const db = { async execute(sql, [customer, value]) {
    reads++;
    statements.push(sql);
    assert.match(sql, /^SELECT /);
    assert.match(sql, /i.order_id=o.order_id AND i.customer_id=o.customer_id/);
    assert.match(sql, /WHERE o.customer_id=\? AND (o.order_id|i.idempotency_key)=\?/);
    assert.equal(customer, owner);
    assert.equal(value, sql.includes('i.idempotency_key=?') ? key : orderId);
    if (fail) throw Error('read_failed');
    if (absent || customer !== 'A') return [[]];
    return [[{ order_id:orderId, items_json:JSON.stringify(snapshot), total_amount:'21.00', payload_hash:hash }]];
  }};
  const api = load('lib/p04-orders', {
    './catalog-item-store':{}, './c2-catalog-fixture.mjs':fixture, './pilot-store':{}, './k-quote':{},
    './mysql-runtime':{ getMysqlPool:async ()=>db }, './json-request':{}, './p04-session':session,
    './p04-terms':terms, './p04-contract':contract, './p04-store':store,
  });
  const route = load('app/api/experimental/session/orders/route', { '@/lib/p04-orders':api });
  return { ...route, ...api, statements, reads:()=>reads };
}

test('04B restricts session lookup to the isolated profile, GET without query and one cookie', () => {
  const cookie = 'other=x; ruah_p04_session=z';
  const invoke = (profile, method='GET', suffix='', value=cookie) => load('middleware', {}, profile)
    .middleware(new NextRequest(url + suffix, { method, headers:{ host, cookie:value } }));
  assert.equal(invoke(env).headers.get('x-middleware-request-cookie'), 'ruah_p04_session=z');
  for (const response of [invoke({ ...env, USERUAH_04B:undefined, USERUAH_04B_RUN:undefined }),
    invoke({ ...env, USERUAH_04B_RUN:undefined }), invoke({ ...env, USERUAH_04A:undefined }),
    invoke({ ...env, USERUAH_VISUAL:'1' }), invoke(env, 'HEAD'), invoke(env, 'GET', '?owner=A'),
    invoke(env, 'GET', '', cookie + '; ruah_p04_session=y')]) {
    assert.equal(response.status, 403);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
});

test('04B all reads project only frozen receipt fields and guard optional cart revision by key', async () => {
  const api = setup();
  const req = revision => new Request(url, revision ? { headers:{ 'X-Cart-Revision':revision } } : {});
  const expected = { orderId, confirmedAt, version:'r1', termsVersion:'v1.0', currency:'BRL', experimental:true,
    subtotalCents:2000, shippingCents:100, totalCents:2100, days:5,
    lines:order.lines.map(({ sellerId, ...line }) => line) };
  for (const result of [await api.GET(req()), await api.findOrder(req(),'id',orderId),
    await api.findOrder(req(),'key',key), await api.findOrder(req(cartRevision),'key',key)]) {
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await result.json(), expected);
  }
  assert.match(api.statements[0], /LEFT JOIN .*order_creation_idempotency/);
  const conflict = await api.findOrder(req(randomUUID()),'key',key);
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error:'attempt_conflict' });
});

test('04B absence, other owner, revoked session, dependency and damaged records stay distinct', async () => {
  for (const [options, status, error, reads] of [
    [{ owner:null },401,'session_required',0], [{ revoked:true },401,'session_required',1],
    [{ owner:'B' },404,'not_found',1], [{ absent:true },404,'not_found',1],
    [{ fail:true },503,'unavailable',1], [{ hash:null },503,'unavailable',1],
    ...[{ owner:'B' },{ acceptance:null },
      { acceptance:{ ...order.acceptance, acceptanceId:terms.idFor('B') } },{ shippingCents:1 },{ lines:[order.lines[0],order.lines[0]] },
      { lines:[order.lines[0],{ ...order.lines[1], totalCents:999 }] },
      { lines:[order.lines[0],{ ...order.lines[1], color:'Preta' }] }]
      .map(patch => [{ snapshot:{ ...order, ...patch } },503,'unavailable',1]),
  ]) {
    const api = setup(options);
    const response = await api.GET(new Request(url));
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { error });
    assert.equal(api.reads(), reads);
  }
});
