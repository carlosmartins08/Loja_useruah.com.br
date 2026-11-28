#!/usr/bin/env node
// Isolated storefront presentation proof. This is NOT an artwork-approval or purchase test.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';

function requireQaEnvironment() {
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'This check only runs on GitHub Actions');
  assert.equal(process.env.QA_DISPOSABLE_MYSQL, 'true', 'Explicit disposable QA permission is required');
  assert.ok(['pull_request', 'push'].includes(process.env.GITHUB_EVENT_NAME ?? ''), 'Unexpected workflow event');
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, 'DATABASE_URL is required');
  const url = new URL(raw);
  assert.equal(url.protocol, 'mysql:', 'MySQL is required');
  assert.equal(url.hostname, '127.0.0.1', 'Only the local CI database is permitted');
  assert.equal(url.port, '3306', 'Unexpected database port');
  assert.equal(url.pathname, '/useruah_ci', 'Only the disposable useruah_ci database is permitted');
  assert.equal(url.username, 'useruah_ci', 'Unexpected database user');
  assert.match(url.password, /^ci_user_\d+_\d+$/, 'Unexpected database credential');

  const baseUrl = new URL(process.env.QA_BASE_URL ?? 'http://127.0.0.1:3000');
  assert.equal(baseUrl.protocol, 'http:', 'Only local HTTP QA is permitted');
  assert.equal(baseUrl.hostname, '127.0.0.1', 'Only the local app is permitted');
  assert.equal(baseUrl.port, '3000', 'Unexpected app port');
  assert.equal(baseUrl.pathname, '/', 'Unexpected application base path');
  return { databaseUrl: raw, baseUrl };
}

async function readPage(baseUrl, pathname, expectedStatus) {
  const response = await fetch(new URL(pathname, baseUrl), {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' },
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, expectedStatus, pathname + ' unexpected HTTP status');
  return response.text();
}

const { databaseUrl, baseUrl } = requireQaEnvironment();
const suffix = randomUUID();
const id = 'QA-STORE-' + suffix;
const originalName = 'Produto QA original ' + suffix;
const updatedName = 'Produto QA atualizado ' + suffix;
const image = '/assets/editorial/catalog/camiseta-regular/offwhite-oracao/mockup-camiseta-regular-offwhite-oracao-front.svg';
const stamp = new Date().toISOString().slice(0, 23).replace('T', ' ');

const fields = {
  catalog_item_id: id,
  artwork_id: 'QA-ART-' + suffix,
  product_base_id: 'tee-regular-001',
  name: originalName,
  price: 129.9,
  image,
  color_images_json: JSON.stringify({ offwhite: image }),
  fit: 'regular',
  fabric: 'algodao QA',
  print_type_description: 'serigrafia QA',
  wash_guide: 'lavar do avesso',
  installment_count: 4,
  detail_images_json: '[]',
  model_mockups_json: '[]',
  variants_json: JSON.stringify([
    { variantId: 'QA-M', label: 'Off-white / M', price: 129.9, image, inStock: true },
  ]),
  category: 'Autoral',
  segment: 'Customizada',
  tags_json: '["qa","descartavel"]',
  publication_status: 'draft',
  created_at: stamp,
  updated_at: stamp,
};

let connection;
let inserted = false;
try {
  connection = await mysql.createConnection(databaseUrl);
  assert.ok(!(await readPage(baseUrl, '/', 200)).includes(originalName), 'QA product already visible');
  const columns = Object.keys(fields);
  const placeholders = columns.map(() => '?').join(', ');
  await connection.execute(
    'INSERT INTO catalog_items (' + columns.join(', ') + ') VALUES (' + placeholders + ')',
    Object.values(fields)
  );
  inserted = true;

  assert.ok(!(await readPage(baseUrl, '/', 200)).includes(originalName), 'Draft appeared on homepage');
  await readPage(baseUrl, '/product/' + encodeURIComponent(id), 404);

  await connection.execute(
    "UPDATE catalog_items SET publication_status='published', published_at=UTC_TIMESTAMP(3), updated_at=UTC_TIMESTAMP(3) WHERE catalog_item_id = ?",
    [id]
  );
  assert.ok((await readPage(baseUrl, '/', 200)).includes(originalName), 'Published item absent from freshly rendered homepage');
  assert.ok((await readPage(baseUrl, '/shop', 200)).includes(originalName), 'Published item absent from shop');
  assert.ok((await readPage(baseUrl, '/product/' + encodeURIComponent(id), 200)).includes(originalName), 'Published item absent from product page');

  await connection.execute('UPDATE catalog_items SET name=?, updated_at=UTC_TIMESTAMP(3) WHERE catalog_item_id=?', [updatedName, id]);
  const refreshedHome = await readPage(baseUrl, '/', 200);
  assert.ok(refreshedHome.includes(updatedName), 'Homepage did not reflect the latest published item');
  assert.ok(!refreshedHome.includes(originalName), 'Homepage retained the previous item name');

  console.log(JSON.stringify({
    status: 'PASS', scope: 'isolated_storefront_published_item',
    checks: ['draft_hidden', 'draft_product_404', 'published_home', 'published_shop', 'published_product_page', 'home_refresh_after_update'],
  }, null, 2));
} finally {
  if (connection) {
    try {
      if (inserted) await connection.execute('DELETE FROM catalog_items WHERE catalog_item_id=?', [id]);
    } finally {
      await connection.end();
    }
  }
}
