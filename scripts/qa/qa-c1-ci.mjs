import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { insert, readDraft } from './qa-c1.mjs';

// Only the disposable service created by quality-and-smoke. No committed row.
async function smoke() {
  const { GITHUB_ACTIONS, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, DATABASE_URL } = process.env;
  assert.ok(GITHUB_ACTIONS === 'true' && /^\d+$/.test(GITHUB_RUN_ID) && /^\d+$/.test(GITHUB_RUN_ATTEMPT));
  const password = 'ci_user_' + GITHUB_RUN_ID + '_' + GITHUB_RUN_ATTEMPT;
  assert.ok(DATABASE_URL === 'mysql://useruah_ci:' + password + '@127.0.0.1:3306/useruah_ci');
  const db = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'useruah_ci',
    database: 'useruah_ci', password, timezone: 'Z', dateStrings: true, jsonStrings: true });
  try {
    const [[identity]] = await db.query('SELECT DATABASE() db, CURRENT_USER() usr');
    assert.equal(identity.db, 'useruah_ci');
    assert.equal(identity.usr, 'useruah_ci@%');
    assert.equal(await readDraft(db), null);
    assert.equal(await insert(db, 'rollback'), 'rolled_back');
    assert.equal(await readDraft(db), null);
    console.log('C1: MySQL catalog round trip and rollback passed');
  } finally {
    await db.end();
  }
}

smoke().catch(() => {
  console.error('c1_ci_smoke_failed');
  process.exitCode = 1;
});
