import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { compileFunction } from 'node:vm';
import { NextRequest } from 'next/server.js';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../middleware.ts', import.meta.url),'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const host = '127.0.0.1:3311';
const origin = 'http://' + host;
const path = '/api/catalog-items/fixture-shirt/publish';
function invoke(url, method='GET', headers={}, env={ USERUAH_C2:'1', NODE_ENV:'development' }) {
  const mod = {};
  compileFunction(code,['exports','require','process'])(mod, createRequire(import.meta.url), {env});
  return mod.middleware(new NextRequest(origin+url,{method, headers:{host,origin,...headers}}));
}

const cart = {NODE_ENV:'development',USERUAH_C2:'1',USERUAH_K:'1'};
const quote = '/api/experimental/cart/quote';

test('K1 restricts the cart to its process and drops all inherited cookies', () => {
  assert.equal(invoke('/cart').status,403);
  assert.equal(invoke('/cart','GET',{},cart).status,200);
  assert.equal(invoke(quote,'POST').status,403);
  const response=invoke(quote,'POST',{cookie:'ruah_session=x; ruah_c2_session=y'},cart);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-middleware-request-cookie'),null);
  for (const headers of [{host:'127.0.0.1:3000'},{origin:'null'},{'next-action':'x'}]) {
    assert.equal(invoke(quote,'POST',headers,cart).status,403);
  }
  for (const url of [path,'/api/orders','/api/payments','/api/production',quote+'?campaignId=x']) {
    assert.equal(invoke(url,'POST',{},cart).status,403);
  }
  assert.equal(invoke('/checkout','GET',{},cart).status,403);
});

test('K2 forwards only the test session to the identity route', () => {
  const endpoint = '/api/experimental/session';
  const cookie = 'ruah_session=normal; ruah_k_session=experimental; ruah_c2_session=c2';
  for (const method of ['POST','DELETE','GET']) {
    const response = invoke(endpoint,method,{cookie},cart);
    assert.equal(response.headers.get('x-middleware-request-cookie'),'ruah_k_session=experimental');
    assert.equal(invoke(endpoint,method,{cookie}).status,403);
    if (method !== 'GET') assert.equal(invoke(endpoint,method,{origin:'null'},cart).status,403);
  }
  assert.equal(invoke(quote,'POST',{cookie},cart).headers.get('x-middleware-request-cookie'),null);
});
