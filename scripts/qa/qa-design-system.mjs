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
      const excess = await page.evaluate(() => Math.max(...[document.documentElement, document.querySelector('main'), ...document.querySelectorAll('aside nav, dialog[open], dialog[open] nav')]
        .map(el => el.scrollWidth - el.clientWidth)));
      assert.ok(excess <= 1, width + ' #' + id + ' overflow: ' + excess);
    };
    const escape = async opener => {
      const dialog = page.locator('dialog[open]');
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(await opener.evaluate(el => el === document.activeElement), 'Focus was not restored');
    };
    const index = button('Abrir índice');
    const checkIndex = async id => {
      const mobile = width < 1024;
      if (mobile) await index.click();
      const panel = page.locator(mobile ? 'dialog[open]' : 'aside');
      const nav = panel.locator('nav[aria-label="Seções"]');
      await nav.waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assert.equal(await nav.locator('a[aria-current="page"]').getAttribute('href'), '#' + id);
      const numbers = await nav.locator('a > span').evaluateAll(spans => spans.map(span => {
        const range = document.createRange();
        range.selectNodeContents(span);
        const rects = range.getClientRects();
        return [span.textContent, rects.length, rects[0]?.width > 0 && span.scrollWidth <= span.clientWidth + 1];
      }));
      assert.deepEqual(numbers, Array.from({ length: 15 }, (_, i) => [String(i + 1).padStart(2, '0'), 1, true]),
        width + ' #' + id + ' index numbers');
      await overflow(id + ' index');
      if (capture && width === 1280 && id === 'estados') {
        shots.set('indice-estados-1280.png', await page.screenshot({ animations: 'disabled' }));
      }
      if (mobile) await escape(index);
    };
    const section = async id => {
      await page.evaluate(key => { location.hash = key; }, id);
      await page.locator('aside a[aria-current="page"][href="#' + id + '"]').waitFor({ state: 'attached' });
      await checkIndex(id);
      await overflow(id);
    };
    await section('identidade');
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
    const variants = main.locator('.commerce-variants');
    const selected = variants.locator('[data-sku]');
    const open = button('Ver carrinho');
    const total = main.locator('[data-cart-total]:visible');
    const dialog = page.locator('dialog[open]');
    const states = { P: 'available', M: 'available', G: 'sold_out', GG: 'expired' };
    const skuOf = (color, size) => 'SOL-' + (color === 'Preta' ? 'PT' : 'AR') + '-' + size;
    const fixture = color => '/qa/fixture-' + (color === 'Preta' ? 'black' : 'sand') + '.svg';
    const selection = async (color, size) => {
      const sku = skuOf(color, size);
      const valid = states[size] === 'available';
      for (const option of ['Preta', 'Areia', ...Object.keys(states)]) {
        const control = button(option);
        assert.equal(await control.getAttribute('aria-pressed'), String(option === size || option === color), sku + ' ' + option);
        if (states[option]) assert.equal(await control.getAttribute('data-availability'), states[option], option);
      }
      await selected.waitFor();
      assert.equal(await selected.getAttribute('data-sku'), sku);
      const text = await selected.innerText();
      assert.ok(text.includes(sku) && text.includes(color), text);
      assert.match(text.replace(sku, ''), new RegExp('\\b' + size + '\\b'));
      assert.match(text, valid ? /\bDisponível\b/ : size === 'G' ? /Esgotado/ : /Oferta expirada/);
      assert.doesNotMatch(await main.locator('.commerce-card').innerText(), /R\$/);
      assert.equal(await open.isDisabled(), !valid);
      if (valid) {
        assert.match(text, /R\$\s*89,00/);
      } else {
        assert.doesNotMatch(await variants.innerText(), /R\$/);
        assert.equal(await main.locator('.commerce-summary:visible, .commerce-quantity:visible, [data-cart-total]:visible').count(), 0);
      }
      await overflow(sku);
    };
    const summary = async (scope, sku, quantity) => {
      const output = scope.locator('.commerce-quantity:visible output');
      assert.equal(await output.getAttribute('aria-label'), 'Quantidade de ' + sku);
      assert.equal(await output.innerText(), String(quantity));
      const details = scope.locator('.commerce-summary:visible');
      const text = await details.innerText();
      assert.match(text, quantity === 2 ? /Subtotal\s*R\$\s*178,00/ : /Subtotal\s*R\$\s*89,00/);
      assert.match(text, /Frete único\s*R\$\s*15,00/);
      assert.match(text, /Prazo estimado\s*5 dias/);
      assert.match(text, quantity === 2 ? /Total simulado\s*R\$\s*193,00/ : /Total simulado\s*R\$\s*104,00/);
      assert.equal(await details.locator('[data-cart-total]').getAttribute('data-cart-total'), String(quantity * 8900 + 1500));
    };
    const cart = async (color, size, quantity) => {
      const sku = skuOf(color, size);
      await summary(main, sku, quantity);
      await open.click();
      await dialog.waitFor();
      await summary(dialog, sku, quantity);
      const image = dialog.locator('img');
      await image.waitFor();
      assert.equal(await image.getAttribute('src'), fixture(color));
      await image.evaluate(img => img.decode());
      const text = await dialog.innerText();
      assert.ok(text.includes(sku) && text.includes(color), text);
      assert.match(text.replace(sku, ''), new RegExp('\\b' + size + '\\b'));
      assert.match(text, /\bDisponível\b/);
      assert.match(text, /R\$\s*89,00/);
      await overflow(sku + ' drawer');
    };
    const chooseSize = async size => {
      const option = button(size);
      await option.focus();
      await page.keyboard.press(size === 'P' ? 'Space' : 'Enter');
      assert.ok(await option.evaluate(el => el === document.activeElement), 'Lost focus on ' + size);
    };
    await selection('Areia', 'M');
    await cart('Areia', 'M', 1);
    await escape(open);
    await button('Preta').click();
    await selection('Preta', 'M');
    for (const size of ['G', 'GG']) {
      await chooseSize(size);
      await selection('Preta', size);
      if (capture && width === 360 && size === 'G') {
        await variants.evaluate(el => el.scrollIntoView({ block: 'center' }));
        shots.set('produto-preta-g-esgotado-360.png', await page.screenshot({ animations: 'disabled' }));
      }
    }
    await chooseSize('P');
    await selection('Preta', 'P');
    await summary(main, 'SOL-PT-P', 1);
    await button('Aumentar quantidade de SOL-PT-P').click();
    await cart('Preta', 'P', 2);
    if (capture && width === 390) {
      shots.set('carrinho-preta-p-2-390.png', await page.screenshot({ animations: 'disabled' }));
    }
    await dialog.getByRole('button', { name: 'Diminuir quantidade de SOL-PT-P' }).click();
    await summary(dialog, 'SOL-PT-P', 1);
    await escape(open);
    await summary(main, 'SOL-PT-P', 1);
    await button('Areia').click();
    await selection('Areia', 'P');
    await summary(main, 'SOL-AR-P', 1);
    const ids = await page.locator('aside nav a').evaluateAll(links => links.map(link => link.hash.slice(1)));
    assert.equal(new Set(ids).size, 15);
    for (const id of ids) {
      if (!['identidade', 'tipografia', 'formularios', 'navegacao', 'produto', 'carrinho', 'movimento', 'estados', 'prova'].includes(id)) await section(id);
    }
    await section('estados');
    await main.getByRole('combobox').selectOption({ label: 'Indisponível' });
    const absent = button('P');
    assert.equal(await absent.getAttribute('data-availability'), 'unavailable');
    assert.ok(await absent.isDisabled());
    await overflow('combinação ausente');
    await button('Areia').click();
    assert.ok(await absent.isEnabled());
    await chooseSize('P');
    assert.equal(await selected.getAttribute('data-sku'), 'SOL-AR-P');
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
  assert.equal(shots.size, 8);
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
