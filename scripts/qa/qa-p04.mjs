import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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
  assert.deepEqual(violations,[]);
} finally { await browser.close(); }
