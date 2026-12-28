import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { catalogItemId, grid, variants } from './fixtures/product-variant-d2.mjs';

function library(name) {
  const source = readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const code = outputText.replace(/from ['"]\.\/product-variant-resolution['"]/g,
    () => "from '" + library('product-variant-resolution') + "'");
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
const { validateProductOfferSelection: validate } = await import(library('product-offer-validation'));

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

// Synthetic conditions, not commercial prices, measures or fulfillment commitments.
function scenario(indices = [0]) {
  const offers = variants.map(({ variantId, sizeId }, i) => ({
    catalogItemId, variantId, offerId: 'offer-' + i, version: 'r1', sellerId: 'seller',
    manufacturerId: 'factory', supplierId: 'supplier', configurationId: 'art1-print1-pack1',
    unitPriceCents: 1000, expiresAtMs: 1001, measurementSizeId: sizeId, measurementCm: 50 + i,
    capacityId: 'shared', minimumPerLine: 1,
  }));
  const current = { grid: structuredClone(grid), offers, freightCents: 100, deliveryDays: 5,
    capacities: [{ capacityId: 'shared', minimumUnits: 1, units: 2 }] };
  const lines = indices.map((i, pos) => {
    const { variantId, colorId, sizeId, sku } = variants[i];
    return { lineId: 'L' + pos, catalogItemId, variantId, colorId, sizeId, sku,
      quantity: 1, measurementCm: 50 + i, offerId: 'offer-' + i, version: 'r1', sellerId: 'seller',
      manufacturerId: 'factory', supplierId: 'supplier', configurationId: 'art1-print1-pack1',
      unitPriceCents: 1000 };
  });
  const presented = { lines, freightCents: 100, deliveryDays: 5, totalCents: 1000 * lines.length + 100 };
  return { current, presented, input: structuredClone(presented), now: 1000 };
}

function run(s) {
  freeze(s);
  return validate(s.input, s.presented, s.current, s.now);
}

function valid(s) {
  const expected = { status: 'valid_selection', lines: structuredClone(s.presented.lines), totalCents: s.presented.totalCents };
  assert.deepEqual(run(s), expected);
  assert.deepEqual(run(s), expected);
}

for (const [i, sku] of ['UR-TEST-PT-M', 'UR-TEST-PT-G', 'UR-TEST-AR-M'].entries()) {
  test('D2 valid at minimum and one ms before expiry: ' + sku, () => {
    const s = scenario([i]);
    valid(s);
    assert.equal(run(s).lines[0].sku, sku);
  });
}
test('D2 retains sold-out identity without substitution', () => {
  assert.deepEqual(run(scenario([3])), {
    status: 'offer_unavailable', reason: 'sold_out', lineId: 'L0', sku: 'UR-TEST-AR-G', variantId: 'v4',
  });
});

const invalid = 'invalid_selection';
const unavailable = 'offer_unavailable';
const missing = 'insufficient_data';
const line = patch => s => Object.assign(s.input.lines[0], patch);
const offer = patch => s => Object.assign(s.current.offers[0], patch);

function refusal(name, mutate, status, reason, lineId = 'L0', indices = [0]) {
  test(name, () => {
    const control = scenario(indices);
    valid(control);
    const changed = structuredClone(control);
    mutate(changed);
    const expected = { status, reason };
    if (lineId) expected.lineId = lineId;
    assert.deepEqual(run(changed), expected);
    valid(control);
  });
}

refusal('incorrect product', line({ catalogItemId: 'other' }), invalid, 'product_mismatch');
refusal('unknown color', line({ colorId: 'other' }), invalid, 'combination_not_found');
refusal('unknown size', line({ sizeId: 'P' }), invalid, 'combination_not_found');
refusal('absent SKU', line({ sku: undefined }), invalid, 'sku_required');
refusal('unknown SKU', line({ sku: 'other' }), invalid, 'sku_mismatch');
refusal('SKU from another row', line({ sku: variants[1].sku }), invalid, 'sku_mismatch');
refusal('wrong variant', line({ variantId: 'v2' }), invalid, 'variant_mismatch');
refusal('matching IDs for wrong selection', line({ variantId: 'v2', sku: variants[1].sku }), invalid, 'variant_mismatch');
refusal('duplicate SKU elsewhere', s => { s.current.grid.variants[2].sku = variants[1].sku; }, missing, 'duplicate_sku');
refusal('duplicate dimensions', s => { s.current.grid.variants[2].sizeId = 'G'; }, missing, 'duplicate_combination');
refusal('legacy row', s => { delete s.current.grid.variants[0].sizeId; }, missing, 'invalid_grid');
refusal('cannot replace a sold-out choice', s => {
  s.current.grid.variants[0].inStock = false;
  Object.assign(s.input.lines[0], { variantId: 'v2', sku: variants[1].sku });
}, invalid, 'variant_mismatch');

refusal('offer index unavailable', s => { delete s.current.offers; }, missing, 'invalid_context', null);
refusal('offer lookup empty', s => { s.current.offers = []; }, unavailable, 'offer_not_found');
refusal('duplicate offer identity', s => { s.current.offers.push({ ...s.current.offers[0] }); }, missing, 'invalid_offer_index', null);
refusal('wrong selected offer', line({ offerId: 'offer-1' }), invalid, 'offer_mismatch');
refusal('offer belongs to another product', offer({ catalogItemId: 'other' }), invalid, 'offer_product_mismatch');
refusal('offer belongs to another variant', offer({ variantId: 'v2' }), invalid, 'offer_variant_mismatch');
refusal('at expiration', s => { s.now = 1001; }, unavailable, 'offer_expired');
refusal('past expiration', s => { s.now = 1002; }, unavailable, 'offer_expired');
refusal('invalid expiry', offer({ expiresAtMs: NaN }), missing, 'invalid_offer_time');
refusal('invalid clock', s => { s.now = Infinity; }, missing, 'invalid_offer_time', null);
refusal('missing original', s => { s.presented = null; }, missing, 'presented_offer_missing', null);
refusal('inconsistent original total', s => { s.presented.totalCents++; }, missing, 'invalid_presented_offer', null);
refusal('missing measure', offer({ measurementCm: undefined }), missing, 'measurement_missing');
refusal('forged measurement', line({ measurementCm: 55 }), invalid, 'measurement_mismatch');
refusal('missing presented measurement', s => { delete s.presented.lines[0].measurementCm; }, missing, 'invalid_presented_offer', null);
refusal('wrong measurement size', offer({ measurementSizeId: 'G' }), missing, 'measurement_mismatch');
refusal('manufacturer distinct from seller', offer({ manufacturerId: 'seller' }), missing, 'invalid_manufacturer');
for (const name of ['seller', 'manufacturer', 'supplier', 'configuration']) {
  const key = name + 'Id';
  refusal('missing ' + name, offer({ [key]: undefined }), missing, name + '_missing');
  refusal('incompatible ' + name, offer({ [key]: 'other' }), invalid, name + '_mismatch');
  refusal('forged ' + name, line({ [key]: 'other' }), invalid, name + '_mismatch');
}

for (const value of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '1', null]) {
  refusal('invalid quantity ' + String(value), line({ quantity: value }), invalid, 'invalid_quantity');
  refusal('invalid unit price ' + String(value), line({ unitPriceCents: value }), invalid, 'invalid_price');
}
refusal('changed quantity', line({ quantity: 2 }), invalid, 'selection_mismatch');
refusal('minimum per line', offer({ minimumPerLine: 2 }), invalid, 'minimum_not_met');
refusal('missing capacity', s => { s.current.capacities = []; }, missing, 'capacity_missing');
refusal('capacity exhausted', s => { s.current.capacities[0].units = 0; }, unavailable, 'capacity_exceeded');
refusal('missing price', offer({ unitPriceCents: undefined }), missing, 'invalid_offer_price');
refusal('unsafe total', offer({ unitPriceCents: Number.MAX_SAFE_INTEGER }), missing, 'total_overflow', null);
refusal('price claim differs from original', line({ unitPriceCents: 900 }), invalid, 'price_mismatch');
refusal('forged claim matches current but not original', s => {
  s.current.offers[0].unitPriceCents = 900;
  s.input.lines[0].unitPriceCents = 900;
}, invalid, 'price_mismatch');
refusal('forged version', line({ version: 'r2' }), invalid, 'version_mismatch');
refusal('forged total', s => { s.input.totalCents++; }, invalid, 'total_mismatch', null);
refusal('forged freight', s => { s.input.freightCents++; }, invalid, 'freight_mismatch', null);
refusal('forged deadline', s => { s.input.deliveryDays++; }, invalid, 'deadline_mismatch', null);

test('two units on one line multiply the price but not the freight, including on reconfirmation', () => {
  const s = scenario();
  for (const snapshot of [s.input, s.presented]) {
    snapshot.lines[0].quantity = 2;
    snapshot.totalCents = 2100;
  }
  s.current.offers[0].minimumPerLine = 2;
  valid(s);
  const changed = structuredClone(s);
  changed.current.offers[0].unitPriceCents = 1200;
  assert.deepEqual(run(changed), {
    status: 'reconfirmation_required',
    lines: [{ ...s.presented.lines[0], unitPriceCents: 1200 }],
    changes: [
      { field: 'unitPriceCents', before: 1000, after: 1200, lineId: 'L0' },
      { field: 'totalCents', before: 2100, after: 2500 },
    ],
  });
  assert.deepEqual(changed.presented, s.presented);
});

test('two lines at exact group minimum and capacity, freight counted once, order independent', () => {
  const s = scenario([0, 2]);
  s.current.capacities[0].minimumUnits = 2;
  valid(s);
  const other = structuredClone(s);
  other.input.lines.reverse();
  other.presented.lines.reverse();
  other.current.grid.variants.reverse();
  other.current.offers.reverse();
  assert.deepEqual(run(other), run(s));
  assert.deepEqual(run(other).lines.map(l => l.sku), ['UR-TEST-PT-M', 'UR-TEST-AR-M']);
});
refusal('duplicate line', s => { s.input.lines[1].lineId = 'L0'; }, invalid, 'duplicate_line', null, [0, 2]);
refusal('aggregate capacity', s => { s.current.capacities[0].units = 1; }, unavailable, 'aggregate_capacity_exceeded', null, [0, 2]);
refusal('aggregate minimum', s => { s.current.capacities[0].minimumUnits = 3; }, invalid, 'group_minimum_not_met', null, [0, 2]);
refusal('mixed sellers', s => {
  s.current.offers[2].sellerId = s.input.lines[1].sellerId = s.presented.lines[1].sellerId = 'another';
}, invalid, 'mixed_sellers', null, [0, 2]);
refusal('line removed', s => { s.input.lines.pop(); }, invalid, 'line_set_mismatch', null, [0, 2]);
refusal('line added', s => { s.input.lines.push(scenario([0, 2]).input.lines[1]); }, invalid, 'line_set_mismatch', null);

function rejectComposition(s, reason) {
  // A mismatch within a line would mask the cross-line rule under test.
  for (const line of s.input.lines) {
    const single = structuredClone(s);
    for (const snapshot of [single.input, single.presented]) {
      snapshot.lines = snapshot.lines.filter(row => row.lineId === line.lineId);
      snapshot.totalCents = 1100;
    }
    valid(single);
  }
  const reversed = structuredClone(s);
  reversed.input.lines.reverse();
  reversed.presented.lines.reverse();
  reversed.current.offers.reverse();
  for (const candidate of [s, reversed]) {
    const original = structuredClone(candidate);
    assert.deepEqual(run(candidate), { status: invalid, reason });
    assert.deepEqual(candidate, original);
  }
}

for (const [field, reason] of [
  ['manufacturerId', 'mixed_manufacturers'],
  ['supplierId', 'mixed_suppliers'],
  ['configurationId', 'mixed_configurations'],
]) {
  test('D2 refuses ' + reason + ' even when each reference agrees', () => {
    const s = scenario([0, 2]);
    s.input.lines[1][field] = s.presented.lines[1][field] = s.current.offers[2][field] = 'other';
    rejectComposition(s, reason);
  });
}

for (const distinctOffers of [false, true]) {
  test('D2 refuses repeated SKU with ' + (distinctOffers ? 'different offers' : 'one offer'), () => {
    const s = scenario([0, 0]);
    if (distinctOffers) {
      s.current.offers.push({ ...s.current.offers[0], offerId: 'alternate' });
      s.input.lines[1].offerId = s.presented.lines[1].offerId = 'alternate';
    }
    rejectComposition(s, 'duplicate_line_sku');
  });
}

test('D2 checks every line with stable precedence across conflicts', () => {
  const s = scenario([0, 1, 2]);
  s.current.capacities[0].units = 3;
  valid(structuredClone(s));
  s.current.offers[1].supplierId = s.input.lines[1].supplierId = s.presented.lines[1].supplierId = 'other-supplier';
  s.current.offers[2].manufacturerId = s.input.lines[2].manufacturerId = s.presented.lines[2].manufacturerId = 'other-factory';
  rejectComposition(s, 'mixed_manufacturers');
});

test('offsetting price changes require both line confirmations even with unchanged total', () => {
  const s = scenario([0, 2]);
  s.current.offers[0].unitPriceCents = 900;
  s.current.offers[2].unitPriceCents = 1100;
  const lines = structuredClone(s.presented.lines);
  lines[0].unitPriceCents = 900;
  lines[1].unitPriceCents = 1100;
  assert.deepEqual(run(s), { status: 'reconfirmation_required', lines, changes: [
    { field: 'unitPriceCents', before: 1000, after: 900, lineId: 'L0' },
    { field: 'unitPriceCents', before: 1000, after: 1100, lineId: 'L1' },
  ] });
});

refusal('submitted measurement matches current but differs from presented', s => {
  s.input.lines[0].measurementCm = s.current.offers[0].measurementCm = 55;
}, invalid, 'measurement_mismatch');

test('sold-out second line prevents acceptance and leaves original intact', () => {
  const s = scenario([0, 3]);
  const before = structuredClone(s);
  assert.deepEqual(run(s), { status: unavailable, reason: 'sold_out', lineId: 'L1', sku: 'UR-TEST-AR-G', variantId: 'v4' });
  assert.deepEqual(s, before);
});
refusal('expiration outranks price change', offer({ unitPriceCents: 1050, expiresAtMs: 1000 }), unavailable, 'offer_expired');
test('failure precedence survives line reversal', () => {
  const s = scenario([0, 2]);
  s.input.lines[0].unitPriceCents++;
  s.input.lines[1].sku = 'unknown';
  const other = structuredClone(s);
  other.input.lines.reverse();
  const expected = { status: invalid, reason: 'sku_mismatch', lineId: 'L1' };
  assert.deepEqual(run(s), expected);
  assert.deepEqual(run(other), expected);
});

for (const [field, before, after, delta] of [
  ['version', 'r1', 'r2', 0], ['unitPriceCents', 1000, 1200, 200], ['measurementCm', 50, 52, 0],
  ['freightCents', 100, 0, -100], ['deliveryDays', 5, 6, 0],
]) {
  test('reconfirm ' + field + ' without overwriting the original', () => {
    const s = scenario([0, 2]);
    const original = structuredClone(s.presented);
    const perLine = field === 'version' || field === 'unitPriceCents' || field === 'measurementCm';
    (perLine ? s.current.offers[0] : s.current)[field] = after;
    const changes = [{ field, before, after, ...(perLine ? { lineId: 'L0' } : {}) }];
    const lines = structuredClone(original.lines);
    if (perLine) lines[0][field] = after;
    if (delta) changes.push({ field: 'totalCents', before: 2100, after: 2100 + delta });
    assert.deepEqual(run(s), { status: 'reconfirmation_required', lines, changes });
    assert.deepEqual(s.presented, original);
    assert.deepEqual(s.input, original);
  });
}
