import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, renderer, nodes, text } from './storefront-renderer.mjs';

const product = compile('components/commerce/DesignCommerce.tsx');
const cart = compile('components/commerce/KCart.tsx');

test('standalone card and controlled variants need no navigation, cart or live clock', () => {
  const card = renderer(product, 'Card');
  const select = renderer(product, 'VariantControls');
  const image = '/shirt.webp';
  const variants = ['Preta', 'Areia'].flatMap(color => ['P', 'M', 'G', 'GG'].map(size => ({
    color, colorId: color, size, sizeId: size, image, sku: color + size, variantId: color + size,
    expiresAtMs: 10, unitPriceCents: 1299, inStock: size !== 'GG',
  })));
  const grid = { catalogItemId: 'sample', nowMs: 9, variants };
  const preview = card({ grid, image, name: 'Camiseta' });
  assert.equal(nodes(preview).some(node => node.type === 'a'), false);
  assert.match(text(preview), /R\$ 12,99/);
  const props = {
    grid, color: 'Preta', sizeId: 'M',
    onColorChange: value => { props.color = value; },
    onSizeChange: value => { props.sizeId = value; },
  };
  const button = label => nodes(select(props)).find(node => node.type === 'button' && text(node) === label);
  button('Areia').props.onClick();
  assert.equal(button('M').props['aria-pressed'], true);
  button('GG').props.onClick();
  const description = button('GG').props['aria-describedby'];
  assert.ok(description && nodes(select(props)).some(node => node.props.id === description));
  assert.match(text(select(props)), /AreiaGGEsgotado/);
  assert.doesNotMatch(text(select(props)), /R\$/);
  grid.nowMs = 10;
  assert.match(text(select(props)), /Oferta expirada/);
  assert.doesNotMatch(text(select(props)), /Sem estoque|R\$/);
  props.color = 'missing';
  assert.match(text(select(props)), /Seleção indisponível/);
});

test('a size missing for the current color is not a purchasable or invented SKU', () => {
  const select = renderer(product, 'VariantControls');
  const variants = ['P', 'M', 'G', 'GG'].map((size, index) => ({
    color: index ? 'Areia' : 'Preta', colorId: index ? 'sand' : 'black',
    size, sizeId: 'size-' + size, sku: 'sku-' + size, variantId: 'id-' + size,
    inStock: size !== 'G', expiresAtMs: size === 'GG' ? 9 : 11, unitPriceCents: 8900,
  }));
  const grid = { catalogItemId: 'sample', nowMs: 10, variants };
  const props = { grid, color: 'Areia', sizeId: 'size-M' };
  const view = select(props);
  const buttons = nodes(view).filter(node => node.props['data-availability']);
  assert.deepEqual(buttons.map(button => button.props['data-availability']),
    ['unavailable', 'available', 'sold_out', 'expired']);
  assert.equal(buttons[0].props.disabled, true);
  assert.equal(buttons[1].props['aria-pressed'], true);
  for (const button of buttons) {
    assert.ok(nodes(view).some(node => node.props.id === button.props['aria-describedby']));
  }
  assert.doesNotMatch(text(view), /sku-P/);
  assert.equal(nodes(view).filter(n => n.props.role === 'status').length, 1);
  const invalid = select({ ...props, id: 'wrong-product' });
  assert.match(text(invalid), /Seleção indisponível/);
  assert.doesNotMatch(text(invalid), /R\$|sku-/);
});

test('quantity honors lower bound, busy and read-only while summary displays supplied cents', () => {
  const controls = renderer(cart, 'QuantityControls');
  const summary = renderer(cart, 'CartSummary');
  const changes = [];
  const buttons = props => nodes(controls({
    sku: 'sample', quantity: 1, onChange: value => changes.push(value), ...props,
  })).filter(node => node.type === 'button');
  assert.equal(buttons()[0].props.disabled, true);
  for (const props of [{}, { quantity: 2, busy: true }, { quantity: 2, readOnly: true }, { quantity: 2 }]) {
    for (const button of buttons(props)) button.props.onClick();
  }
  assert.deepEqual(changes, [2, 1, 3]);
  const totals = summary({ subtotalCents: 2598, shippingCents: 123, totalCents: 2721 });
  assert.match(text(totals), /SubtotalR\$ 25,98Frete únicoR\$ 1,23Total simuladoR\$ 27,21/);
  assert.doesNotMatch(text(totals), /Validade|Capacidade|Prazo/);
});

test('shared product details resolve the exact variant and preserve SKU fallback', () => {
  const details = renderer(cart, 'ProductDetails');
  const line = { sku: 'UR-AR-M', variantId: 'sand-m', quantity: 2 };
  const identity = { sku: line.sku, variantId: line.variantId, name: 'Camiseta', image: '/shirt.webp', color: 'Areia', size: 'M' };
  const other = { ...identity, variantId: 'sand-g', size: 'G' };
  const item = details({ line, identities: [other, identity], unitCents: 1299 });
  assert.match(text(item), /CamisetaAreia · MSKU UR-AR-MR\$ 12,99 por peça/);
  const image = nodes(item).find(node => node.type === 'AppImage');
  assert.equal(image.props.src, identity.image);
  assert.equal(image.props.decorative, true);
  assert.equal(image.props.width, 72);
  assert.equal(image.props.height, 72);
  assert.match(image.props.className, /object-contain/);
  assert.equal(text(details({ line, identities: [other] })), 'SKU UR-AR-M');
});

test('only the total row announces financial updates and retains the supplied cents', () => {
  const summary = renderer(cart, 'CartSummary');
  const expiresAt = '2026-12-30T15:00:00Z';
  for (const [days, totalCents, formatted] of [[1, 1234, '12,34'], [2, 2468, '24,68']]) {
    const view = summary({ subtotalCents: 1299 * days, shippingCents: 0, totalCents, days, capacity: 1, expiresAt });
    const live = nodes(view).filter(node => node.props['aria-live'] || node.props.role === 'status' || node.type === 'output');
    assert.equal(live.length, 1);
    assert.equal(live[0].props['aria-live'], 'polite');
    assert.equal(live[0].props['aria-atomic'], 'true');
    assert.equal(text(live[0]), 'Total simuladoR$ ' + formatted);
    assert.equal(nodes(live[0]).find(node => node.type === 'dd').props['data-cart-total'], totalCents);
    assert.equal(nodes(view).find(node => node.type === 'time').props.dateTime, expiresAt);
    assert.ok(text(view).includes('Frete únicoR$ 0,00Prazo estimado' + (days === 1 ? '1 dia' : '2 dias') + 'Validade'));
  }
});
