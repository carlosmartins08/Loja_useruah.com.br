import { NextResponse, type NextRequest } from 'next/server';

const origin = 'http://127.0.0.1:3311';

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const recovery = process.env.USERUAH_04B === '1';
  const forbidden = () => new NextResponse(null, { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
  const run = process.env.USERUAH_04B_RUN;
  if ((process.env.USERUAH_04B !== undefined || run !== undefined) &&
      (!recovery || process.env.USERUAH_04A !== '1' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run ?? ''))) {
    return forbidden();
  }
  const visual = process.env.USERUAH_VISUAL === '1';
  const status = pathname === '/api/experimental/visual/status';
  if (visual && (process.env.USERUAH_C2 !== '1' || process.env.USERUAH_K !== '1' ||
      process.env.USERUAH_04A !== undefined)) {
    return forbidden();
  }
  if (!visual && status && process.env.USERUAH_DS === undefined) return new NextResponse(null, { status: 404 });
  const isolated = process.env.USERUAH_04A === '1';
  if (isolated && (process.env.USERUAH_C2 !== '1' || process.env.USERUAH_K !== '1')) {
    return forbidden();
  }
  const fixture = /^\/qa\/fixture-(black|sand)\.svg$/i.test(pathname);
  const preview = process.env.USERUAH_DS !== undefined;
  const design = pathname === '/design-system';
  const visualDesign = visual && process.env.USERUAH_DESIGN_VISUAL === '1';
  const artwork = pathname === '/brand/SVG/logo-wordmark-light.svg';
  if (design && !preview && !visualDesign) return new NextResponse(null, { status: 404 });
  if (preview || (visualDesign && (design || artwork))) {
    const host = preview ? '127.0.0.1:3312' : '127.0.0.1:3311';
    const source = request.headers.get('origin');
    const socket = pathname === '/_next/webpack-hmr' && source === 'http://' + host &&
      request.headers.get('upgrade')?.toLowerCase() === 'websocket';
    const allowed = design || artwork || fixture || pathname === '/brand/SVG/logo-wordmark-dark.svg'
      || pathname.startsWith('/_next/static/') || socket;
    const profile = preview
      ? ['start', 'work'].includes(process.env.USERUAH_DS ?? '') && process.env.USERUAH_C2 === undefined &&
        process.env.USERUAH_K === undefined && process.env.USERUAH_04A === undefined &&
        process.env.USERUAH_VISUAL === undefined && process.env.USERUAH_DESIGN_VISUAL === undefined &&
        process.env.DATABASE_URL === undefined && process.env.AUTH_SESSION_SECRET === undefined
      : visualDesign;
    const sha = preview ? process.env.USERUAH_DS_SHA : process.env.USERUAH_VISUAL_SHA;
    if (process.env.NODE_ENV !== 'development' || !profile || !/^[a-f0-9]{40}$/.test(sha ?? '') ||
        request.headers.get('host') !== host || (source !== null && source !== 'http://' + host) ||
        request.method !== 'GET' || !allowed || request.headers.has('next-action') ||
        searchParams.has('campaignId') || (design && [...searchParams.keys()].some(key => key !== '_rsc'))) {
      return forbidden();
    }
    const clean = new Headers(request.headers);
    clean.delete('cookie');
    clean.delete('authorization');
    if (design) clean.set('x-useruah-design', '1');
    const response = NextResponse.next({ request: { headers: clean } });
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Content-Security-Policy',
      "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
      "connect-src 'self' ws://" + host + "; img-src 'self' data:; font-src 'self' data:; " +
      "form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
    return response;
  }
  if (process.env.USERUAH_C2 !== '1') {
    return fixture ? new NextResponse(null, { status: 404 }) : NextResponse.next();
  }
  const read = request.method === 'GET' || request.method === 'HEAD';
  const cart = process.env.USERUAH_K === '1';
  const identity = cart && pathname === '/api/experimental/session';
  const quote = cart && pathname === '/api/experimental/cart/quote';
  const terms = isolated && pathname === '/api/experimental/session/terms';
  const orders = isolated && pathname === '/api/experimental/session/orders';
  const lookup = isolated && /^\/api\/experimental\/session\/orders\/(attempts\/)?[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pathname);
  const protectedPath = terms || orders || lookup || (isolated && identity);
  const visualRead = visual && (pathname === '/' || (request.method === 'GET' &&
    ((status && searchParams.size === 0) || (pathname === '/_next/webpack-hmr' &&
      request.headers.get('origin') === origin && request.headers.get('upgrade')?.toLowerCase() === 'websocket'))));
  const permitted = read
    ? visualRead || (request.method === 'GET' && (terms || lookup || (orders && recovery))) || identity || (cart && pathname === '/cart') || ['/shop', '/product/fixture-shirt', '/api/catalog-items', '/api/auth/session'].includes(pathname)
      || fixture || pathname === '/brand/SVG/logo-wordmark-dark.svg'
      || /^\/[^/]+\.(ico|svg|png|webp)$/.test(pathname)
      || pathname.startsWith('/_next/static/')
    : request.headers.get('origin') === origin &&
      ((identity && request.method === 'DELETE') || (request.method === 'POST' && (identity || terms || orders || quote || (!cart && (/^\/api\/catalog-items\/fixture-shirt\/(ready|publish)$/.test(pathname) ||
       /^\/api\/admin\/impact-reviews\/[\w-]+\/approve$/.test(pathname))))));
  if (process.env.NODE_ENV !== 'development' || request.headers.get('host') !== '127.0.0.1:3311' || !permitted ||
      (protectedPath && (searchParams.size > 0 || request.method === 'HEAD')) ||
      searchParams.has('campaignId') || request.headers.has('next-action')) {
    return forbidden();
  }
  // Cookies on loopback are shared across ports. Never forward another app's session.
  const headers = new Headers(request.headers);
  // NextURL canonicalizes loopback to localhost. Only normalize after exact
  // validation of BOTH Host and Origin, so the route's CSRF check still applies.
  if (!read && !cart) headers.set('origin', request.nextUrl.origin);
  headers.delete('x-useruah-design');
  headers.delete('cookie');
  const name = visual ? 'ruah_visual_session' : isolated ? 'ruah_p04_session' : 'ruah_k_session';
  const customer = request.cookies.get(name)?.value;
  if ((identity || protectedPath) && customer) {
    const matches = request.headers.get('cookie')?.split(/;\s*/).filter(value => value.startsWith(name + '='));
    if ((visual || isolated) && matches?.length !== 1) return forbidden();
    headers.set('cookie', name + '=' + encodeURIComponent(customer));
  }
  const token = request.cookies.get('ruah_c2_session')?.value;
  if (!cart && !read && token) headers.set('cookie', 'ruah_session=' + encodeURIComponent(token));
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Content-Security-Policy',
    "connect-src 'self' ws://127.0.0.1:3311; img-src 'self' data: blob:; font-src 'self' data:; form-action 'none'; frame-src 'none'; object-src 'none'");
  return response;
}
