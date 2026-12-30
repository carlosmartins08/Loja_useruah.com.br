import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, renderer, nodes, text } from './storefront-renderer.mjs';
import { makeDraft, controlledNow } from './fixtures/catalog-c1.mjs';

const item = makeDraft();
const grid = {
  catalogItemId: item.catalogItemId, nowMs: controlledNow,
  variants: item.variants.map(row => ({
    ...row, color: row.colorId === 'black' ? 'Preta' : 'Areia', size: row.sizeId,
    expiresAtMs: row.d2.offer.expiresAtMs, unitPriceCents: row.d2.offer.unitPriceCents,
  })),
};
const expired = { ...grid, nowMs: grid.variants[0].expiresAtMs };
const product = { ...item, id: item.catalogItemId, basePrice: item.price, purchaseEnabled: false };
const selector = compile('components/commerce/ProductInteractive.tsx');
const commerce = compile('components/commerce/DesignCommerce.tsx');
function withCommerceChild(render, child) {
  const present = renderer(commerce, child);
  return props => {
    const component = find(render(props), child);
    assert.ok(component, child);
    return present(component.props);
  };
}
const find = (tree, type) => nodes(tree).find(node => node.type === type);
const button = (tree, label) => nodes(tree).find(node => node.type === 'button' && text(node) === label);

test('C2 preserves all four SKU identities, selected size and matching artwork without checkout', () => {
  const page = renderer(compile('components/product/ProductPageView.tsx'), 'ProductPageView');
  const select = withCommerceChild(renderer(selector, 'ExperimentalSelector'), 'VariantControls');
  const render = () => {
    const tree = page({ product: { ...product, experimentalGrid: grid }, jsonLd: [], recommendations: [] });
    for (const component of ['StickyMobileBar', 'ProductInteractive', 'ProductSizeAdvisor', 'TrustBadgeGrid']) {
      assert.equal(find(tree, component), undefined);
    }
    return { image: find(tree, 'AppImage').props.src, controls: select(find(tree, 'ExperimentalSelector').props) };
  };
  let previousSize = 'M';
  for (const i of [0, 1, 3, 2]) {
    const row = grid.variants[i];
    button(render().controls, row.color).props.onClick();
    assert.equal(button(render().controls, previousSize).props['aria-pressed'], true);
    button(render().controls, row.size).props.onClick();
    previousSize = row.size;
    const { controls, image } = render();
    assert.equal(image, row.image);
    assert.deepEqual(nodes(controls).filter(node => node.props['aria-pressed']).map(text), [row.color, row.size]);
    const status = nodes(controls).find(node => node.props.role === 'status');
    assert.equal(status.props['data-variant-id'], row.variantId);
    assert.equal(status.props['data-sku'], row.sku);
    assert.match(text(status), row.inStock ? /DisponívelR\$ 10,00/ : /Esgotado$/);
    assert.equal(button(controls, 'Compra pausada').props.disabled, true);
  }
});

test('C2 hides expired prices on the card and selector at the deadline', () => {
  const card = withCommerceChild(renderer(compile('components/commerce/ProductCard.tsx'), 'ProductCard'), 'Card');
  const select = withCommerceChild(renderer(selector, 'ExperimentalSelector'), 'VariantControls');
  for (const snapshot of [grid, expired]) {
    const props = { grid: snapshot, id: product.id, colors: ['Preta', 'Areia'], color: 'Preta' };
    for (const tree of [card({ ...product, experimentalGrid: snapshot }), select(props)]) {
      assert.match(text(tree), snapshot === grid ? /R\$ 10,00/ : /Oferta expirada/);
      if (snapshot === expired) assert.doesNotMatch(text(tree), /R\$|Disponível|Sem estoque/);
    }
  }
});

test('C2 add dispatches only the selected available SKU while the offer is active', () => {
  const added = [];
  const experimental = { add: (...args) => added.push(args) };
  const select = withCommerceChild(renderer(selector, 'ExperimentalSelector', { cart: { experimental } }), 'VariantControls');
  const action = (snapshot, row) => {
    const props = { grid: snapshot, id: product.id, colors: ['Preta', 'Areia'], color: row.color };
    button(select(props), row.size).props.onClick();
    return button(select(props), 'Adicionar ao carrinho').props;
  };
  const first = grid.variants[0];
  action(grid, first).onClick();
  for (const disabled of [action(expired, first), action(grid, grid.variants.find(row => !row.inStock))]) {
    assert.equal(disabled.disabled, true);
    disabled.onClick();
  }
  experimental.busy = true;
  const busy = action(grid, first);
  assert.equal(busy['aria-disabled'], true);
  busy.onClick();
  assert.deepEqual(added, [[first.variantId, first.sku]]);
});
