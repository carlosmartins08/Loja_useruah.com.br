import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as fixture from '../lib/c2-catalog-fixture.mjs';
import { resolveProductVariant, validateProductOfferSelection } from './fixtures/product-variant-d2.mjs';

const require = createRequire(import.meta.url);
function load(file, dependencies, extension = '.ts') {
  const { outputText } = ts.transpileModule(readFileSync(new URL('../' + file + extension, import.meta.url), 'utf8'), {
    fileName: file + extension,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const compiled = {};
  compileFunction(outputText, ['exports', 'require'])(compiled, id => {
    if (id.startsWith('node:')) return require(id);
    assert.ok(Object.hasOwn(dependencies, id), id);
    return dependencies[id];
  });
  return compiled;
}

const catalog = load('lib/c2-catalog', {
  '@/lib/c2-catalog-fixture.mjs': fixture, '@/lib/product-variant-resolution': { resolveProductVariant },
});
const quote = load('lib/k-quote', {
  './pilot-store': { pilotStore() { throw Error('unexpected filesystem access'); } },
  './c2-catalog': catalog, './product-offer-validation': { validateProductOfferSelection },
  './c2-catalog-fixture.mjs': fixture,
});
const item = { ...catalog.makeC2Draft(2000), publicationStatus: 'published' };
const [black, , sand, sold] = fixture.variants.map(({ variantId, sku }) => ({ variantId, sku, quantity: 1 }));
const secret = 'x'.repeat(32);
const rev = scenario => ({ index: 1, issuedAtMs: 1, scenario, expiresAtMs: scenario === 'expired' ? 1 : 86400001 });
const run = (intentions, revision = null, previous, accept = false) =>
  quote.quoteKCart(item, { intentions, previous, accept }, revision, secret, 1000);

import { randomUUID } from 'node:crypto';
const store = load('lib/p04-store',{});
const {freezeSelection,requestHash,validInput} = load('lib/p04-contract',{
  './p04-store':store, './k-quote':quote, './c2-catalog':catalog,
  './product-variant-resolution':{resolveProductVariant},
});
const both = [black,sand];
const ready = run(both);
const {version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines} = ready;
const conditions = {version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines};
const body = {revision:randomUUID(),intentions:both,proof:ready.proof,confirmed:true,
  acceptanceId:'a'.repeat(64),conditions};
const build = (patch={},revision=null,now=1000,product=item) =>
  freezeSelection(product,{...body,...patch},revision,secret,now);

test('P1 stores confirmed D2 variants, exact money, independent participants and historical measurements',()=>{
  assert.ok(validInput(body));
  assert.ok(!validInput({...body,customerId:'B'}));
  assert.ok(!validInput({...body,confirmed:false}));
  const original=structuredClone(item);
  const snap=build({},null,1999,original);
  original.variants[0].d2.offer.measurementCm=1;
  assert.deepEqual(snap.lines.map(row=>[row.sku,row.quantity,row.measurementCm,row.unitCents]),
    [['UR-TEST-PT-M',1,50,1000],['UR-TEST-AR-M',1,52,1000]]);
  assert.deepEqual([snap.subtotalCents,snap.shippingCents,snap.totalCents,snap.days,snap.capacity],[2000,100,2100,5,2]);
  assert.equal(snap.lines[0].sellerId,'seller');
  assert.equal(snap.lines[0].manufacturerId,'factory');
  assert.equal(snap.lines[1].supplierId,'supplier');
  assert.throws(()=>build({},null,1000,original),{status:422});
  assert.throws(()=>build({},null,1000,{...item,publicationStatus:'draft'}),{status:409});
});

test('P1 refuses inherited baskets, counterfeit totals, freight, variants and participants',()=>{
  const inherited = run(both,null,run([black]).proof);
  assert.equal(inherited.status,'ready');
  assert.notEqual(inherited.proof,run([black]).proof);
  for(const patch of [
    {proof:run([black]).proof},{proof:'not-a-proof'},
    {intentions:[{...black,sku:sand.sku},sand]}, {intentions:[{...black,variantId:'missing'},sand]},
    ...[{shippingCents:200},{totalCents:2000},{days:4},{sellerId:'other'}].map(p=>({conditions:{...conditions,...p}})),
  ])assert.throws(()=>build(patch),{status:422});
  const wrong=structuredClone(item);
  wrong.variants[0].d2.offer.manufacturerId='other';
  assert.throws(()=>build({},null,1000,wrong),{status:422});
});

test('P1 rejects expiry, sold out, third unit and altered offers before any insert',()=>{
  for (const now of [2000,2001]) assert.throws(()=>build({},null,now),{status:409});
  for (const intentions of [[black,sold],[{...black,quantity:2},sand]]) assert.throws(()=>build({intentions}),{status:409});
  for(const scenario of ['price','days','shipping','capacity','unavailable']) assert.throws(()=>build({},rev(scenario)),{status:409});
});

test('P2 key comparison binds consumer, contents, acceptance, freight and deadline',()=>{
  const hash = requestHash('A',body);
  assert.equal(requestHash('A',{...body,intentions:[sand,black]}),hash);
  assert.notEqual(requestHash('B',body),hash);
  for(const patch of [{acceptanceId:'b'.repeat(64)},{proof:'changed'},{revision:randomUUID()},
    {intentions:[sand]}, {intentions:[black,{...sand,quantity:2}]},
    ...[{totalCents:1},{shippingCents:0},{days:1},{version:'changed'}].map(p=>({conditions:{...conditions,...p}}))])
    assert.notEqual(requestHash('A',{...body,...patch}),hash);
});
