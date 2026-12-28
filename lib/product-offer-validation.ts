import { resolveProductVariant, type ProductVariantGrid, type VariantSelection } from './product-variant-resolution';

interface Terms {
  readonly offerId: string;
  readonly version: string;
  readonly sellerId: string;
  readonly manufacturerId: string;
  readonly supplierId: string;
  /** Fixed artwork, printing and packaging specification for this exercise. */
  readonly configurationId: string;
  readonly unitPriceCents: number;
  readonly measurementCm: number;
}

interface Line extends VariantSelection, Terms {
  readonly lineId: string;
  readonly variantId: string;
  readonly sku: string;
  readonly quantity: number;
}

interface Delivery {
  readonly freightCents: number;
  readonly deliveryDays: number;
}

export interface OfferSelection extends Delivery {
  readonly lines: readonly Line[];
  readonly totalCents: number;
}

// Same shape, different authority. Never construct this from the submitted selection.
export type PresentedOfferSnapshot = OfferSelection;

interface Offer extends Terms {
  readonly catalogItemId: string;
  readonly variantId: string;
  readonly measurementSizeId: string;
  readonly expiresAtMs: number;
  readonly capacityId: string;
  readonly minimumPerLine: number;
}

interface Capacity {
  readonly capacityId: string;
  readonly units: number;
  readonly minimumUnits: number;
}

export interface CurrentOfferContext extends Delivery {
  readonly grid: ProductVariantGrid;
  readonly offers: readonly Offer[];
  readonly capacities: readonly Capacity[];
}

type FailureStatus = 'invalid_selection' | 'offer_unavailable' | 'insufficient_data';
interface Failure {
  readonly status: FailureStatus;
  readonly reason: string;
  readonly lineId?: string;
  readonly sku?: string;
  readonly variantId?: string;
}
interface Change {
  readonly field: 'version' | 'unitPriceCents' | 'measurementCm' | 'freightCents' | 'deliveryDays' | 'totalCents';
  readonly before: number | string;
  readonly after: number | string;
  readonly lineId?: string;
}

export type OfferValidation =
  | Failure
  | { readonly status: 'valid_selection'; readonly totalCents: number; readonly lines: readonly Line[] }
  | { readonly status: 'reconfirmation_required'; readonly changes: readonly Change[]; readonly lines: readonly Line[] };

function failure(status: FailureStatus, reason: string, lineId?: string): Failure {
  return lineId === undefined ? { status, reason } : { status, reason, lineId };
}

function id(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function natural(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function positive(value: number) {
  return natural(value) && value > 0;
}

function deliveryValid(value: Delivery) {
  return natural(value?.freightCents) && natural(value.deliveryDays);
}

const identityFields = [
  ['sellerId', 'seller'], ['manufacturerId', 'manufacturer'],
  ['supplierId', 'supplier'], ['configurationId', 'configuration'],
] as const;

function byLine(a: Line, b: Line) {
  return a.lineId < b.lineId ? -1 : a.lineId > b.lineId ? 1 : 0;
}

function checkInput(input: OfferSelection): Failure | undefined {
  if (!Array.isArray(input?.lines) || !input.lines.length || !deliveryValid(input) || !positive(input.totalCents)) {
    return failure('invalid_selection', 'invalid_composition');
  }
  const lines = [...input.lines];
  if (lines.some(row => !id(row?.lineId))) return failure('invalid_selection', 'invalid_line_id');
  if (new Set(lines.map(row => row.lineId)).size !== lines.length) return failure('invalid_selection', 'duplicate_line');
  for (const row of lines.sort(byLine)) {
    const invalid = (reason: string) => failure('invalid_selection', reason, row.lineId);
    if (!positive(row.quantity)) return invalid('invalid_quantity');
    if (!positive(row.unitPriceCents)) return invalid('invalid_price');
    if (!Number.isFinite(row.measurementCm) || row.measurementCm <= 0) return invalid('invalid_measurement');
    if (!id(row.sku)) return invalid('sku_required');
    if (!id(row.variantId)) return invalid('variant_required');
    if (![row.catalogItemId, row.colorId, row.sizeId, row.offerId, row.version].every(id)) return invalid('invalid_selection');
    for (const [field, name] of identityFields) {
      if (!id(row[field])) return invalid(name + '_missing');
    }
  }
}

function total(lines: readonly Line[], freight: number) {
  return lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, freight);
}

function checkOffer(offer: Offer, lineId: string): Failure | undefined {
  const missing = (reason: string) => failure('insufficient_data', reason, lineId);
  if (![offer.version, offer.catalogItemId, offer.variantId].every(id)) return missing('invalid_offer');
  for (const [field, name] of identityFields) {
    if (!id(offer[field])) return missing(name + '_missing');
  }
  if (offer.sellerId === offer.manufacturerId) return missing('invalid_manufacturer');
  if (!positive(offer.unitPriceCents)) return missing('invalid_offer_price');
  if (!natural(offer.expiresAtMs)) return missing('invalid_offer_time');
  if (!id(offer.measurementSizeId) || !Number.isFinite(offer.measurementCm) || offer.measurementCm <= 0) {
    return missing('measurement_missing');
  }
  if (!id(offer.capacityId) || !positive(offer.minimumPerLine)) return missing('invalid_capacity');
}

/** In-memory D2 simulation. A positive result only describes the supplied instant. */
export function validateProductOfferSelection(
  input: OfferSelection,
  presented: PresentedOfferSnapshot | null,
  current: CurrentOfferContext,
  nowMs: number,
): OfferValidation {
  const invalid = checkInput(input);
  if (invalid) return invalid;
  const missing = (reason: string, key?: string) => failure('insufficient_data', reason, key);
  const reject = (reason: string, key?: string) => failure('invalid_selection', reason, key);
  const unavailable = (reason: string, key?: string) => failure('offer_unavailable', reason, key);
  if (!presented) return missing('presented_offer_missing');
  if (checkInput(presented) || total(presented.lines, presented.freightCents) !== presented.totalCents) {
    return missing('invalid_presented_offer');
  }
  if (!natural(nowMs)) return missing('invalid_offer_time');
  if (!deliveryValid(current) || !Array.isArray(current.offers) || !Array.isArray(current.capacities)) {
    return missing('invalid_context');
  }

  const offers = new Map<string, Offer>();
  for (const offer of current.offers) {
    if (!id(offer?.offerId) || offers.has(offer.offerId)) return missing('invalid_offer_index');
    offers.set(offer.offerId, offer);
  }
  const capacities = new Map<string, Capacity>();
  for (const pool of current.capacities) {
    if (!id(pool?.capacityId) || capacities.has(pool.capacityId) || !natural(pool.units) || !positive(pool.minimumUnits)) {
      return missing('invalid_capacity');
    }
    capacities.set(pool.capacityId, pool);
  }

  const original = new Map(presented.lines.map(line => [line.lineId, line]));
  const lines = [...input.lines].sort(byLine);
  if (lines.length !== original.size || lines.some(line => !original.has(line.lineId))) {
    return reject('line_set_mismatch');
  }

  // Complete each phase for every line before considering lower-priority failures.
  const bound = [];
  for (const line of lines) {
    const key = line.lineId;
    const before = original.get(key)!;
    if (line.offerId !== before.offerId) return reject('offer_mismatch', key);
    const offer = offers.get(line.offerId);
    if (!offer) return unavailable('offer_not_found', key);
    const problem = checkOffer(offer, key);
    if (problem) return problem;
    if (line.catalogItemId !== before.catalogItemId) return reject('product_mismatch', key);
    if (offer.catalogItemId !== line.catalogItemId) return reject('offer_product_mismatch', key);
    const pool = capacities.get(offer.capacityId);
    if (!pool) return missing('capacity_missing', key);
    bound.push({ line, before, offer, pool });
  }

  const resolved = [];
  for (const entry of bound) {
    const { line, before, offer } = entry;
    const key = line.lineId;
    const result = resolveProductVariant(current.grid, line);
    if (result.status === 'rejected') {
      return result.reason === 'combination_not_found' || result.reason === 'invalid_selection'
        ? reject(result.reason, key) : missing(result.reason, key);
    }
    if (line.variantId !== result.variantId) return reject('variant_mismatch', key);
    if (line.sku !== result.sku) return reject('sku_mismatch', key);
    if (offer.variantId !== result.variantId) return reject('offer_variant_mismatch', key);
    if (before.colorId !== line.colorId || before.sizeId !== line.sizeId ||
        before.sku !== line.sku || before.variantId !== line.variantId || before.quantity !== line.quantity) {
      return reject('selection_mismatch', key);
    }
    resolved.push({ ...entry, result });
  }

  for (const { line, before } of resolved) {
    if (line.version !== before.version) return reject('version_mismatch', line.lineId);
    if (line.unitPriceCents !== before.unitPriceCents) return reject('price_mismatch', line.lineId);
    if (line.measurementCm !== before.measurementCm) return reject('measurement_mismatch', line.lineId);
  }
  if (input.freightCents !== presented.freightCents) return reject('freight_mismatch');
  if (input.deliveryDays !== presented.deliveryDays) return reject('deadline_mismatch');
  if (input.totalCents !== presented.totalCents) return reject('total_mismatch');

  for (const { line, before, offer } of resolved) {
    for (const [field, name] of identityFields) {
      if (line[field] !== before[field] || offer[field] !== before[field]) return reject(name + '_mismatch', line.lineId);
    }
    if (offer.measurementSizeId !== line.sizeId) return missing('measurement_mismatch', line.lineId);
  }

  const quantities = new Map<Capacity, number>();
  for (const { line, offer, pool, result } of resolved) {
    if (nowMs >= offer.expiresAtMs) return unavailable('offer_expired', line.lineId);
    if (result.status === 'sold_out') {
      return { ...unavailable('sold_out', line.lineId), sku: result.sku, variantId: result.variantId };
    }
    if (line.quantity < offer.minimumPerLine) return reject('minimum_not_met', line.lineId);
    if (line.quantity > pool.units) return unavailable('capacity_exceeded', line.lineId);
    const units = (quantities.get(pool) ?? 0) + line.quantity;
    if (!natural(units)) return reject('quantity_overflow');
    quantities.set(pool, units);
  }
  // D2 pilot only. All lines already match their snapshots and resolved offers.
  if (new Set(lines.map(line => line.sellerId)).size !== 1) return reject('mixed_sellers');
  if (new Set(lines.map(line => line.sku)).size !== lines.length) return reject('duplicate_line_sku');
  if (new Set(lines.map(line => line.manufacturerId)).size !== 1) return reject('mixed_manufacturers');
  if (new Set(lines.map(line => line.supplierId)).size !== 1) return reject('mixed_suppliers');
  if (new Set(lines.map(line => line.configurationId)).size !== 1) return reject('mixed_configurations');
  for (const [pool, units] of quantities) {
    if (units < pool.minimumUnits) return reject('group_minimum_not_met');
    if (units > pool.units) return unavailable('aggregate_capacity_exceeded');
  }

  const changes: Change[] = [];
  const updated = resolved.map(({ before, offer }) => {
    for (const field of ['version', 'unitPriceCents', 'measurementCm'] as const) {
      if (before[field] !== offer[field]) {
        changes.push({ field, before: before[field], after: offer[field], lineId: before.lineId });
      }
    }
    return { ...before, version: offer.version, unitPriceCents: offer.unitPriceCents, measurementCm: offer.measurementCm };
  });
  const totalCents = total(updated, current.freightCents);
  if (!positive(totalCents)) return missing('total_overflow');
  for (const field of ['freightCents', 'deliveryDays', 'totalCents'] as const) {
    const after = field === 'totalCents' ? totalCents : current[field];
    if (after !== presented[field]) changes.push({ field, before: presented[field], after });
  }
  if (changes.length) return { status: 'reconfirmation_required', lines: updated, changes };
  return { status: 'valid_selection', lines: updated, totalCents };
}
