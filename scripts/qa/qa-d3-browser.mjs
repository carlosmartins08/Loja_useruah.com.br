import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const phase = process.argv[2];
const healthy = phase === 'healthy' || phase === 'recovered';
const origin = 'http://127.0.0.1:3310';
const pages = [
  { path: '/', name: 'home', empty: 'Nenhum produto publicado entrou em destaque ainda.' },
  { path: '/shop', name: 'shop', empty: 'Nenhum produto encontrado.' },
];

async function controller() {
  const { pid, port } = JSON.parse((await readFile(new URL('../../.d3/server.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
  if (port !== 3310 || !Number.isSafeInteger(pid) || pid <= 0) throw new Error();
  process.kill(pid, 0);
  return pid;
}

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

function asset(url) {
  if (url.pathname.startsWith('/_next/static/')) return true;
  const path = url.pathname === '/_next/image' ? url.searchParams.get('url') : url.pathname;
  return /^\/(?:assets|brand)\/[\w%./ -]+\.(svg|webp|png|jpe?g|avif)$/i.test(path);
}

async function inspect(browser, target, directory) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
  const result = { path: target.path, passed: false, blocked: 0, sessionEffect: false,
    pageErrors: 0, hydrationErrors: 0, connectionErrors: 0, requestErrors: 0 };
  try {
    const page = await context.newPage();
    const inspectError = (message) => {
      if (/hydrat|Minified React error #(?:418|419|421|422|423|425)\b/i.test(message)) result.hydrationErrors++;
      if (/ECONN|ERR_CONNECTION|ETIMEDOUT|ER_ACCESS_DENIED|mysql/i.test(message)) result.connectionErrors++;
    };
    page.on('pageerror', (error) => { result.pageErrors++; inspectError(error.message);
      result.errorType = /ChunkLoadError|Loading chunk/.test(error.message) ? 'chunk' :
        /mysql_runtime_error/.test(error.message) ? 'storage' : 'other'; });
    page.on('console', (message) => inspectError(message.text()));
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const localGet = url.origin === origin && request.method() === 'GET';
      const document = request.isNavigationRequest() && url.href === origin + target.path;
      if (!localGet || !(document || asset(url))) {
        // UserProvider requests the session after mounting. Observe it without contacting the API.
        if (localGet && url.pathname === '/api/auth/session') result.sessionEffect = true;
        result.blocked++;
        return route.abort('blockedbyclient');
      }
      // Playwright normally follows redirects without invoking the route handler again.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 60000 });
        if (response.status() >= 300 && response.status() < 400) {
          result.requestErrors++;
          return route.abort();
        }
        if (!document && !response.ok()) result.requestErrors++;
        await route.fulfill({ response });
      } catch {
        result.requestErrors++;
        if (!page.isClosed()) await route.abort();
      }
    });
    const response = await page.goto(origin + target.path, { timeout: 65000 });
    result.status = response?.status();
    const empty = page.getByText(target.empty, { exact: false }).first();
    const boundary = page.getByRole('heading', { name: /Algo saiu do fluxo esperado/i });
    await empty.or(boundary).first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForLoadState('networkidle');
    result.empty = await empty.isVisible();
    result.error = await boundary.isVisible();
    result.productLinks = await page.locator('a[href^="/product/"], .layout-grid-catalog').count();
    const purchase = /comprar|adicionar .*?(sacola|carrinho)|finalizar (pedido|compra)|ir para (o )?checkout/i;
    result.purchaseControls = await page.getByRole('button', { name: purchase })
      .or(page.getByRole('link', { name: purchase })).or(page.locator('a[href^="/checkout"]:visible')).count();
    const text = await page.locator('body').innerText();
    inspectError(text);
    result.sensitive = /(?:mysql|postgres(?:ql)?):\/\/|(?:password|secret|token)\s*[=:]|access denied for user|ECONNREFUSED/i.test(text);
    if (!result.sensitive) {
      const screenshot = phase + '-' + target.name + '.png';
      await page.screenshot({ path: join(directory, screenshot), fullPage: true, animations: 'disabled' });
      result.screenshot = screenshot;
    }
    result.passed = !result.sensitive && !result.productLinks && !result.purchaseControls &&
      !result.requestErrors && !result.hydrationErrors && (healthy
        ? result.status === 200 && result.sessionEffect && result.empty && !result.error &&
          !result.connectionErrors && !result.pageErrors
        : [200, 500].includes(result.status) && result.error && !result.empty);
  } catch (error) {
    result.failure = error.name === 'TimeoutError' ? 'timeout' : 'browser';
  } finally {
    await context.close();
  }
  return result;
}

async function main() {
  if (process.env.USERUAH_D3 !== '1' || !process.env.LOCALAPPDATA ||
      !['initial-down', 'healthy', 'down', 'recovered'].includes(phase)) throw new Error();
  const pid = await controller();
  const directory = join(process.env.LOCALAPPDATA, 'UseRuah-D3', 'evidence');
  await mkdir(directory, { recursive: true });
  const { browser, channel } = await launch();
  const report = { phase, pid, channel, version: browser.version(), timestamp: new Date().toISOString(), pages: [] };
  try {
    for (const target of pages) {
      if (pid !== (await controller())) throw new Error();
      report.pages.push(await inspect(browser, target, directory));
    }
  } finally {
    await browser.close();
  }
  report.passed = report.pages.every((page) => page.passed);
  const json = JSON.stringify(report, null, 2);
  await writeFile(join(directory, phase + '-browser.json'), json + '\n');
  console.log(json);
  if (!report.passed) process.exitCode = 1;
}

main().catch(() => {
  console.error('D3 indisponível. Verifique fase, USERUAH_D3, LOCALAPPDATA, controlador e navegador local.');
  process.exitCode = 1;
});
