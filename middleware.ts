import { NextResponse, type NextRequest } from 'next/server';

const origin = 'http://127.0.0.1:3311';

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const fixture = /^\/qa\/fixture-(black|sand)\.svg$/i.test(pathname);
  if (process.env.USERUAH_C2 !== '1') {
    return fixture ? new NextResponse(null, { status: 404 }) : NextResponse.next();
  }
  const read = request.method === 'GET' || request.method === 'HEAD';
  const cart = process.env.USERUAH_K === '1';
  const identity = cart && pathname === '/api/experimental/session';
  const quote = cart && pathname === '/api/experimental/cart/quote';
  const permitted = read
    ? identity || (cart && pathname === '/cart') || ['/shop', '/product/fixture-shirt', '/api/catalog-items', '/api/auth/session'].includes(pathname)
      || fixture || pathname === '/brand/SVG/logo-wordmark-dark.svg'
      || /^\/[^/]+\.(ico|svg|png|webp)$/.test(pathname)
      || pathname.startsWith('/_next/static/')
    : request.headers.get('origin') === origin &&
      ((identity && request.method === 'DELETE') || (request.method === 'POST' && (identity || quote || (!cart && (/^\/api\/catalog-items\/fixture-shirt\/(ready|publish)$/.test(pathname) ||
       /^\/api\/admin\/impact-reviews\/[\w-]+\/approve$/.test(pathname))))));
  if (process.env.NODE_ENV !== 'development' || request.headers.get('host') !== '127.0.0.1:3311' || !permitted ||
      searchParams.has('campaignId') || request.headers.has('next-action')) {
    return new NextResponse(null, { status: 403 });
  }
  // Cookies on loopback are shared across ports. Never forward another app's session.
  const headers = new Headers(request.headers);
  // NextURL canonicalizes loopback to localhost. Only normalize after exact
  // validation of BOTH Host and Origin, so the route's CSRF check still applies.
  if (!read && !cart) headers.set('origin', request.nextUrl.origin);
  headers.delete('cookie');
  const customer = request.cookies.get('ruah_k_session')?.value;
  if (identity && customer) headers.set('cookie', 'ruah_k_session=' + encodeURIComponent(customer));
  const token = request.cookies.get('ruah_c2_session')?.value;
  if (!cart && !read && token) headers.set('cookie', 'ruah_session=' + encodeURIComponent(token));
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Content-Security-Policy',
    "connect-src 'self' ws://127.0.0.1:3311; img-src 'self' data: blob:; font-src 'self' data:; form-action 'none'; frame-src 'none'; object-src 'none'");
  return response;
}
