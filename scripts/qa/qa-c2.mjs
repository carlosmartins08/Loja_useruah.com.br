import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import ts from 'typescript';
import { variants } from '../../lib/c2-catalog-fixture.mjs';

const base = 'http://127.0.0.1:3311';
const path = '/api/catalog-items';
const product = '/product/fixture-shirt';
const publish = path + '/fixture-shirt/publish';
const reason = 'Revisão experimental de exibição da grade D2 sem impressão ou venda';
assert.equal(process.env.USERUAH_C2, '1');
assert.equal(process.env.AUTH_SESSION_SECRET?.length, 64);
assert.equal(new URL(process.env.DATABASE_URL).pathname, '/useruah_journey_disposable');

function moduleUrl(file) {
  const { outputText } = ts.transpileModule(readFileSync('lib/' + file + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const code = outputText.replace('@/lib/runtime-environment', () => moduleUrl('runtime-environment'));
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
const { encodeSessionToken } = await import(moduleUrl('session-token'));
function session(role) {
  const userId = 'c2-' + role;
  return encodeSessionToken({ userId, userName: userId, userEmail: userId + '@example.invalid',
    userRole: role, activeRole: role, roles: [role] }, { expiresAt: Math.floor(Date.now()/1000) + 90 });
}
async function api(url, role, data, expected, overrides = {}) {
  const response = await fetch(base + url, { redirect: 'error', method: data ? 'POST' : 'GET',
    headers: { origin: base, 'content-type': 'application/json',
      ...(role ? { cookie: 'ruah_c2_session=' + session(role) } : {}), ...overrides },
    body: data && JSON.stringify(data) });
  const body = await response.json().catch(() => ({}));
  console.log(url, role || 'anonymous', response.status, body.error ?? '', body.detail ?? '');
  assert.ok([expected].flat().includes(response.status), 'Unexpected HTTP status for ' + url);
  return body;
}
async function listing() {
  const data = await api(path, null, null, 200);
  assert.ok(Array.isArray(data.items));
  assert.doesNotMatch(JSON.stringify(data), /holderId|authorId|canPrint|supplierId|manufacturerId|pricingPolicy/);
  return data.items;
}
const browser = await chromium.launch({
  env: Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(SYSTEMROOT|WINDIR|PATH|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|PROGRAMFILES|HOME)$/i.test(key))),
  args: ['--disable-background-networking'] });
const errors = [];
async function newPage(width, height) {
  const context = await browser.newContext({ viewport: {width,height}, isMobile:width<600,
    hasTouch:width<600, locale:'pt-BR', serviceWorkers:'block', reducedMotion:'reduce' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    errors.push('external ' + url.host);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message.slice(0,180)));
  page.on('console', msg => {
    if (msg.type() === 'error' || /hydrat|did not match/i.test(msg.text())) errors.push(msg.text().slice(0,180));
  });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status()+' '+new URL(r.url()).pathname); });
  return page;
}
async function curate() {
  const payload = {reason};
  await api('/shop?campaignId=outside',null,null,403);
  await api(publish, null, payload, 401, {'x-actor-role':'platform_admin','x-actor-id':'c2-test'});
  assert.equal((await api(publish, 'customer', payload, 403)).error, 'forbidden');
  await api(publish, 'curator', payload, 403, {origin:'http://127.0.0.1:3000'});
  await api(publish, null, payload, 401, {cookie:'ruah_session='+session('curator')});
  if ((await listing()).length) {
    console.log('C2 already published, verifying without republishing');
    return;
  }
  const { prepareDraft } = await import('./c2-draft.mjs');
  const draft = await prepareDraft();
  assert.ok(draft.reviewId);
  assert.deepEqual(await listing(), []);
  const page = await newPage(1366,900);
  await page.goto(base+'/shop',{waitUntil:'networkidle', timeout:90000});
  assert.equal(await page.locator('a[href*="fixture-shirt"]').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/Camiseta masculina tradicional/);
  await page.context().close();
  console.log('C2 hidden before publication',draft.item.publicationStatus);
  if (draft.item.publicationStatus === 'draft') {
    await api(publish,'curator',payload,409);
    if (draft.reviewStatus === 'pending_review') await api(path+'/fixture-shirt/ready','curator',payload,409);
    await api('/api/admin/impact-reviews/other/approve','platform_admin',payload,404);
    if (draft.reviewStatus !== 'approved') await api('/api/admin/impact-reviews/'+draft.reviewId+'/approve','platform_admin',payload,200);
    await api(path+'/fixture-shirt/ready','curator',payload,200);
  }
  assert.equal((await api(publish,'customer',payload,403)).error, 'forbidden');
  assert.deepEqual(await listing(),[]);
  await api(publish,'curator',payload,200);
}
async function inspect(width,height,mode) {
  const page = await newPage(width,height);
  const shot = async name => {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
    await page.screenshot({path:'.c2-evidence/'+mode+'-'+name+'.png', animations:'disabled', fullPage:true});
  };
  await page.goto(base+'/shop',{waitUntil:'networkidle',timeout:90000});
  const link = page.locator('a[href*="fixture-shirt"]').first();
  await link.waitFor();
  await shot('shop');
  if (mode==='desktop') {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.ok(await link.evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Enter');
  } else await link.tap();
  await page.waitForURL(base+product,{timeout:90000});
  await page.waitForLoadState('networkidle');
  assert.ok(await page.locator('h1').isVisible());
  assert.equal(await page.getByRole('group').filter({has:page.getByRole('button')}).count(),2);
  const status = page.locator('[data-variant-id][data-sku]');
  const button = name => page.getByRole('button',{name,exact:true});
  for (const v of variants) {
    for (const name of [v.colorId==='black'?'Preta':'Areia',v.sizeId]) {
      const control=button(name);
      if (mode==='desktop') {
        await control.focus();
        await page.keyboard.press('Space');
      } else await control.tap();
      assert.equal(await control.getAttribute('aria-pressed'),'true');
    }
    assert.equal(await status.getAttribute('data-variant-id'),v.variantId);
    assert.equal(await status.getAttribute('data-sku'),v.sku);
    const text=await status.innerText();
    assert.ok(text.includes(v.sku));
    assert.match(text,v.inStock?/disponível/i:/esgotad/i);
    if (v.inStock) assert.match(text,/10,00/);
    const hero = page.locator('img[src*="fixture-'+v.colorId+'"]:visible').first();
    await hero.waitFor();
    await hero.evaluate(img => img.decode());
    assert.ok(await hero.evaluate(img => img.complete && img.naturalWidth > 0 && img.alt.trim().length > 0));
    if (v.variantId==='v1'||v.variantId==='v4') await shot(v.variantId);
  }
  assert.ok(await button('Compra pausada').isDisabled());
  await page.clock.setFixedTime(new Date(Date.now()+48*3600000));
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await page.getByText(/oferta expirada/i).first().waitFor();
  assert.doesNotMatch(await status.innerText(),/10,00|Disponível/);
  assert.equal(await page.getByRole('button',{name:/comprar|adicionar ao carrinho/i,disabled:false}).count(),0);
  console.log('C2',mode,'4 SKUs, images, selection, stock, expiry PASS');
  await page.context().close();
}
try {
  mkdirSync('.c2-evidence',{recursive:true});
  await curate();
  const items=await listing();
  assert.equal(items.length,1);
  assert.equal(items[0].variants.length,4);
  for(const [i,v] of variants.entries()){
    const row=items[0].variants[i];
    for(const key of Object.keys(v)) assert.equal(row[key],v[key]);
    assert.equal(row.price,10);
    assert.equal(row.status,v.inStock?'available':'sold_out');
  }
  await inspect(1440,960,'desktop');
  await inspect(390,844,'mobile');
  assert.deepEqual(errors,[]);
} finally {
  if(errors.length) console.error(errors.slice(0,10));
  await browser.close();
}
