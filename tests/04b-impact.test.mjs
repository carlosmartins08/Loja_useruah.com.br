import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { recoveryDomain } from '../scripts/lib/impact-04b.mjs';

test('04B impact covers recovery contracts and operational boundaries', () => {
  for (const file of [
    'app/api/experimental/session/orders/route.ts', 'lib/p04-store.ts', 'context/KProvider.tsx',
    'scripts/db/p04b.mjs', 'scripts/qa/p04b-egress.cjs', '.github/workflows/quality-and-smoke.yml',
    'tests/04b-cart.test.mjs', 'tests/04b-orders.test.mjs', 'tests/04b-runtime.test.mjs',
  ]) assert.ok(recoveryDomain.patterns.some((pattern) => pattern.test(file)), file);
});

test('04B impact requires the suite without replacing other checks or expanding docs-only PRs', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'impact-04b-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'files');
  function impact(files, checks, status) {
    writeFileSync(path, files.join('\0') + '\0');
    const result = spawnSync(process.execPath, ['scripts/gates/impact-check.mjs'], {
      encoding: 'utf8',
      env: { ...process.env, CHANGED_FILES_FILE: path, EXECUTED_CHECKS: checks },
    });
    assert.equal(result.status, status, result.stderr);
    return JSON.parse(status ? result.stderr : result.stdout);
  }
  const files = ['lib/p04-orders.ts'];
  const baseline = 'check,pr:gate';
  assert.deepEqual(impact(files, baseline, 1).missingChecks, ['test:04b']);
  const complete = baseline + ',test:04b';
  assert.deepEqual(impact(files, complete, 0).impactedDomains, ['experimental_orders_04b']);
  assert.ok(impact([...files, 'app/api/orders/route.ts'], complete, 1).missingChecks.includes('qa:coreops'));
  assert.deepEqual(impact(['docs/DESIGN.md'], baseline, 0).impactedDomains, []);
});
