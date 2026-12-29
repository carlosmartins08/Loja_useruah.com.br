import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:3310';
const checkout = origin + '/checkout';
const guestKey = 'ruah-cart:guest:active:v1';
const cart = JSON.stringify({
  version: 1,
  reserved: [],
  active: {
    version: 1, revision: 'd3-synthetic',
    items: [{ id: 'd3-synthetic', name: 'Item sintético D3', variantId: 'default', quantity: 1, price: 1 }],
  },
});

async function controller() {
  const marker = await readFile(new URL('../../.d3/server.json', import.meta.url), 'utf8');
  const { pid, port } = JSON.parse(marker.replace(/^\uFEFF/, ''));
  if (port !== 3310 || !Number.isSafeInteger(pid) || pid <= 0) throw new Error();
  process.kill(pid, 0);
  return pid;
}

async function launch() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, args: ['--disable-background-networking'] });
    } catch (error) {
      if (!channel) throw error;
    }
  }
}

async function main() {
  if (process.env.USERUAH_D3 !== '1' || !process.env.LOCALAPPDATA) throw new Error();
  const pid = await controller();
  const directory = join(process.env.LOCALAPPDATA, 'UseRuah-D3', 'evidence');
  await mkdir(directory, { recursive: true });
  const browser = await launch();
  const report = {
    path: '/checkout', version: browser.version(), timestamp: new Date().toISOString(),
    passed: false, blocked: 0, nonGetAttempts: 0, commercialAttempts: 0, pageErrors: 0,
    sessionBlocked: false, networkErrors: 0, hydrationErrors: 0,
  };
  try {
    const context = await browser.newContext({
      serviceWorkers: 'block', viewport: { width: 1440, height: 1000 },
      storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: guestKey, value: cart }] }] },
    });
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const document = request.isNavigationRequest() && url.href === checkout;
      const asset = url.pathname.startsWith('/_next/static/') ||
        /^\/(?:assets|brand)\/[\w%./ -]+\.(svg|webp|png|jpe?g|avif)$/i.test(url.pathname);
      if (url.origin !== origin || request.method() !== 'GET' || !(document || asset)) {
        report.blocked++;
        if (request.method() !== 'GET') report.nonGetAttempts++;
        if (url.origin === origin && url.pathname === '/api/auth/session') report.sessionBlocked = true;
        if (/^\/api\/(?:orders|payments|catalog-items|checkout)(?:\/|$)/.test(url.pathname)) report.commercialAttempts++;
        return route.abort('blockedbyclient');
      }
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 60000 });
        if (!response.ok()) {
          report.networkErrors++;
          return route.abort();
        }
        await route.fulfill({ response });
      } catch {
        report.networkErrors++;
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.on('pageerror', () => report.pageErrors++);
    page.on('console', (message) => {
      if (/hydrat|Minified React error #(?:418|419|421|422|423|425)\b/i.test(message.text())) report.hydrationErrors++;
    });
    if (pid !== (await controller())) throw new Error();
    const response = await page.goto(checkout, { timeout: 65000 });
    report.status = response?.status();
    const heading = page.getByRole('heading', { name: 'Compra indisponível', exact: true });
    await heading.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForLoadState('networkidle');
    report.syntheticOnly = await page.evaluate((key) => localStorage.getItem(key), guestKey) === cart;
    report.suspended = await heading.isVisible();
    report.skuNote = await page.getByRole('note').filter({ hasText: /opções de cor e tamanho/i }).isVisible();
    report.backToCart = await page.locator('main a[href="/cart"]').isVisible();
    report.controls = await page.locator('main button, main form, main input, main a:not([href="/cart"]), main [role="button"]').count();
    report.empty = await page.getByRole('heading', { name: /Seu carrinho está vazio/i }).isVisible();
    const text = await page.locator('body').innerText();
    report.sensitive = /(?:mysql|postgres(?:ql)?):\/\/|(?:password|secret|token)\s*[=:]|access denied for user|ECONNREFUSED/i.test(text);
    if (!report.sensitive) {
      await page.screenshot({ path: join(directory, 'checkout-suspension.png'), fullPage: true, animations: 'disabled' });
      report.screenshot = 'checkout-suspension.png';
    }
    report.passed = report.status === 200 && report.syntheticOnly && report.sessionBlocked &&
      report.suspended && report.skuNote && report.backToCart && !report.controls && !report.empty &&
      !report.nonGetAttempts && !report.commercialAttempts && !report.sensitive &&
      !report.pageErrors && !report.hydrationErrors && !report.networkErrors;
  } catch (error) {
    report.failure = error.name === 'TimeoutError' ? 'timeout' : 'browser';
  } finally {
    await browser.close();
  }
  const json = JSON.stringify(report, null, 2);
  await writeFile(join(directory, 'checkout-suspension.json'), json + '\n');
  console.log(json);
  if (!report.passed) process.exitCode = 1;
}

main().catch(() => {
  console.error('D3 indisponível. Verifique USERUAH_D3, LOCALAPPDATA, controlador e navegador local.');
  process.exitCode = 1;
});
