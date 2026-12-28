import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

function libraryUrl(name) {
  const source = readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const code = outputText.replace(/from ['"]@\/lib\/([\w-]+)['"]/g, (_, dependency) => "from '" + libraryUrl(dependency) + "'");
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}

const { mapCatalogItemToProductPageModel: mapItem, buildProductJsonLd } = await import(libraryUrl('product-page-data'));
const item = {
  catalogItemId: 'unlisted', name: 'Bolsa', price: 79, image: '/bolsa.webp',
  variants: [], colorImages: {}, detailImages: [], modelMockups: [],
};

test('missing merchandising preserves the catalog item without inventing options or an offer', () => {
  const product = mapItem(item);
  assert.deepEqual(product.sizeOptions, []);
  assert.deepEqual(product.printOptions, []);
  assert.deepEqual(product.packagingOptions, []);
  assert.equal(product.productionDays, undefined);
  assert.equal(product.basePrice, item.price);
  assert.equal(product.price, item.price);
  assert.equal(product.purchaseEnabled, false);
  const [schema] = buildProductJsonLd(product);
  assert.equal(schema.image, item.image);
  assert.equal('offers' in schema, false);
});

test('a display variant can change with catalog order without establishing a purchasable selection', () => {
  const variants = [
    { variantId: 'a', label: 'Preta', price: 70, inStock: true },
    { variantId: 'b', label: 'Areia', price: 80, inStock: true },
  ];
  const colorImages = { Preta: '/a.webp', Areia: '/b.webp' };
  const first = mapItem({ ...item, colorImages, variants });
  const second = mapItem({ ...item, colorImages, variants: [...variants].reverse() });
  assert.deepEqual(first.colorImages, second.colorImages);
  assert.deepEqual(first.sizeOptions, second.sizeOptions);
  assert.deepEqual([first.variantId, second.variantId], ['a', 'b']);
  assert.equal(first.purchaseEnabled, false);
  assert.equal(second.purchaseEnabled, false);
});

test('registered merchandising keeps Único, color images and the in-stock display price', () => {
  const colorImages = { Areia: '/areia.webp' };
  const product = mapItem({
    ...item, catalogItemId: '3', colorImages,
    variants: [
      { variantId: 'out', label: 'Outra', price: 69, inStock: false },
      { variantId: 'active', label: 'Areia', price: 89, inStock: true },
    ],
  });
  assert.deepEqual(product.sizeOptions, ['Único']);
  assert.deepEqual(product.printOptions, ['Serigrafia premium', 'Transfer têxtil']);
  assert.equal(product.packagingOptions[0].name, 'Envelope kraft');
  assert.equal(product.productionDays, 5);
  assert.deepEqual(product.colorImages, colorImages);
  assert.equal(product.variantId, 'active');
  assert.equal(product.price, 89);
  assert.equal(product.basePrice, 89);
  assert.equal('offers' in buildProductJsonLd(product)[0], false);
});
