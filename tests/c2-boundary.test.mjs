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

test('C2 refuses any client opt-in and does not forward ordinary session cookies', () => {
  const asset = '/qa/fixture-black.svg';
  assert.equal(invoke(asset,'GET',{'x-useruah-c2':'1'},{}).status,404);
  assert.equal(invoke(asset,'GET',{}, {USERUAH_C2:'1',NODE_ENV:'production'}).status,403);
  assert.equal(invoke(asset).status,200);
  const result=invoke(path,'POST',{cookie:'ruah_session=unrelated; ruah_c2_session=synthetic'});
  assert.equal(result.headers.get('x-middleware-request-cookie'),'ruah_session=synthetic');
  assert.equal(invoke('/shop','GET',{cookie:'ruah_session=other'}).headers.get('x-middleware-request-cookie'),null);
  assert.equal(invoke('/shop','GET',{},{ }).headers.get('x-middleware-next'),'1');
});
test('C2 validates host and origin before local normalization and denies other workflows', () => {
  for (const headers of [{host:'127.0.0.1:3000'},{origin:'http://localhost:3311'},{origin:'null'},{'next-action':'x'}]) {
    assert.equal(invoke(path,'POST',headers).status,403);
  }
  for(const target of ['/api/orders','/api/payments','/api/production','/api/terms/accept',
    '/api/catalog-items','/api/catalog-items/other/publish','/api/auth/session']) {
    assert.equal(invoke(target,'POST').status,403);
  }
  assert.equal(invoke('/shop?campaignId=x').status,403);
  assert.equal(invoke('/checkout').status,403);
  assert.equal(invoke(path,'POST').headers.get('x-middleware-request-origin'),'http://localhost:3311');
});
