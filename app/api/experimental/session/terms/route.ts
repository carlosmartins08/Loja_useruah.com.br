import { readJsonRequest } from '@/lib/json-request';
import { getMysqlPool } from '@/lib/mysql-runtime';
import { withP04Session } from '@/lib/p04-session';
import { acceptTerms, readAcceptance, term } from '@/lib/p04-terms';

export function GET(request: Request) {
  return withP04Session(request, async (owner, verify) => {
    const db = await getMysqlPool();
    if (!db) throw new Error('missing_pool');
    const acceptance = await readAcceptance(db, owner);
    await verify();
    return Response.json({ term, acceptance });
  });
}

export function POST(request: Request) {
  return withP04Session(request, async (owner, verify) => {
    if (owner !== 'A') return Response.json({ error: 'read_only' }, { status: 403 });
    const body = await readJsonRequest(request, 512);
    if (!body.ok) return Response.json({ error: body.reason }, { status: body.reason === 'payload_too_large' ? 413 : 400 });
    const input = body.value;
    if (!input || typeof input !== 'object' || Object.keys(input).length !== 4 ||
        !('accepted' in input) || input.accepted !== true || !('type' in input) ||
        !('version' in input) || !('contentId' in input)) {
      return Response.json({ error: 'invalid_acceptance' }, { status: 400 });
    }
    if (input.type !== term.type || input.version !== term.version || input.contentId !== term.contentId) {
      return Response.json({ error: 'term_mismatch' }, { status: 409 });
    }
    const db = await getMysqlPool();
    if (!db) throw new Error('missing_pool');
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const { acceptance, created } = await acceptTerms(connection, owner);
      await verify();
      await connection.commit();
      return Response.json({ term, acceptance }, { status: created ? 201 : 200 });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  });
}
