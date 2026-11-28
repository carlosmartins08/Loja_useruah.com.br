import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/seo/metadata.ts');
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { createPublicPageMetadata, createNonIndexablePageMetadata, DEFAULT_OPEN_GRAPH_IMAGE } = await import(moduleUrl);

test('public page metadata builds canonical, complete Open Graph and Twitter metadata with a page image', () => {
  const metadata = createPublicPageMetadata({
    title: 'Camiseta Horizonte',
    description: 'Arte autoral da UseRuah.',
    path: '/product/item-42',
    image: '/catalog/item-42.webp',
  });

  assert.deepEqual(metadata.alternates, { canonical: '/product/item-42' });
  assert.deepEqual(metadata.openGraph, {
    type: 'website',
    siteName: 'UseRuah',
    locale: 'pt_BR',
    title: 'Camiseta Horizonte | UseRuah',
    description: 'Arte autoral da UseRuah.',
    url: '/product/item-42',
    images: ['/catalog/item-42.webp'],
  });
  assert.deepEqual(metadata.twitter, {
    card: 'summary_large_image',
    title: 'Camiseta Horizonte | UseRuah',
    description: 'Arte autoral da UseRuah.',
    images: ['/catalog/item-42.webp'],
  });
});

test('public metadata helper uses the shared default social image', () => {
  const metadata = createPublicPageMetadata({ title: 'Loja', description: 'Catálogo público.', path: '/shop' });

  assert.deepEqual(metadata.openGraph.images, [DEFAULT_OPEN_GRAPH_IMAGE]);
  assert.deepEqual(metadata.twitter.images, [DEFAULT_OPEN_GRAPH_IMAGE.url]);
});

test('authentication pages remain excluded from indexing', () => {
  const metadata = createNonIndexablePageMetadata({
    title: 'Entrar',
    description: 'Acesso a conta UseRuah.',
  });

  assert.deepEqual(metadata.robots, { index: false, follow: true });
  assert.equal(metadata.title, 'Entrar');
  assert.equal(metadata.description, 'Acesso a conta UseRuah.');
});
