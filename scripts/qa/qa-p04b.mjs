import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { audit, launch, offer } from '../db/p04b.mjs';

const [run,mode,...extra]=process.argv.slice(2);
assert.ok(!extra.length&&['journey','rollback','equal','distinct','loss','commit','recover'].includes(mode));
const origin='http://127.0.0.1:3311',endpoint=origin+'/api/experimental/session/orders';
let app,browser,ctx,page,stage='startup',posts=0,forbidden=0;
const mark=s=>{stage=s;console.log(mode,s);};
const button=name=>page.getByRole('button',{name,exact:true});
async function open(){
  app=await launch(run);
  for(let i=0;i<90;i++){
    if(app.child.exitCode!==null)throw Error('child');
    try{
      const r=await fetch(endpoint,{redirect:'error'});
      assert.equal(r.status,401);
      assert.match(r.headers.get('cache-control'),/no-store/);
      return;
    }catch(e){if(e.cause?.code!=='ECONNREFUSED')throw e;}
    await wait(500);
  }
  throw Error('timeout');
}
async function fresh(){
  await ctx?.close();
  ctx=await browser.newContext({serviceWorkers:'block',locale:'pt-BR',reducedMotion:'reduce'});
  await ctx.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin!==origin||(u.pathname.startsWith('/api/')&&!/^\/api\/(experimental\/(cart\/quote|session(\/terms|\/orders(\/(attempts\/)?[a-f0-9-]{36})?)?)|auth\/session|catalog-items)$/.test(u.pathname))){
      forbidden++;return route.abort();
    }
    return route.continue();
  });
  ctx.on('request',r=>{if(r.url()===endpoint&&r.method()==='POST')posts++;});
  page=await ctx.newPage();page.setDefaultTimeout(25000);
  await page.goto(origin+'/cart',{timeout:90000});
  await page.getByRole('heading',{name:'Visitante'}).waitFor();
}
async function request(suffix,body,key){
  return page.evaluate(async ([suffix,body,key])=>{
    const res=await fetch('/api/experimental/session/'+suffix,{
      method:body?'POST':'GET',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},
      body:body?JSON.stringify(body):undefined});
    if(!res.headers.get('cache-control')?.includes('no-store'))throw Error('private');
    return {status:res.status,data:await res.json()};
  },[suffix,body,key]);
}
async function login(owner,path){
  const code=randomBytes(16).toString('hex');
  writeFileSync(path+'/p04-code-'+createHash('sha256').update(code).digest('hex'),
    JSON.stringify({owner,expiresAt:Date.now()+300000}),{flag:'wx',mode:0o600});
  await page.getByLabel('Código de acesso').fill(code);
  await button('Entrar').click();
  await page.getByRole('heading',{name:'Consumidor '+owner}).waitFor();
}
async function logout(){
  await button('Sair').click();
  await page.getByRole('heading',{name:'Visitante'}).waitFor();
  assert.equal(await page.locator('[data-order-receipt]').count(),0);
}
async function counts(a,n){
  const proof=await audit(run);
  assert.deepEqual({...proof.counts},{orders:n,terms_acceptances:a,order_creation_idempotency:n});
}
async function visible(){
  await page.locator('[data-receipt-total="2100"]').waitFor();
  assert.deepEqual(await page.locator('[data-receipt-sku]').evaluateAll(rows=>rows.map(r=>r.dataset.receiptSku).sort()),['UR-TEST-AR-M','UR-TEST-PT-M']);
}
async function pair(){
  mark('shop');
  await page.goto(origin+'/shop');
  await page.locator('a[href="/product/fixture-shirt"]').first().click();
  await page.waitForURL(origin+'/product/fixture-shirt');
  for(const [color,total] of [['Preta',1100],['Areia',2100]]){
    mark(color);
    await button(color).click();
    await button('M').click();
    await page.locator('[data-measurement-cm]').first().waitFor();
    await button('Adicionar ao carrinho').click();
    const drawer=page.getByRole('dialog');
    await drawer.waitFor();
    const confirm=button('Confirmar novas condições');
    if(await confirm.isVisible())await confirm.click();
    await drawer.locator('[data-cart-total="'+total+'"]').waitFor();
    if(total===1100)await button('Continuar navegando').click();
    else await drawer.getByRole('link',{name:'Ver carrinho'}).click();
  }
  await page.waitForURL(origin+'/cart');
}
async function recover(path,receipt){
  mark('fresh-browser');
  await fresh();
  await login('A',path);
  const before=posts;
  await button('Consultar meu pedido').click();
  await visible();
  const result=await request('orders');
  assert.equal(result.status,200);
  if(receipt)assert.deepEqual(result.data,receipt);
  assert.equal(before,posts);
  await logout();
  assert.equal((await request('orders')).status,401);
  await login('B',path);
  for(const route of ['orders','orders/'+result.data.orderId])assert.equal((await request(route)).status,404);
  await logout();
  await counts(1,1);
}
async function test(){
  await open();
  const info=await audit(run),{path}=info;
  browser=await chromium.launch({args:['--disable-background-networking']});
  if(mode==='recover')return recover(path);
  await counts(info.counts.terms_acceptances,0);
  mark('visitor');
  await fresh();
  assert.equal((await request('terms')).status,401);
  await pair();
  mark('identity');
  await login('A',path);
  await page.locator('[data-cart-total="2100"]').waitFor();
  assert.equal((await request('orders')).status,404);
  const before=await request('terms');
  const {type,version,contentId,text}=before.data.term;
  assert.equal(type,'consumer_experimental');assert.equal(version,'v1.0');
  const body={type,version,contentId,accepted:true};
  const cart=await page.evaluate(()=>JSON.parse(localStorage.getItem('ruah-k:user:A:v1')));
  const quote=await page.evaluate(async c=>(await fetch('/api/experimental/cart/quote',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intentions:c.items,previous:c.quote})
  })).json(),cart);
  assert.equal(quote.status,'ready');assert.ok(quote.proof===cart.quote);
  const {expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines}=quote;
  assert.deepEqual(lines.map(l=>[l.sku,l.quantity,l.unitCents]),[['UR-TEST-PT-M',1,1000],['UR-TEST-AR-M',1,1000]]);
  assert.deepEqual([subtotalCents,shippingCents,totalCents,days,capacity],[2000,100,2100,5,2]);
  const conditions={version:quote.version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines};
  const valid={revision:cart.revision,intentions:cart.items,conditions,proof:cart.quote,acceptanceId:'f'.repeat(64),confirmed:true};
  mark('D4');
  if(!before.data.acceptance){
    await page.getByText(text,{exact:true}).waitFor();
    assert.equal((await request('orders',valid,randomUUID())).status,403);
    const accepted=page.waitForResponse(r=>r.url().endsWith('/terms')&&r.request().method()==='POST');
    await button('Aceitar termo experimental').click();
    assert.equal((await accepted).status(),201);
  }
  await page.getByText('Termo experimental aceito.').waitFor();
  const acceptance=(await request('terms')).data.acceptance;
  valid.acceptanceId=acceptance.acceptanceId;
  const repeat=await request('terms',body);
  assert.equal(repeat.status,200);assert.deepEqual(repeat.data.acceptance,acceptance);
  mark('refusals');
  for(const [patch,status] of [[{customerId:'B'},400],[{acceptanceId:'f'.repeat(64)},403],
    [{conditions:{...conditions,totalCents:1}},422],[{conditions:{...conditions,shippingCents:0}},422],
    [{intentions:[{...cart.items[0],quantity:2},cart.items[1]]},409],
    [{intentions:[cart.items[0],{variantId:'v4',sku:'UR-TEST-AR-G',quantity:1}]},409],
    [{intentions:[{...cart.items[0],sku:'unknown'}]},422]]){
    assert.equal((await request('orders',{...valid,...patch},randomUUID())).status,status);
  }
  await counts(1,0);
  const initial=posts;
  let key=randomUUID(),receipt;
  if(mode==='rollback'||mode==='commit'){
    const {rollbackProof,commitProof}=await import('./p04b-transaction.mjs');
    mark('SQL '+mode);
    if(mode==='rollback'){
      await rollbackProof(info.connection,valid,info);
      await counts(1,0);
      for(const scenario of ['price','unavailable','expired']){
        offer(path,scenario);
        assert.equal((await request('orders',valid,randomUUID())).status,409);
      }
      assert.equal(await page.locator('[data-cart-sku]').count(),2);
      return counts(1,0);
    }
    key=(await commitProof(info.connection,valid,info)).key;
    receipt=(await request('orders/attempts/'+key)).data;
  }else if(['equal','distinct'].includes(mode)){
    mark('parallel');
    const t=Date.now();
    const responses=await Promise.all([key,mode==='equal'?key:randomUUID()].map(async k=>{
      const start=Date.now()-t,result=await request('orders',valid,k),end=Date.now()-t;
      console.log({start,end,status:result.status});return {...result,key:k,start,end};
    }));
    assert.ok(Math.max(...responses.map(r=>r.start))<Math.min(...responses.map(r=>r.end)));
    assert.deepEqual(responses.map(r=>r.status).sort(),mode==='equal'?[200,201]:[201,409]);
    const winner=responses.find(r=>r.status===201);
    receipt=winner.data;key=winner.key;
    if(mode==='equal')assert.deepEqual(responses[0].data,responses[1].data);
    assert.equal(posts-initial,2);
    await button('Consultar meu pedido').click();await visible();
    assert.equal(await page.locator('[data-cart-sku]').count(),2);
  }else{
    mark('confirm');
    const captured=Promise.withResolvers();
    await page.route(endpoint,async route=>{
      if(route.request().method()!=='POST')return route.fallback();
      try{
        key=route.request().headers()['idempotency-key'];
        const response=await route.fetch({maxRetries:0,maxRedirects:0,timeout:30000});
        assert.equal(response.status(),201);
        receipt=await response.json();
        if(mode==='loss')await route.abort();else await route.fulfill({response});
        captured.resolve();
      }catch(e){await route.abort().catch(()=>{});captured.reject(e);}
    });
    const confirm=button('Confirmar pedido experimental');
    await confirm.waitFor();
    await confirm.evaluate(b=>{b.click();b.click();});
    await Promise.race([captured.promise,wait(35000,null,{ref:false}).then(()=>{throw Error('no-post');})]);
    if(mode==='loss'){
      await button('Consultar tentativa').waitFor();
      mark('lost-response');
      await logout();
      await page.goto('about:blank');
      await app.stop();app=null;
      await open();
      await page.goto(origin+'/cart');
      await login('A',path);
      await page.locator('[data-cart-total="2100"]').waitFor();
      await button('Consultar tentativa').click();
    }
    await visible();
    await page.locator('[data-cart-sku]').first().waitFor({state:'detached'});
    assert.equal(posts-initial,1);
    await page.unroute(endpoint);
    if(mode==='loss'){
      mark('later-addition');
      const other=await ctx.newPage();
      await other.goto(origin+'/product/fixture-shirt');
      for(const name of ['Preta','M','Adicionar ao carrinho'])await other.getByRole('button',{name,exact:true}).click();
      const drawer=other.getByRole('dialog');
      await drawer.locator('[data-cart-total="1100"]').waitFor();
      const acceptNew=drawer.getByRole('button',{name:'Confirmar novas condições'});
      if(await acceptNew.isVisible())await acceptNew.click();
      await drawer.locator('[data-quote-status=ready] [data-cart-total="1100"]').waitFor();
      assert.equal(await drawer.locator('[data-cart-sku]').count(),1);
      await other.close();
      await page.reload();
      for(let i=0;i<2;i++){
        await button('Consultar meu pedido').click();await visible();
        await page.locator('[data-cart-total="1100"]').waitFor();
        assert.equal(await page.locator('[data-cart-sku]').count(),1);
      }
      assert.equal(posts-initial,1);
    }
  }
  mark('receipt');
  assert.equal(receipt.totalCents,2100);assert.equal(receipt.termsVersion,'v1.0');
  console.log({orderId:receipt.orderId,confirmationPosts:posts-initial});
  await counts(1,1);
  offer(path,'expired');
  assert.deepEqual((await request('orders')).data,receipt);
  assert.deepEqual((await request('orders/'+receipt.orderId)).data,receipt);
  assert.deepEqual(await request('orders',valid,key),{status:200,data:receipt});
  assert.equal((await request('orders',{...valid,conditions:{...conditions,totalCents:1}},key)).status,409);
  await logout();await login('B',path);
  assert.equal((await request('orders/attempts/'+key)).status,404);
  assert.equal((await request('orders',valid,key)).status,403);
  await logout();
  if(mode==='journey'){
    mark('restart');
    await ctx.close();ctx=null;
    await app.stop();app=null;
    await open();
  }
  await recover(path,receipt);
}
try{
  await test();assert.equal(forbidden,0);console.log('PASS',mode,{posts,forbidden});
}catch(e){
  console.error('FAIL',stage,e.name,e.stack?.match(/qa-p04b.mjs:\d+/g),e.code,
    typeof e.actual==='number'?e.actual:'',typeof e.expected==='number'?e.expected:'',{posts,forbidden});
  process.exitCode=1;
}finally{
  await browser?.close();await app?.stop();
}
