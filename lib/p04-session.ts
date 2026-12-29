import { isKRuntime } from '@/lib/k-runtime';
import { session, tokenFrom, trustedRequest, withSessionLock } from '@/lib/k-session';

class InvalidSession extends Error {}

export async function withP04Session(
  request: Request,
  run: (owner: 'A' | 'B', verify: () => Promise<void>) => Promise<Response>,
): Promise<Response> {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  try {
    if (process.env.USERUAH_04A !== '1' || !isKRuntime()) return fail(404, 'not_found');
    if (!trustedRequest(request) || new URL(request.url).search || request.headers.has('next-action')) {
      return fail(403, 'forbidden');
    }
    if (!['GET', 'POST'].includes(request.method)) return fail(405, 'method_not_allowed');
    if (request.method === 'POST' && request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail(415, 'json_required');
    }
    const token = tokenFrom(request);
    const identity = await session(token);
    if (!identity) throw new InvalidSession();
    const verify = async () => {
      const current = await session(token);
      if (current?.owner !== identity.owner || current.expiresAt !== identity.expiresAt) throw new InvalidSession();
    };
    return await withSessionLock(token, async () => {
      await verify();
      const response = await run(identity.owner, verify);
      for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      return response;
    });
  } catch (error) {
    if (error instanceof InvalidSession) return fail(401, 'session_required');
    console.error('p04_dependency_failure');
    return fail(503, 'unavailable');
  }
}
