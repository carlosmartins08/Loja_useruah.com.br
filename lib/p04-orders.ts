import { mkdir, open, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { readCatalogItemMysqlStrict } from './catalog-item-store';
import { catalogItemId, variants } from './c2-catalog-fixture.mjs';
import { pilotStore } from './pilot-store';
import { currentKRevision } from './k-quote';
import { getMysqlPool } from './mysql-runtime';
import { readJsonRequest } from './json-request';
import { withP04Session } from './p04-session';
import { idFor, readAcceptance, term } from './p04-terms';
import { freezeSelection, requestHash, uuid, validInput } from './p04-contract';
import { lookup, place, Refusal } from './p04-store';

function fail(status:number,error:string) { return Response.json({error},{status}); }
const cents = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const timestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString() === value;

function receipt(order: Record<string,unknown>, status=200) {
  const { orderId,confirmedAt,version,subtotalCents,shippingCents,totalCents,days } = order;
  const acceptance = order.acceptance as Record<string, unknown> | undefined;
  if (typeof order.cartRevision !== 'string' || !uuid.test(order.cartRevision) ||
      !timestamp(confirmedAt) || typeof version !== 'string' || !version ||
      order.owner !== 'A' || !acceptance || acceptance.acceptanceId !== idFor(order.owner) ||
      !timestamp(acceptance.acceptedAt) || acceptance.type !== term.type ||
      acceptance.version !== term.version || acceptance.contentId !== term.contentId ||
      order.currency !== 'BRL' || !Number.isSafeInteger(days) || Number(days) <= 0 ||
      !cents(subtotalCents) || !cents(shippingCents) || !cents(totalCents) ||
      subtotalCents + shippingCents !== totalCents || !Array.isArray(order.lines) || order.lines.length !== 2) {
    throw Error('invalid_experimental_receipt');
  }
  const lines = (order.lines as Record<string,unknown>[]).map(
    ({sku,variantId,name,color,size,quantity,unitCents,totalCents}) =>
      ({sku,variantId,name,color,size,quantity,unitCents,totalCents}));
  for (const line of lines) {
    const variant = variants.find(v => v.variantId === line.variantId && v.sku === line.sku && v.sizeId === 'M');
    if (!variant || line.size !== variant.sizeId || line.color !== (variant.colorId === 'black' ? 'Preta' : 'Areia') ||
        typeof line.name !== 'string' || !line.name.trim() || line.quantity !== 1 ||
        !cents(line.unitCents) || line.unitCents !== line.totalCents) throw Error('invalid_experimental_line');
  }
  if (lines[0].sku === lines[1].sku || lines.reduce((sum, line) => sum + Number(line.totalCents), 0) !== subtotalCents) {
    throw Error('invalid_experimental_subtotal');
  }
  return Response.json({ orderId,confirmedAt,version,termsVersion:acceptance.version,subtotalCents,shippingCents,totalCents,days,
    lines, currency:'BRL', experimental:true },{status});
}

export function findOwnOrder(request: Request) {
  return findOrder(request);
}

export function findOrder(request: Request, ...filter: [] | ['key'|'id', string]) {
  return withP04Session(request,async (owner, verify) => {
    if (!filter.length && process.env.USERUAH_04B !== '1') return fail(404,'not_found');
    if (filter.length && !uuid.test(filter[1])) return fail(404,'not_found');
    const db = await getMysqlPool();
    if (!db) throw Error('missing_pool');
    const found = await lookup(db,owner,...filter);
    await verify();
    if (!found) return fail(404,'not_found');
    const revision = request.headers.get('x-cart-revision');
    if (filter[0] === 'key' && revision !== null && revision !== found.order.cartRevision) {
      return fail(409,'attempt_conflict');
    }
    return receipt(found.order);
  });
}

// The revision lives outside MySQL. Cooperating CLI writers use the same exclusive file.
// A crashed holder requires inspection, never automatic deletion by a different request.
async function withOffer<T>(run:()=>Promise<T>) {
  const directory = pilotStore();
  await mkdir(directory,{recursive:true,mode:0o700});
  const path = join(directory,'p04-offer.lock');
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
