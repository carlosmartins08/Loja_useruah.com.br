import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CatalogItemRecord } from './catalog-item-store';
import { matchesC2Draft, type makeC2Draft } from './c2-catalog';
import { quoteKCart, validKRequest, type currentKRevision } from './k-quote';
import { resolveProductVariant } from './product-variant-resolution';
import { Refusal } from './p04-store';
import type { OrderInput } from './p04-attempt';

export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function validInput(value: unknown): value is OrderInput {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 6) return false;
  const data = value as OrderInput;
  return typeof data.revision === 'string' && uuid.test(data.revision) &&
    typeof data.acceptanceId === 'string' && /^[a-f0-9]{64}$/.test(data.acceptanceId) &&
    data.confirmed === true && typeof data.proof === 'string' &&
    validKRequest({intentions:data.intentions,previous:data.proof}) &&
    !!data.conditions && typeof data.conditions === 'object' && !Array.isArray(data.conditions);
}

// Input is bounded JSON. Sort object keys and cart lines, retaining every field.
export function requestHash(owner: string, data: OrderInput) {
  const canonical = JSON.stringify(['04a.v1',owner,data], (key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]));
    }
    if (Array.isArray(v) && (key === 'lines' || key === 'intentions')) {
      return [...v].sort((a,b) => String(a?.sku).localeCompare(String(b?.sku),'en'));
    }
    return v;
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function freezeSelection(item: CatalogItemRecord | null, input: OrderInput,
  revision: ReturnType<typeof currentKRevision>, secret: string, now: number) {
  const invalid = () => new Refusal(422,'invalid_selection');
  if (!item || item.publicationStatus !== 'published') throw new Refusal(409,'unavailable');
  if (!matchesC2Draft(item)) throw invalid();
  const q = quoteKCart(item,{intentions:input.intentions,previous:input.proof},revision,secret,now);
  if (q.status === 'refused') {
    if (q.reason === 'invalid_proof' || q.reason === 'invalid_variant') throw invalid();
    throw new Refusal(409,q.reason === 'aggregate_capacity_exceeded' ? 'capacity_exceeded' : q.reason ?? 'unavailable');
  }
  if (q.status !== 'ready') throw new Refusal(409,'offer_changed');
  // ready on an edit may inherit the old terms. A confirmation cannot inherit the old basket.
  if (q.proof !== input.proof || input.intentions.length !== q.lines.length) throw invalid();
  const {version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines} = q;
  const conditions = {version,expiresAt,subtotalCents,shippingCents,totalCents,days,capacity,lines};
  if (!isDeepStrictEqual(input.conditions,conditions)) throw invalid();
  const variants: ReturnType<typeof makeC2Draft>['variants'] = item.variants;
  const required = variants.filter(v => v.sizeId === 'M' && ['black','sand'].includes(v.colorId));
  if (lines.length !== 2 || required.length !== 2 ||
      !required.every(v => lines.some(l => l.sku === v.sku && l.quantity === 1))) throw invalid();
  const details = lines.map(line => {
    const variant = variants.find(v => v.variantId === line.variantId);
    if (!variant) throw invalid();
    const selected = resolveProductVariant(item, {catalogItemId:item.catalogItemId,
      colorId:variant.colorId,sizeId:variant.sizeId});
    if (selected.status !== 'available' || selected.sku !== line.sku) throw invalid();
    const { offerId, sellerId, manufacturerId, supplierId, configurationId, measurementSizeId,
      measurementCm, capacityId } = variant.d2.offer;
    return { ...line, offerId, sellerId, manufacturerId, supplierId, configurationId,
      measurementSizeId, measurementCm, capacityId };
  });
  if (![subtotalCents,shippingCents,totalCents].every(x=>Number.isSafeInteger(x) && x >= 0) ||
      totalCents !== details.reduce((sum,l)=>sum+l.unitCents*l.quantity,shippingCents)) throw invalid();
  return { ...conditions, lines:details, currency:'BRL', cartRevision:input.revision,
    productId:item.catalogItemId, productBaseId:item.productBaseId, artworkId:item.artworkId,
    offerProofId:createHash('sha256').update(q.proof).digest('hex') };
}
