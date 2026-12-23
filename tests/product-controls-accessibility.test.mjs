import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, renderer, nodes, text } from './storefront-renderer.mjs';

const interactive = compile('components/commerce/ProductInteractive.tsx');
const view = compile('components/product/ProductPageView.tsx');

const find = (tree, type) => nodes(tree).find((node) => node.type === type);
const selectors = (tree) => nodes(tree).filter((node) => node.type === 'button' && 'aria-pressed' in node.props);
const selected = (tree) => selectors(tree).filter((node) => node.props['aria-pressed']).map(text);
const product = {
  id: 'p', name: 'Bolsa', basePrice: 89, image: '/bolsa.webp', variantId: 'v', variantLabel: 'Bolsa',
  category: 'Acessórios', segment: 'Base', tags: [], colorImages: {}, detailImages: [], modelMockups: [],
  fabric: '  ', fit: 'regular', printTypeDescription: 'Bordado', washGuide: '', purchaseEnabled: false,
};

for (const [label, options] of Object.entries({
  omitted: {}, empty: { colorOptions: [], sizeOptions: [], printOptions: [], packagingOptions: [] },
})) {
  test(label + ' options show consultation text without selectable defaults', () => {
    const tree = renderer(interactive, 'ProductInteractive')({ ...product, ...options });
    assert.deepEqual(selectors(tree).map(text), []);
    for (const phrase of ['Cores sob consulta', 'Tamanhos sob consulta', 'Técnica de estampa sob consulta', 'Embalagem sob consulta', 'Prazo sob consulta']) {
      assert.ok(text(tree).includes(phrase), phrase);
    }
    assert.doesNotMatch(text(tree), /Dias Úteis/);
    assert.equal(find(tree, 'output').props['aria-label'], 'Quantidade de Bolsa: 1');
    assert.equal(nodes(tree).filter((node) => node.props['aria-describedby'] === 'purchase-unavailable' && node.props.disabled).length, 4);
  });
}

test('pressed states follow real options and recover when the selection disappears', () => {
  const render = renderer(interactive, 'ProductInteractive');
  const props = {
    ...product, colorOptions: ['Areia', 'Preto'], sizeOptions: ['P', 'M'], printOptions: ['Bordado', 'Transfer'],
    packagingOptions: [{ name: 'Estojo' }, { name: 'Envelope' }], productionDays: 5,
    campaignContext: { campaignName: 'Especial', progressivePriceRule: '2+=10%' },
  };
  const tree = render(props);
  assert.deepEqual(selected(tree), ['Areia', 'P', 'Bordado', 'Estojo']);
  assert.match(text(tree), /5 dias úteis/);
  assert.match(text(tree), /R\$ 89,00/);
  for (const button of selectors(tree).filter((node) => !node.props['aria-pressed'])) button.props.onClick();
  nodes(tree).find((node) => node.props['aria-label'] === 'Aumentar quantidade').props.onClick();
  const changed = render(props);
  assert.deepEqual(selected(changed), ['Preto', 'M', 'Transfer', 'Envelope']);
  assert.equal(find(changed, 'output').props['aria-label'], 'Quantidade de Bolsa: 2');
  assert.match(text(changed), /R\$ 80,10/);
  const updated = { ...product, colorOptions: ['Azul'], sizeOptions: ['Único'], printOptions: ['Silk'], packagingOptions: [{ name: 'Caixa' }] };
  assert.deepEqual(selected(render(updated)), ['Azul', 'Único', 'Silk', 'Caixa']);
  assert.deepEqual(selected(render({ ...updated, selectedColor: 'Preto' })), ['Azul', 'Único', 'Silk', 'Caixa']);
  assert.deepEqual(selectors(render(product)), []);
});

test('hero, gallery and selector share the available color and fall back to the original image', () => {
  const render = renderer(view, 'ProductPageView');
  const page = (colorImages) => render({ product: { ...product, colorImages }, jsonLd: [], recommendations: [] });
  const colors = { Areia: '/areia.webp', Preto: '/preto.webp' };
  const first = page(colors);
  assert.equal(find(first, 'AppImage').props.alt, 'Bolsa - Areia');
  find(first, 'ProductInteractive').props.onColorChange('Preto');
  for (const [images, expected, alt] of [[colors, colors.Preto, 'Bolsa - Preto'], [{}, product.image, 'Bolsa']]) {
    const tree = page(images);
    assert.equal(find(tree, 'AppImage').props.src, expected);
    assert.equal(find(tree, 'AppImage').props.alt, alt);
    assert.equal(find(tree, 'ProductMediaGallery').props.heroImage, expected);
    assert.equal(find(tree, 'ProductInteractive').props.image, expected);
    assert.equal(find(tree, 'StickyMobileBar').props.price, 89);
  }
});

test('shipping and missing facts use consultation text while registered facts remain available', () => {
  const tree = renderer(view, 'ProductPageView')({ product, jsonLd: [], recommendations: [] });
  const badges = find(tree, 'TrustBadgeGrid').props.items;
  assert.equal(badges.find((item) => item.label === 'Frete')?.detail, 'Sob consulta');
  assert.equal(badges.find((item) => item.label === 'Prazo de produção')?.detail, 'Sob consulta');
  assert.deepEqual(nodes(tree).filter((node) => node.type === 'li').map(text),
    ['Caimento: regular', 'Tecido: Sob consulta', 'Estampa: Bordado', 'Lavagem: Sob consulta']);
  const faq = find(tree, 'ProductFAQ').props;
  assert.equal(faq.fabric, 'Sob consulta');
  assert.equal(faq.washGuide, 'Sob consulta');
  assert.equal(faq.printTypeDescription, 'Bordado');
});
