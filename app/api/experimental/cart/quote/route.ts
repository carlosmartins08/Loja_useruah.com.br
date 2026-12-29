import { catalogItemId } from '@/lib/c2-catalog-fixture.mjs';
import { readCatalogItemMysqlStrict } from '@/lib/catalog-item-store';
import { readJsonRequest } from '@/lib/json-request';
import { currentKRevision, quoteKCart, validKRequest } from '@/lib/k-quote';
import { isKRuntime } from '@/lib/k-runtime';
import { getMysqlPool } from '@/lib/mysql-runtime';

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function POST(request: Request) {
  const fail = (status: number) => Response.json({ error: 'quote_unavailable' }, { status, headers });
  try {
    if (!isKRuntime()) return fail(404);
    if (request.headers.get('host') !== '127.0.0.1:3311' ||
        request.headers.get('origin') !== 'http://127.0.0.1:3311') return fail(403);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415);
    const body = await readJsonRequest(request, 4096);
    if (!body.ok) return fail(body.reason === 'payload_too_large' ? 413 : 400);
    if (!validKRequest(body.value)) return fail(400);
    const pool = await getMysqlPool();
    if (!pool) return fail(503);
    const row = await readCatalogItemMysqlStrict(pool, catalogItemId);
    const quote = quoteKCart(row?.raw ?? null, body.value, currentKRevision(), process.env.AUTH_SESSION_SECRET ?? '');
    return Response.json(quote, { headers });
  } catch {
    console.error('k_quote_dependency_failure');
    return fail(503);
  }
}
