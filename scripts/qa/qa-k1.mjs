import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = 'http://127.0.0.1:3311';
const folder = '.c2-evidence/k132';
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  env: Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(SYSTEMROOT|WINDIR|PATH|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|PROGRAMFILES|HOME)$/i.test(key))),
  args: ['--disable-background-networking'],
});
const errors = [];
const black = 'UR-TEST-PT-M';
const sand = 'UR-TEST-AR-M';

async function journey(width, height) {
  const mobile = width < 600;
  const context = await browser.newContext({ viewport: {width,height}, isMobile:mobile,
    hasTouch:mobile, locale:'pt-BR', serviceWorkers:'block', reducedMotion:'reduce' });
  const restrict = route => {
    const url = new URL(route.request().url());
    if (url.origin === base && !/^\/api\/(orders|payments|production|terms)/.test(url.pathname)) return route.continue();
    errors.push('Prohibited request');
    return route.abort();
  };
  await context.route('**/*',restrict);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.name));
  const button = name => page.getByRole('button',{name,exact:true});
  const press = async name => {
    const target = button(name);
    if (mobile) return target.tap();
    await target.focus();
    await page.keyboard.press('Space');
  };
  const price = async total => {
    await page.locator('[data-quote-status="ready"] [data-cart-total="'+total+'"]').waitFor();
    await page.getByText('Atualizando carrinho…').first().waitFor({state:'hidden'});
  };
  const drawer = page.getByRole('dialog',{name:'Carrinho experimental'});
  const choose = async (color,size) => {
    await press(color);
    await press(size);
    await page.locator('[data-sku]').waitFor();
  };
  const add = async total => {
    await button('Adicionar ao carrinho').click();
    await drawer.waitFor();
    const confirm = button('Confirmar novas condições');
    if (await confirm.isVisible()) {
      const response = page.waitForResponse('**/api/experimental/cart/quote');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await response;
      await page.getByText('Atualizando carrinho…').first().waitFor({state:'hidden'});
      await confirm.click();
    }
    await price(total);
  };
  const check = async () => {
    await price(2100);
    assert.deepEqual(await page.locator('[data-cart-sku]').evaluateAll(rows => rows.map(row=>row.dataset.cartSku).sort()),[sand,black]);
    for (const sku of [black,sand]) {
      const row = page.locator('[data-cart-sku="'+sku+'"]');
      assert.equal(await row.locator('output').innerText(),'1');
      assert.match(await row.innerText(),/10,00/);
      const img = row.locator('img');
      await img.evaluate(node => node.decode());
      assert.ok((await img.getAttribute('src')).includes(sku === sand ? 'fixture-sand' : 'fixture-black'));
    }
    const summary = await page.locator('dl').last().innerText();
    assert.match(summary,/20,00/);
    assert.match(summary,/1,00/);
    assert.match(summary,/5 dias/);
    assert.match(summary,/21,00/);
    assert.match(summary,/2 peças/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  await page.goto(base+'/shop',{timeout:90000});
  await page.locator('a[href*="fixture-shirt"]').first().click();
  await choose('Areia','G');
  assert.ok(await button('Adicionar ao carrinho').isDisabled());
  await choose('Preta','M');
  await add(1100);
  await press('Continuar navegando');
  await add(2100);
  assert.equal(await drawer.locator('[data-cart-sku]').count(),1);
  await press('Diminuir quantidade de '+black);
  await price(1100);
  await press('Continuar navegando');
  await choose('Areia','M');
  await add(2100);
  await check();
  await press('Aumentar quantidade de '+black);
  await page.getByText(/Limite de capacidade/).first().waitFor();
  await check();
  await press('Remover '+sand);
  await price(1100);
  assert.equal(await drawer.locator('[data-cart-sku]').count(),1);
  await press('Continuar navegando');
  await add(2100);
  await drawer.getByRole('link',{name:'Ver carrinho'}).click();
  await page.waitForURL(base+'/cart');
  await page.reload();
  await check();
  await page.screenshot({path:folder+'/k1-'+width+'.png',fullPage:true});
  if (!mobile) {
    // Playwright clocks affect every tab of the context. Copy only the synthetic guest state.
    const isolated = await browser.newContext({ serviceWorkers:'block', storageState:{
      cookies:[], origins:(await context.storageState()).origins.filter(entry => entry.origin === base)
    } });
    await isolated.route('**/*', restrict);
    const probe = await isolated.newPage();
    probe.setDefaultTimeout(15000);
    await probe.clock.install();
    const endpoint = '**/api/experimental/cart/quote';
    const response = probe.waitForResponse(endpoint);
    await probe.goto(base+'/cart');
    const { expiresAt, serverNowMs } = await (await response).json();
    await probe.locator('[data-cart-total="2100"]').waitFor();
    const stalled = probe.waitForRequest(endpoint);
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    await probe.route(endpoint, async route => { await hold; await route.abort(); });
    await probe.clock.fastForward(Date.parse(expiresAt) - serverNowMs + 1);
    await stalled;
    const verifyExpired = async () => {
      await probe.locator('[data-quote-status="none"]').waitFor();
      assert.equal(await probe.locator('[data-cart-total]').count(),0);
      assert.doesNotMatch(await probe.locator('main').innerText(),/10,00|20,00|1,00|5 dias|Capacidade compartilhada/);
      for (const sku of [black,sand]) {
        const row = probe.locator('[data-cart-sku="'+sku+'"]');
        assert.equal(await row.locator('output').innerText(),'1');
        assert.ok((await row.locator('img').getAttribute('src')).includes(sku === sand ? 'fixture-sand' : 'fixture-black'));
        assert.ok((await row.innerText()).includes(sku));
      }
    };
    try {
      await verifyExpired();
      await probe.screenshot({path:folder+'/expired.png',fullPage:true});
    } finally { release(); }
    await probe.getByText(/Não foi possível conferir/).first().waitFor();
    await verifyExpired();
    await isolated.close();
    console.log('K1 expiry PASS: delayed quote and offline, both SKU images retained');
  }
  console.log('K1 PASS',width,black,sand,2100);
  if (process.argv[2] === '--identity') {
    const { identity } = await import('./qa-k2.mjs');
    await identity({ context, page, width, check, folder, base });
  }
  await context.close();
}

try {
  await journey(1366,900);
  await journey(390,844);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
