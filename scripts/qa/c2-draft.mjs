import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as fixture from '../../lib/c2-catalog-fixture.mjs';

const require = createRequire(import.meta.url);

// Same in-memory transpilation as C1. Use the real runtime guards and stores,
// with one transaction for all three inserts and no file-store fallback.
function load(name, modules = {}) {
  const source = readFileSync(new URL('../../lib/' + name + '.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  compileFunction(code, ['exports', 'require'])(exports, key => {
    if (Object.hasOwn(modules, key)) return modules[key];
    if (['fs', 'path', 'crypto', 'node:util', 'mysql2/promise'].includes(key)) return require(key);
    throw Error('c2_unexpected_module');
  });
  return exports;
}

export async function prepareDraft() {
  const runtime = load('mysql-runtime', { '@/lib/runtime-environment': load('runtime-environment') });
  const { isC2Runtime } = load('c2-runtime', { './mysql-runtime': runtime });
  if (!isC2Runtime() || readFileSync('.c1/uuid', 'utf8') !== process.env.USERUAH_C2_UUID) {
    throw Error('c2_wrong_target');
  }
  const pool = await runtime.getMysqlPool();
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const modules = {
      '@/lib/mysql-runtime': { shouldUseMysql: runtime.shouldUseMysql, getMysqlPool: async () => db },
      '@/lib/dev-store': {},
      '@/lib/product-artwork': load('product-artwork'),
    };
    const store = load('catalog-item-store', modules);
    const art = load('artwork-store', modules);
    const reviews = load('impact-review-store', modules);
    const { detectImpactSensitiveFields } = load('role-matrix/registration-matrix');
    const { makeC2Draft, matchesC2Draft } = load('c2-catalog', {
      '@/lib/c2-catalog-fixture.mjs': fixture,
      '@/lib/product-variant-resolution': load('product-variant-resolution'),
    });
    const draft = makeC2Draft(Date.now() + 24 * 60 * 60 * 1000);
    assert.deepEqual(store.validateCatalogItemBusinessRules(draft), []);
    const id = draft.catalogItemId;
    const existing = await store.readCatalogItemMysqlStrict(db, id);
    const asset = {
      artworkId: draft.artworkId, authorId: draft.variants[0].d2.rights.authorId, sourceAsset: draft.image,
      metadata: { theme: 'c2-display-only', category: draft.category, tags: ['synthetic', 'display-only', 'no-print'],
        applicability: { allowedProductBaseIds: [draft.productBaseId] } },
    };
    if (!existing) {
      assert.equal(await art.getArtwork(asset.artworkId), null);
      assert.equal(await reviews.getLatestImpactReviewByEntity('CatalogItem', id), null);
      await art.upsertApprovedArtwork(asset);
      const now = new Date().toISOString();
      await store.insertCatalogItemMysql(db, { ...draft, createdAt: now, updatedAt: now });
      await reviews.createImpactReview({
        domain: 'supplier_catalog', entityType: 'CatalogItem', entityId: id,
        sensitiveFields: detectImpactSensitiveFields('supplier', ['priceTable', 'materialSpec', 'productionLeadTime']),
        priority: 'high', requestedBy: 'c2-fixture', slaHours: 2,
      });
    }
    const { raw, item } = await store.readCatalogItemMysqlStrict(db, id);
    assert.ok(matchesC2Draft(raw) && matchesC2Draft(item));
    const artwork = await art.getArtwork(asset.artworkId);
    assert.equal(artwork.status, 'approved');
    for (const [key, value] of Object.entries(asset)) assert.deepEqual(artwork[key], value);
    const review = await reviews.getLatestImpactReviewByEntity('CatalogItem', id);
    assert.equal(review.domain, 'supplier_catalog');
    assert.equal(review.requestedBy, 'c2-fixture');
    assert.ok(['draft', 'ready', 'published'].includes(item.publicationStatus));
    assert.ok(review.status === 'pending_review' && item.publicationStatus === 'draft' ||
      review.status === 'approved' && review.approvedBy === 'c2-platform_admin');
    await db.commit();
    return { item, reviewId: review.reviewId, reviewStatus: review.status };
  } finally {
    // Discard even on failure so an uncommitted transaction cannot be reused.
    db.destroy();
  }
}
