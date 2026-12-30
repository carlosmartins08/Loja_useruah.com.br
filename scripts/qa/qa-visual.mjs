import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { probe, main } from '../ops/dev-local.mjs';
import { issueCode } from '../db/visual-code.mjs';

const base = 'http://127.0.0.1:3311';
assert.equal(await main('status'),true,'Inicie a instância visual gerenciada');
const sha = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(await probe(sha),'active','Oferta sintética inativa');
const browser = await chromium.launch({args:['--disable-background-networking']});
const violations = [];
try {
  const ctx = await browser.newContext({serviceWorkers:'block',locale:'pt-BR'});
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || (url.pathname.startsWith('/api/') &&
        !/^\/api\/(experimental\/(session|cart\/quote)|auth\/session|catalog-items)$/.test(url.pathname))) {
      violations.push('forbidden request');
      return route.abort();
    }
    return route.continue();
  });
  const page = await ctx.newPage();
  page.on('pageerror',()=>violations.push('page error'));
  page.setDefaultTimeout(35000);
  const button = name => page.getByRole('button',{name,exact:true});
  const hydrated = page.waitForResponse(r=>r.url()===base+'/api/experimental/session');
  await page.goto(base);
  await hydrated;
  assert.equal(await page.locator('header code').innerText(),sha);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('link',{name:'Ver vitrine'}).click();
  await page.waitForURL(base+'/shop');
  await page.locator('a[href="/product/fixture-shirt"]').first().click();
  await page.waitForURL(base+'/product/fixture-shirt');
  await button('Preta').click();
  await button('M').click();
  await button('Adicionar ao carrinho').click();
  await page.getByRole('dialog').waitFor();
  const confirm=button('Confirmar novas condições');
  if(await confirm.isVisible())await confirm.click();
  await page.locator('[data-quote-status=ready] [data-cart-total="1100"]').waitFor();
  await page.getByRole('dialog').getByRole('link',{name:'Ver carrinho'}).click();
  await page.waitForURL(base+'/cart');
  await page.getByRole('heading',{name:'Visitante'}).waitFor();
  await page.getByLabel('Código de acesso').fill(issueCode()).catch(()=>{throw Error('visual_input');});
  await button('Entrar').click();
  await page.getByRole('heading',{name:'Consumidor A'}).waitFor();
  await page.locator('[data-cart-total="1100"]').waitFor();
  const keys=await page.evaluate(()=>Object.keys(localStorage));
  assert.ok(keys.includes('ruah-visual:user:A:v1') && !keys.some(k=>/^ruah-(k|p04):/.test(k)));
  assert.equal(await button('Confirmar pedido experimental').count(),0);
  await button('Sair').click();
  await page.getByRole('heading',{name:'Visitante'}).waitFor();
  assert.deepEqual(violations,[]);
  console.log('Visual OK: início, vitrine, produto, carrinho, identificação e saída.');
} finally { await browser.close(); }
