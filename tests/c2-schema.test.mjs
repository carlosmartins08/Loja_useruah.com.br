import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { verifyC2Fixture } from '../scripts/db/d3-schema.mjs';

function fixture(status = 'draft') {
  const rows = {
    catalog_items: [{ catalog_item_id: 'fixture-shirt', artwork_id: 'art1', publication_status: status,
      published_at: status === 'published' ? new Date() : null, unpublished_at: null }],
    artworks: [{ artwork_id: 'art1', author_id: 'fixture-author', status: 'approved' }],
    impact_reviews: [{ review_id: 'IMPACT-' + randomUUID(), domain: 'supplier_catalog', entity_type: 'CatalogItem',
      entity_id: 'fixture-shirt', requested_by: 'c2-fixture', rejected_by: null,
      status: status === 'draft' ? 'pending_review' : 'approved', approved_by: status === 'draft' ? null : 'c2-platform_admin' }],
  };
  return { rows, verify: () => verifyC2Fixture({ execute(sql) {
    assert.match(sql, /^SELECT .* FROM \w+ LIMIT 2$/);
    return [rows[sql.split(' FROM ')[1].split(' ')[0]]];
  } }) };
}

test('C2 startup accepts only empty or coherent synthetic states, including the interval before ready', async () => {
  const empty = fixture();
  Object.values(empty.rows).forEach(rows => rows.pop());
  assert.deepEqual(await empty.verify(), { catalog_items: 0, artworks: 0, impact_reviews: 0 });
  for (const status of ['draft', 'ready', 'published']) {
    assert.deepEqual(await fixture(status).verify(), { catalog_items: 1, artworks: 1, impact_reviews: 1 });
  }
  const approved = fixture('ready');
  approved.rows.catalog_items[0].publication_status = 'draft';
  await approved.verify();
});

test('C2 startup refuses extra or missing rows and wrong catalog, artwork or review identities', async () => {
  for (const table of Object.keys(fixture().rows)) {
    const { rows, verify } = fixture();
    rows[table].push(rows[table][0]);
    await assert.rejects(verify(), /c2_fixture_cardinality/);
    rows[table] = [];
    await assert.rejects(verify(), /c2_fixture_cardinality/);
    for (const key of Object.keys(fixture().rows[table][0])) {
      const wrong = fixture('published');
      wrong.rows[table][0][key] = key === 'published_at' ? null : 'wrong';
      await assert.rejects(wrong.verify(), /c2_unexpected/);
    }
  }
  const pending = fixture();
  pending.rows.catalog_items[0].publication_status = 'ready';
  await assert.rejects(pending.verify(), /c2_unexpected_review/);
});
