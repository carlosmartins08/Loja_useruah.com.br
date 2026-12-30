import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { permit } from '../ops/dev-design-system.mjs';

const origin = 'http://127.0.0.1:3312';
const gallery = origin + '/design-system';
const capture = process.argv[2] === '--capture';
assert.equal(process.argv.length, capture ? 3 : 2, 'Usage: npm run qa:design-system [-- --capture]');
const head = () => execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
const sha = head();
assert.match(sha, /^[0-9a-f]{40}$/);
const shots = new Map();

async function launch() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      const browser = await chromium.launch({ channel, headless: true, args: ['--disable-background-networking'] });
      return { browser, channel: channel ?? 'chromium' };
    } catch (error) {
      if (!channel) throw error;
    }
  }
}

async function inspect(browser, width) {
  const viewport = { width, height: 900 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  try {
    await context.routeWebSocket('**/*', socket => {
      if (socket.url() === 'ws://127.0.0.1:3312/_next/webpack-hmr') return socket.connectToServer();
      errors.push('Unexpected WebSocket');
      return socket.close();
    });
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && permit({ method: request.method(), url: url.pathname + url.search,
        headers: { ...request.headers(), host: url.host } })) return route.continue();
      errors.push('Blocked ' + request.method() + ' ' + url.pathname);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 250));
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname);
    });
    const response = await page.goto(gallery, { timeout: 90000 });
    assert.equal(response?.status(), 200);
    const status = await page.locator('.ds-bar small').innerText();
    if (capture) assert.ok(status.startsWith('Prévia · '), 'Capture requires a clean preview');
    assert.ok(status.endsWith(sha.slice(0, 8)), status);
    const main = page.locator('main');
    const button = name => page.getByRole('button', { name, exact: true });
    const overflow = async id => {
      const excess = await page.evaluate(() => Math.max(...[document.documentElement, document.querySelector('main')]
        .map(el => el.scrollWidth - el.clientWidth)));
      assert.ok(excess <= 1, width + ' #' + id + ' overflow: ' + excess);
    };
    const section = async id => {
      await page.evaluate(key => { location.hash = key; }, id);
      await page.locator('aside a[aria-current="page"][href="#' + id + '"]').waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await overflow(id);
    };
    const escape = async opener => {
      const dialog = page.locator('dialog[open]');
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(await opener.evaluate(el => el === document.activeElement), 'Focus was not restored');
    };
    await section('identidade');
    const index = button('Abrir índice');
    if (await index.isVisible()) {
      await index.click();
      await escape(index);
    }
    const cdp = await context.newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const fonts = {};
    async function font(selector, family) {
      await page.locator(selector).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const result = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      fonts[selector] = result.fonts.filter(item => item.isCustomFont && item.glyphCount > 0).map(item => item.familyName);
      assert.ok(fonts[selector].some(name => name.includes(family)), JSON.stringify({ selector, result }));
    }
    await section('tipografia');
    await font('main h2', 'Instrument Serif');
    await font('main h2 em', 'Instrument Serif');
    await font('main > p', 'Inter');
    await button('Ficha técnica').click();
    await font('main code', 'JetBrains Mono');
    await overflow('technical');
    await section('movimento');
    await button('Alternar posição').click();
    assert.equal(await main.locator('.ds-track span').first().evaluate(el => getComputedStyle(el).transitionProperty), 'none');
    await section('formularios');
    await main.getByRole('searchbox').fill('GG');
    await main.getByRole('checkbox').check();
    assert.match(await main.getByRole('status').innerText(), /Nenhum tamanho/);
    await section('navegacao');
    const menu = button('Abrir menu');
    await menu.click();
    await escape(menu);
    await page.locator('#breadcrumb-home').click();
    await main.locator('.ds-cover').waitFor();
    await main.getByRole('link', { name: 'Ver prova visual', exact: true }).click();
    await main.locator('a[href="#peca"]').click();
    await page.reload();
    await main.locator('#peca').waitFor();
    await page.waitForFunction(() => document.querySelector('#peca').getBoundingClientRect().top < 200);
    await section('carrinho');
    await main.getByRole('checkbox').check();
    assert.ok(await button('Aumentar quantidade de SOL-AR-M').isDisabled());
    await section('produto');
    const selected = main.locator('.commerce-variants [data-sku]');
    const open = button('Ver carrinho');
    const total = main.locator('[data-cart-total]:visible');
    await button('Preta').click();
    assert.equal(await selected.getAttribute('data-sku'), 'SOL-PT-M');
    for (const [size, label] of [['G', 'Esgotado'], ['GG', 'Oferta expirada']]) {
      await button(size).click();
      assert.ok((await selected.innerText()).includes(label));
      assert.ok(await open.isDisabled());
      assert.equal(await total.count(), 0);
    }
    await button('P').click();
    assert.equal(await selected.getAttribute('data-sku'), 'SOL-PT-P');
    assert.equal(await total.getAttribute('data-cart-total'), '10400');
    await button('Aumentar quantidade de SOL-PT-P').click();
    assert.equal(await total.getAttribute('data-cart-total'), '19300');
    await open.click();
    const dialog = page.locator('dialog[open]');
    assert.equal(await dialog.locator('[data-cart-total]').getAttribute('data-cart-total'), '19300');
    await dialog.getByRole('button', { name: 'Diminuir quantidade de SOL-PT-P' }).click();
    await escape(open);
    assert.equal(await total.getAttribute('data-cart-total'), '10400');
    const ids = await page.locator('aside nav a').evaluateAll(links => links.map(link => link.hash.slice(1)));
    assert.equal(new Set(ids).size, 15);
    for (const id of ids) {
      if (!['identidade', 'tipografia', 'formularios', 'navegacao', 'produto', 'carrinho', 'prova'].includes(id)) await section(id);
    }
    await section('prova');
    await main.locator('img').evaluateAll(images => Promise.all(images.map(img => {
      img.loading = 'eager';
      return img.decode();
    })));
    await overflow('prova');
    assert.equal(await total.getAttribute('data-cart-total'), '10400');
    if (capture) {
      await page.evaluate(() => window.scrollTo(0, 0));
      shots.set('prova-' + width + '.png', await page.screenshot({ fullPage: true, animations: 'disabled' }));
    }
    assert.deepEqual(errors, [], width + 'px: ' + errors.join(' | '));
    return { viewport, status, fonts, sections: ids.length };
  } finally {
    await context.close();
  }
}

async function save(report) {
  assert.equal(head(), sha);
  const parent = resolve('.tmp-browser-shots');
  await mkdir(parent, { recursive: true });
  assert.equal(await realpath(parent), parent);
  const directory = join(parent, 'v2145-' + sha);
  await mkdir(directory);
  const files = [];
  for (const [file, png] of shots) {
    await writeFile(join(directory, file), png, { flag: 'wx' });
    files.push({ file, sha256: createHash('sha256').update(png).digest('hex') });
  }
  await writeFile(join(directory, 'manifest.json'), JSON.stringify({ ...report, files }, null, 2) + '\n', { flag: 'wx' });
  console.log(directory);
}

for (const path of ['/', '/api/auth/me']) {
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  await response.body?.cancel();
  assert.equal(response.status, 403, path + ' must deny GET');
}
const { browser, channel } = await launch();
try {
  const report = { url: gallery + '#prova', sha, channel, version: browser.version(), dpr: 1, reducedMotion: true, results: [] };
  for (const width of [360, 390, 768, 1280, 1440]) {
    const result = await inspect(browser, width);
    report.results.push(result);
    console.log(JSON.stringify(result));
  }
  if (capture) await save(report);
} finally {
  await browser.close();
}
