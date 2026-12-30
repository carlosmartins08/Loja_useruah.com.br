import { readCatalogItemMysqlStrict } from '@/lib/catalog-item-store';
import { catalogItemId } from '@/lib/c2-catalog-fixture.mjs';
import { matchesC2Draft } from '@/lib/c2-catalog';
import { currentKRevision } from '@/lib/k-quote';
import { isKRuntime } from '@/lib/k-runtime';
import { trustedRequest } from '@/lib/k-session';
import { getMysqlPool } from '@/lib/mysql-runtime';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  const sha = process.env.USERUAH_VISUAL_SHA;
  if (process.env.USERUAH_VISUAL !== '1' || process.env.USERUAH_04A !== undefined ||
      process.env.NODE_ENV !== 'development' || !sha || !/^[a-f0-9]{40}$/.test(sha) ||
      !trustedRequest(request) || new URL(request.url).search) return new Response(null, { status: 404, headers });
  try {
    if (!isKRuntime()) throw Error('profile');
    const db = await getMysqlPool();
    if (!db) throw Error('database');
    const product = await readCatalogItemMysqlStrict(db, catalogItemId);
    if (!product || product.raw.publicationStatus !== 'published' || !matchesC2Draft(product.raw)) {
      return Response.json({ error: 'catalog' }, { status: 503, headers });
    }
    const revision = currentKRevision();
    return Response.json({ profile: 'visual', sha,
      offer: !revision ? 'missing' : revision.expiresAtMs <= Date.now() ? 'expired' : 'active',
    }, { headers });
  } catch {
    console.error('visual_readiness_failed');
    return Response.json({ error: 'unavailable' }, { status: 503, headers });
  }
}
