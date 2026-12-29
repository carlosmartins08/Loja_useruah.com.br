import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:3311';
const browser = await chromium.launch({args:['--disable-background-networking']});
const violations = [];
try {
  const ctx = await browser.newContext({serviceWorkers:'block',locale:'pt-BR'});
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || (url.pathname.startsWith('/api/') &&
        !/^\/api\/(experimental\/|auth\/session$|catalog-items$)/.test(url.pathname))) {
      violations.push('forbidden request');
      return route.abort();
    }
    return route.continue();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const button = name => page.getByRole('button',{name,exact:true});
  const request = (suffix, body, key) => page.evaluate(async ([suffix,body,key]) => {
    const res = await fetch('/api/experimental/session/'+suffix,{
      method: body ? 'POST':'GET', cache:'no-store',
      headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},
      body:body?JSON.stringify(body):undefined,
    });
    return { status:res.status, data:await res.json() };
  }, [suffix,body,key]);
  async function login(owner) {
    const code = execFileSync(process.execPath,['scripts/db/k-code.mjs',owner,'--04a'],{encoding:'utf8'}).trim();
    await page.getByLabel('Código de acesso').fill(code);
    await button('Entrar').click();
    await page.getByRole('heading',{name:'Consumidor '+owner}).waitFor();
  }
  async function logout() {
    await button('Sair').click();
    await page.getByRole('heading',{name:'Visitante'}).waitFor();
  }
  await page.goto(base+'/cart',{timeout:90000});
  await page.getByRole('heading',{name:'Visitante'}).waitFor();
  assert.equal((await request('terms')).status,401);
  await login('A');
  const before = await request('terms');
  assert.equal(before.status,200);
  const {type,version,contentId,text} = before.data.term;
  assert.equal(type,'consumer_experimental');
  assert.equal(version,'v1.0');
  await page.getByText(text,{exact:true}).waitFor();
  const body = {type,version,contentId,accepted:true};
  assert.equal((await request('terms',{...body,version:'obsolete'})).status,409);
  assert.equal((await request('terms',{...body,accepted:false})).status,400);
  if (!before.data.acceptance) {
    const created = page.waitForResponse(r=>r.url().endsWith('/terms') && r.request().method()==='POST');
    await button('Aceitar termo experimental').click();
    assert.equal((await created).status(),201);
  }
  await page.getByText('Termo experimental aceito.').waitFor();
  const accepted = (await request('terms')).data.acceptance;
  assert.ok(accepted.acceptanceId && accepted.acceptedAt);
  const repeat = await request('terms',body);
  assert.equal(repeat.status,200);
  assert.deepEqual(repeat.data.acceptance,accepted);
  await logout();
  await login('B');
  assert.equal((await request('terms')).data.acceptance,null);
  assert.equal((await request('terms',body)).status,403);
  await logout();
  console.log('D4 PASS',before.data.acceptance?'existing':'201','repeat 200, anonymous 401, stale 409, false 400, B 403');
  if (['--preflight','--demonstrate'].includes(process.argv[2])) {
    const { verifiedC2Host } = await import('../db/c1.mjs');
    const { admin } = await verifiedC2Host(true,true);
    const baseline = () => {
      const schemas = ['useruah_journey_disposable','useruah_c1_disposable'];
      return schemas.map(schema=>{
        const tables = admin('SHOW TABLES FROM '+schema+';').split(/\r?\n/);
        assert.ok(tables.includes('payments') && tables.includes('production_jobs'));
        assert.ok(tables.every(t=>/^[a-z_0-9]+$/.test(t)));
        return admin('SELECT '+tables.map(t=>'(SELECT COUNT(*) FROM '+schema+'.`'+t+'`)').join(',')+';');
      });
    };
    const counts = () => admin('SELECT (SELECT COUNT(*) FROM useruah_04a_disposable.terms_acceptances), '+
      '(SELECT COUNT(*) FROM useruah_04a_disposable.orders), (SELECT COUNT(*) FROM useruah_04a_disposable.order_creation_idempotency);');
    const prior = baseline();
    assert.equal(counts(),'1\t0\t0','an existing demonstration must be reconciled before another run');
    const choose = async (color,total) => {
      await button(color).click();
      await button('M').click();
      await button('Adicionar ao carrinho').click();
      await page.getByRole('dialog').waitFor();
      const confirm = button('Confirmar novas condições');
      if (await confirm.isVisible()) await confirm.click();
      await page.locator('[data-quote-status=ready] [data-cart-total="'+total+'"]').waitFor();
    };
    await page.goto(base+'/product/fixture-shirt',{timeout:60000});
    await page.getByText('Atualizando carrinho…').first().waitFor({state:'hidden'});
    await choose('Preta',1100);
    await button('Continuar navegando').click();
    await choose('Areia',2100);
    await page.getByRole('dialog').getByRole('link',{name:'Ver carrinho'}).click();
    await page.waitForURL(base+'/cart');
    await login('A');
    await page.locator('[data-cart-total="2100"]').waitFor();
    await page.getByText('Termo experimental aceito.').waitFor();
    const cart = await page.evaluate(()=>JSON.parse(localStorage.getItem('ruah-k:user:A:v1')));
    const quote = await page.evaluate(async c=>(await fetch('/api/experimental/cart/quote',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intentions:c.items,previous:c.quote})
    })).json(),cart);
    assert.equal(quote.status,'ready');
    assert.ok(quote.proof===cart.quote);
    const {version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines}=quote;
    assert.deepEqual(lines.map(l=>[l.sku,l.quantity,l.unitCents]),[['UR-TEST-PT-M',1,1000],['UR-TEST-AR-M',1,1000]]);
    assert.deepEqual([subtotalCents,shippingCents,totalCents,days,capacity],[2000,100,2100,5,2]);
    const conditions={version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines};
    const valid={revision:cart.revision,intentions:cart.items,conditions,proof:cart.quote,
      acceptanceId:accepted.acceptanceId,confirmed:true};
    const key=crypto.randomUUID();
    for (const [patch,status] of [
      [{customerId:'B'},400],[{acceptanceId:'f'.repeat(64)},403],
      [{conditions:{...conditions,totalCents:1}},422],[{conditions:{...conditions,shippingCents:0}},422],
      [{intentions:[{...cart.items[0],quantity:2},cart.items[1]]},409],
      [{intentions:[cart.items[0],{variantId:'v4',sku:'UR-TEST-AR-G',quantity:1}]},409],
      [{intentions:[{...cart.items[0],sku:'unknown'}]},422],
    ]) {
      const res=await request('orders',{...valid,...patch},key);
      assert.equal(res.status,status,'refusal '+Object.keys(patch)[0]+' '+res.data.error);
    }
    assert.equal((await request('orders',valid)).status,400);
    assert.equal(counts(),'1\t0\t0');
    assert.deepEqual(prior,baseline());
    assert.deepEqual(violations,[]);
    console.log('P1 preflight PASS, 8 refusals, accepted pair, zero orders and attempts');
    if (process.argv[2]==='--demonstrate') await demonstrate();
    await logout();
    async function demonstrate() {
      const endpoint=base+'/api/experimental/session/orders';
      const {promise:captured,resolve,reject}=Promise.withResolvers();
      const timer=setTimeout(()=>reject(Error('confirmation_timeout')),30000);
      // Simulate the loss of the response, never a second creation.
      await page.route(endpoint,async route=>{
        try {
          const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ruah-p04:user:A:v1')));
          assert.ok(saved?.key && saved.key===route.request().headers()['idempotency-key']);
          assert.ok(JSON.stringify(saved.body)===route.request().postData());
          assert.deepEqual(saved.body.intentions,valid.intentions);
          assert.deepEqual(saved.body.conditions,conditions);
          // Only the synthetic attempt and cart. Never persist the browser session.
          writeFileSync('.c1/p04-recovery.json',JSON.stringify({saved,cart}),{flag:'wx',mode:0o600});
          const response=await route.fetch({maxRetries:0,maxRedirects:0,timeout:20000});
          resolve({status:response.status(),data:await response.json()});
        } catch (error) { reject(error); }
        finally { await route.abort(); }
      },{times:1});
      await button('Confirmar pedido experimental').click();
      const created=await captured.finally(()=>clearTimeout(timer));
      await button('Consultar tentativa').waitFor();
      assert.equal(created.status,201,created.data.error);
      const receipt=created.data;
      assert.equal(receipt.totalCents,2100);
      assert.equal(counts(),'1\t1\t1');
      const attempt = await page.evaluate(()=>JSON.parse(localStorage.getItem('ruah-p04:user:A:v1')));
      assert.ok(attempt?.key);
      await page.reload();
      await button('Consultar tentativa').click();
      await page.getByText(/Pedido experimental confirmado/).first().waitFor();
      await page.locator('[data-cart-sku]').first().waitFor({state:'detached'});
      const repeat=await request('orders',attempt.body,attempt.key);
      assert.equal(repeat.status,200);
      assert.deepEqual(repeat.data,receipt);
      const change={...attempt.body,conditions:{...conditions,totalCents:1}};
      assert.equal((await request('orders',change,attempt.key)).status,409);
      const byId='orders/'+receipt.orderId;
      assert.deepEqual((await request(byId)).data,receipt);
      await logout();
      assert.equal((await request(byId)).status,401);
      await login('B');
      assert.equal((await request(byId)).status,404);
      assert.equal((await request('orders/attempts/'+attempt.key)).status,404);
      assert.equal((await request('orders',attempt.body,attempt.key)).status,403);
      assert.equal(counts(),'1\t1\t1');
      assert.deepEqual(prior,baseline());
      console.log('P1/P2 PASS 201, lost response, reload, confirmed debit once, 200, 409, B 404, unchanged original schemas',receipt.orderId);
    }
  }
  assert.deepEqual(violations,[]);
} finally { await browser.close(); }
