import { mkdir, open, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { readCatalogItemMysqlStrict } from './catalog-item-store';
import { catalogItemId } from './c2-catalog-fixture.mjs';
import { currentKRevision } from './k-quote';
import { getMysqlPool } from './mysql-runtime';
import { readJsonRequest } from './json-request';
import { withP04Session } from './p04-session';
import { readAcceptance, term } from './p04-terms';
import { freezeSelection, requestHash, uuid, validInput } from './p04-contract';
import { lookup, place, Refusal } from './p04-store';

function fail(status:number,error:string) { return Response.json({error},{status}); }
function receipt(order: Record<string,unknown>, status=200) {
  const { orderId,confirmedAt,version,subtotalCents,shippingCents,totalCents,days } = order;
  const lines = (order.lines as Record<string,unknown>[]).map(
    ({sku,variantId,name,color,size,quantity,unitCents,totalCents}) =>
      ({sku,variantId,name,color,size,quantity,unitCents,totalCents}));
  return Response.json({ orderId,confirmedAt,version,subtotalCents,shippingCents,totalCents,days,
    lines, currency:'BRL', experimental:true },{status});
}

export function findOrder(request: Request, by:'key'|'id', value:string) {
  return withP04Session(request,async (owner, verify) => {
    if (!uuid.test(value)) return fail(404,'not_found');
    const db = await getMysqlPool();
    if (!db) throw Error('missing_pool');
    const found = await lookup(db,owner,by,value);
    await verify();
    return found ? receipt(found.order) : fail(404,'not_found');
  });
}

// The revision lives outside MySQL. Cooperating CLI writers use the same exclusive file.
// A crashed holder requires inspection, never automatic deletion by a different request.
async function withOffer<T>(run:()=>Promise<T>) {
  await mkdir(join(process.cwd(),'.c2-store'),{recursive:true,mode:0o700});
  const path = join(process.cwd(),'.c2-store','p04-offer.lock');
  let handle;
  for (let i=0; ; i++) {
    try { handle = await open(path,'wx',0o600); break; }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || i >= 120) throw e;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
  }
  try { return await run(); }
  finally { await handle.close(); await unlink(path); }
}

export function createOrder(request:Request) {
  return withP04Session(request,async (owner,verify) => {
    if (owner !== 'A') return fail(403,'read_only');
    const key = request.headers.get('idempotency-key');
    if (!key || !uuid.test(key)) return fail(400,'attempt_key_required');
    const input = await readJsonRequest(request,8192);
    if (!input.ok) return fail(input.reason==='payload_too_large'?413:400,input.reason);
    const body = input.value;
    if (!validInput(body)) return fail(400,'invalid_request');
    const db = await getMysqlPool();
    if (!db) throw Error('missing_pool');
    const hash = requestHash(owner,body);
    let deadline: number | undefined;
    try {
      const result = await withOffer(()=>place(db,owner,key,hash,async connection=>{
        await verify();
        // Keep the publication row stable until commit. The application has SELECT only.
        await connection.execute('SELECT catalog_item_id FROM catalog_items WHERE catalog_item_id=? FOR SHARE',[catalogItemId]);
        const acceptance = await readAcceptance(connection,owner);
        if (!acceptance || acceptance.acceptanceId !== body.acceptanceId) throw new Refusal(403,'acceptance_required');
        const product = await readCatalogItemMysqlStrict(connection,catalogItemId);
        const snapshot = freezeSelection(product?.raw ?? null,body,currentKRevision(),
          process.env.AUTH_SESSION_SECRET ?? '',Date.now());
        deadline = Date.parse(snapshot.expiresAt);
        return { ...snapshot, acceptance:{...acceptance,type:term.type,version:term.version,contentId:term.contentId} };
      },async ()=>{
        await verify();
        if (deadline !== undefined && !(Date.now()<deadline)) throw new Refusal(409,'expired');
      }));
      await verify();
      return receipt(result.order,result.status);
    } catch (error) {
      if (error instanceof Refusal) return fail(error.status,error.message);
      throw error;
    }
  });
}
