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
