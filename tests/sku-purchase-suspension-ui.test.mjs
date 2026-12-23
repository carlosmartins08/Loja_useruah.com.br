import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, renderer, nodes, text } from './storefront-renderer.mjs';

const readiness = {};
new Function('exports', compile('lib/product-purchase-readiness.ts'))(readiness);
const { canPurchase, message } = readiness.PRODUCT_PURCHASE_READINESS;
const product = {
  id: 'p', name: 'Produto', price: 10, basePrice: 10, image: '/p', variantId: 'v',
  variantLabel: 'Azul', purchaseEnabled: canPurchase, category: 'Arte',
};

function render(file, name, props = {}) {
  const unexpected = () => assert.fail('Unexpected navigation or cart mutation');
  const cart = {
    cart: [{ ...product, lineId: 'line', quantity: 1 }], isCartOpen: true, total: 10, subtotal: 10, discount: 0,
    addToCart: unexpected, removeFromCart: unexpected, updateQuantity: unexpected, clearCart: unexpected,
  };
  const tree = renderer(compile(file), name, { cart, router: { push: unexpected, replace: unexpected } })(props);
  assert.equal(nodes(tree).some(({ props }) => props.href?.startsWith('/checkout')), false);
  return tree;
}

test('suspended purchase prevents product, card and mobile checkout actions', async () => {
  assert.equal(canPurchase, false);
  for (const [name, labels] of [
    ['ProductInteractive', ['ADICIONAR AO CARRINHO', 'Comprar Agora', '1 Clique Pix', '1 Clique Carteira']],
    ['ProductCard', ['Compra pausada']],
    ['StickyMobileBar', ['Compra indisponível']],
  ]) {
    const tree = render('components/commerce/' + name + '.tsx', name, product);
    for (const label of labels) {
      const control = nodes(tree).find((node) => node.type === 'button' && text(node).includes(label));
      assert.ok(control, label);
      assert.equal(control.props.disabled, true, label);
      await control.props.onClick?.({ preventDefault() {}, stopPropagation() {} });
    }
  }
});

for (const [file, name, description] of [
  ['components/commerce/CartDrawer.tsx', 'CartDrawer', 'cart-drawer-checkout-unavailable'],
  ['app/cart/page.tsx', 'default', 'cart-checkout-unavailable'],
]) {
  test(file + ' keeps the stored item and explains why checkout is disabled', () => {
    const tree = render(file, name);
    assert.match(text(tree), /Produto/);
    assert.ok(nodes(tree).some((node) => node.type === 'button' && node.props.disabled && node.props['aria-describedby'] === description));
    assert.ok(nodes(tree).some((node) => node.props.id === description && text(node).includes(message)));
  });
}

test('direct checkout with a nonempty cart only permits returning to the cart', () => {
  const tree = render('components/checkout/CheckoutPageView.tsx', 'CheckoutPageView');
  assert.match(text(tree), /Compra indisponível/);
  assert.ok(text(tree).includes(message));
  assert.deepEqual(nodes(tree).filter((node) => node.props.href).map((node) => node.props.href), ['/cart']);
  assert.ok(!nodes(tree).some((node) => ['button', 'form', 'CheckoutStepOneSection', 'CheckoutStepTwoSection'].includes(node.type)));
});
