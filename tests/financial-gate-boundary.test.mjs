import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('new PR commits cancel previous quality runs on the same change', () => {
  const workflow = read('.github/workflows/quality-and-smoke.yml');
  assert.ok(workflow.includes('concurrency:'));
  assert.ok(workflow.includes('github.event.pull_request.number || github.ref'));
  assert.ok(workflow.includes('cancel-in-progress: true'));
});

test('code CI checks the boundary but does not require real payment credentials', () => {
  const workflow = read('.github/workflows/quality-and-smoke.yml');
  assert.match(workflow, /Financial Gate Boundary Tests/);
  assert.doesNotMatch(workflow, /^\s+- name: Critical Alerts\s*$/m);
  assert.doesNotMatch(workflow, /^\s+run: npm run alert:critical\s*$/m);
});

test('financial configuration check remains manual, protected and fail-closed', () => {
  const workflow = read('.github/workflows/financial-configuration-readiness.yml');
  assert.match(workflow, /^\s+workflow_dispatch:\s*$/m);
  assert.doesNotMatch(workflow, /^\s+(pull_request|push):\s*$/m);
  assert.match(workflow, /name: financial-readiness/);
  assert.ok(workflow.includes("if: github.ref == 'refs/heads/main'"));
  assert.match(workflow, /GITHUB_REF.*refs\/heads\/main/);
  assert.match(workflow, /run: npm run alert:critical/);
  assert.match(workflow, /secrets\.DATABASE_URL/);
  assert.match(workflow, /secrets\.PAYMENT_STRIPE_API_KEY/);
});

test('code CI uses disposable MySQL without real payment credentials', () => {
  const workflow = read('.github/workflows/quality-and-smoke.yml');
  assert.ok(workflow.includes('image: mysql:8.4'));
  assert.ok(workflow.includes('MYSQL_DATABASE: useruah_ci'));
  assert.ok(workflow.includes('MYSQL_PASSWORD: ci_user_'));
  assert.ok(workflow.includes('DATABASE_URL: mysql://useruah_ci:ci_user_'));
  assert.ok(workflow.includes('npm run db:migrate:mysql'));
  assert.ok(workflow.includes('PAYMENT_PERSISTENCE: mysql'));
  assert.ok(workflow.includes('Expected 404 for unpublished fixture'));
  assert.ok(!workflow.includes('secrets.DATABASE_URL'));
  assert.ok(!workflow.includes('npm run alert:critical'));
});

test('homepage uses live catalog instead of static QA build snapshot', () => {
  const source = read('app/page.tsx');
  assert.ok(source.includes("export const dynamic = 'force-dynamic'"));
  assert.ok(source.includes('await getPublishedShopProducts()'));
});

test('financial alert script still rejects a checkout with no payment configuration', (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'useruah-financial-gate-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  // No .env, connector cache, or inherited payment credentials in this test.
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/ops/critical-alerts.mjs')], {
    cwd,
    encoding: 'utf8',
    env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '' },
  });
  assert.equal(result.status, 1, result.stderr);
  const body = JSON.parse(result.stderr);
  assert.equal(body.status, 'FAIL');
  assert.deepEqual(body.alerts.map((alert) => alert.id), ['CRIT-PAY-REAL-001', 'CRIT-PAY-REAL-002']);
});
