import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pilotStore } from './pilot-store';
import type { CatalogItemRecord } from './catalog-item-store';
import type { ExperimentalGrid } from './storefront-view-models';
import { variants as fixtureVariants } from './c2-catalog-fixture.mjs';
import { matchesC2Draft, type makeC2Draft } from './c2-catalog';
import { validateProductOfferSelection } from './product-offer-validation';

type Intention = { variantId: string; sku: string; quantity: number };
type RequestData = { intentions: Intention[]; previous?: string; accept?: boolean; review?: boolean };
export type KProductIdentity = {
  variantId: string; sku: string; name: string; image: string; color: string; size: string;
};
type QuoteLine = Intention & KProductIdentity & { unitCents: number; totalCents: number };
export type KQuote = {
  serverNowMs: number; identities: KProductIdentity[];
  lines: QuoteLine[]; version: string; proof: string; expiresAt: string; reason?: string;
} & (
  | { status: 'ready' | 'changed'; capacity: number; subtotalCents: number; shippingCents: number; totalCents: number; days: number }
  | { status: 'refused'; capacity: null; subtotalCents: null; shippingCents: null; totalCents: null; days: null }
);

type Revision = { index: number; scenario: string; issuedAtMs: number; expiresAtMs: number };

export function currentKRevision(now = Date.now()): Revision | null {
  const dir = join(pilotStore(), 'k-offers');
  if (!existsSync(dir)) return null;
  const index = readdirSync(dir).length;
  if (!index) return null;
  const r = JSON.parse(readFileSync(join(dir, index + '.json'), 'utf8'));
  if (r.index !== index || !['base', 'price', 'shipping', 'days', 'expired', 'capacity', 'unavailable'].includes(r.scenario) ||
      !Number.isSafeInteger(r.issuedAtMs) || r.issuedAtMs <= 0 || r.issuedAtMs > now ||
      r.expiresAtMs !== r.issuedAtMs + (r.scenario === 'expired' ? 0 : 86_400_000)) {
    throw new Error('invalid_k_revision');
  }
  return r;
}

function stock(variantId: string, scenario?: string) {
  // C2 fixture has a single permanently sold-out SKU. Expiry is evaluated separately.
  return fixtureVariants.some(row => row.variantId === variantId && row.inStock) && !(scenario === 'unavailable' && variantId === 'v3');
}

export function overlayKGrid(grid: ExperimentalGrid): ExperimentalGrid {
  const revision = currentKRevision();
  if (!revision) return grid;
  const { scenario, expiresAtMs } = revision;
  return { ...grid, variants: grid.variants.map(v => ({
    ...v, expiresAtMs, inStock: grid.nowMs < expiresAtMs && stock(v.variantId, scenario),
    unitPriceCents: scenario === 'price' ? 1200 : v.unitPriceCents,
  })) };
}

export function validKRequest(value: unknown): value is RequestData {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['intentions', 'previous', 'accept', 'review'].includes(k))) return false;
  const { intentions, previous, accept, review } = value as RequestData;
  return (review === undefined || typeof review === 'boolean') &&
    (previous === undefined || (typeof previous === 'string' && previous.length > 0 && previous.length <= 256)) &&
    (accept === undefined || typeof accept === 'boolean') && (!accept || !!previous) &&
    Array.isArray(intentions) && intentions.length > 0 && intentions.length <= 16 &&
    intentions.every(row => row && typeof row === 'object' && Object.keys(row).length === 3 &&
      [row.sku, row.variantId].every(id => typeof id === 'string' && id.length > 0 && id.length <= 64) &&
      Number.isSafeInteger(row.quantity) && row.quantity > 0);
}

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('base64url');
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update('useruah:k1:quote:v1:' + payload).digest('base64url');
}

export function quoteKCart(item: CatalogItemRecord | null, input: RequestData, revision: Revision | null,
  secret: string, now = Date.now()): KQuote {
  const identities: KProductIdentity[] = [];
  function refused(reason: string): KQuote {
    return { status: 'refused', reason, serverNowMs: now, identities, capacity: null,
      proof: '', version: '', expiresAt: '', lines: [],
      subtotalCents: null, shippingCents: null, totalCents: null, days: null };
  }
  if (!item || item.publicationStatus !== 'published' || !matchesC2Draft(item) || secret.trim().length < 32) {
    return refused('unavailable');
  }
  const variants: ReturnType<typeof makeC2Draft>['variants'] = item.variants;
  for (const { variantId, sku, colorId, sizeId, image } of variants) {
    identities.push({ variantId, sku, name: item.name, image, color: colorId === 'black' ? 'Preta' : 'Areia', size: sizeId });
  }
  const source = variants[0].d2;
  const scenario = revision?.scenario;
  const version = revision ? 'k' + revision.index : source.offer.version;
  const expiresAtMs = revision?.expiresAtMs ?? source.offer.expiresAtMs;
  const freightCents = scenario === 'shipping' ? 200 : source.freightCents;
  const deliveryDays = scenario === 'days' ? 7 : source.deliveryDays;
  const capacity = { ...source.capacity, units: scenario === 'capacity' ? 1 : source.capacity.units };
  const grid = { catalogItemId: item.catalogItemId, variants: variants.map(v => ({
    ...v, inStock: v.inStock && stock(v.variantId, scenario),
  })) };
  const offers = variants.map(({ d2: { offer } }) => ({
    ...offer, version, expiresAtMs, unitPriceCents: scenario === 'price' ? 1200 : offer.unitPriceCents,
  }));
  const counts = new Map<string, number>();
  for (const { variantId, sku, quantity } of input.intentions) {
    if (!variants.some(v => v.variantId === variantId && v.sku === sku)) return refused('invalid_variant');
    const sum = (counts.get(variantId) ?? 0) + quantity;
    if (!Number.isSafeInteger(sum) || sum > capacity.units) return refused('aggregate_capacity_exceeded');
    counts.set(variantId, sum);
  }
  const lines = variants.flatMap(({ variantId, colorId, sizeId, sku, image }, i) => {
    const quantity = counts.get(variantId);
    if (!quantity) return [];
    const offer = offers[i];
    return [{ ...offer, variantId, colorId, sizeId, sku, image, lineId: variantId, quantity }];
  });
  const subtotalCents = lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
  const selection = { lines, freightCents, deliveryDays, totalCents: subtotalCents + freightCents };
  // Resolve S2 from the trusted catalogue. Prior terms are authenticated independently below.
  const validation = validateProductOfferSelection(selection, selection,
    { grid, offers, capacities: [capacity], freightCents, deliveryDays }, now);
  if (validation.status !== 'valid_selection') {
    if (validation.status === 'reconfirmation_required') return refused('unavailable');
    return refused(validation.reason === 'offer_expired' ? 'expired' : validation.reason);
  }

  const terms = digest([revision, offers, grid, capacity, freightCents, deliveryDays]);
  const composition = digest(selection);
  let changed = !!revision || !!input.review;
  if (input.previous) {
    const [prior, basket, state, mac, extra] = input.previous.split('.');
    const expected = sign([prior, basket, state].join('.'), secret);
    if (extra !== undefined || !mac || Buffer.byteLength(mac) !== expected.length ||
        !timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return refused('invalid_proof');
    // Edits may inherit accepted terms. An explicit acceptance binds the exact pending basket.
    if (input.accept && ((basket !== composition && prior === terms) || state !== 'changed')) return refused('invalid_proof');
    changed = prior !== terms || (state === 'changed' && !input.accept);
  }
  const status = changed ? 'changed' : 'ready';
  const payload = [terms, composition, status].join('.');
  return { status, version, serverNowMs: now, identities, capacity: capacity.units,
    proof: payload + '.' + sign(payload, secret), expiresAt: new Date(expiresAtMs).toISOString(),
    subtotalCents, shippingCents: freightCents, days: deliveryDays, totalCents: selection.totalCents,
    lines: lines.map(({ variantId, quantity, unitPriceCents }) => ({
      ...identities.find(row => row.variantId === variantId)!, quantity,
      unitCents: unitPriceCents, totalCents: unitPriceCents * quantity,
    })) };
}
