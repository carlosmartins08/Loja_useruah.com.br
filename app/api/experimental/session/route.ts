import { readJsonRequest } from '@/lib/json-request';
import { isKRuntime } from '@/lib/k-runtime';
import { lifetimeSeconds, preview, redeem, session, sessionCookie, tokenFrom, trustedRequest } from '@/lib/k-session';

const anonymous = { owner: null, expiresAt: null };
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

async function handle(request: Request) {
  const timed = () => ({ ...headers, 'x-k-now': String(Date.now()) });
  const fail = (status: number) => Response.json(anonymous, { status, headers });
  try {
    if (!isKRuntime()) return fail(404);
    if (!trustedRequest(request)) return fail(403);
    const token = tokenFrom(request);
    if (request.method === 'GET') return Response.json(await session(token) ?? anonymous, { headers: timed() });
    const cookie = (value: string, seconds: number) =>
      `${sessionCookie}=${value}; Path=/api/experimental/session; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
    if (request.method === 'DELETE') {
      await session(token, true);
      return Response.json(anonymous, { headers: { ...headers, 'Set-Cookie': cookie('', 0) } });
    }

    if (request.method !== 'POST') return fail(405);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415);
    const body = await readJsonRequest(request, 512);
    if (!body.ok) return fail(body.reason === 'payload_too_large' ? 413 : 400);
    const value = body.value;
    if (!value || typeof value !== 'object' || Object.keys(value).length !== 1 ||
        !('code' in value) || typeof value.code !== 'string') return fail(400);
    if (request.headers.get('x-k-intent') === 'reserve') {
      const target = await preview(value.code);
      return target ? Response.json(target, { headers: timed() }) : fail(401);
    }
    const issued = await redeem(value.code);
    if (!issued) return fail(401);
    await session(token, true);
    return Response.json(issued.identity, { headers: { ...timed(), 'Set-Cookie': cookie(issued.token, lifetimeSeconds) } });
  } catch {
    console.error('k_session_dependency_failure');
    return fail(503);
  }
}

export { handle as GET, handle as POST, handle as DELETE };
