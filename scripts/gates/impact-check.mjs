#!/usr/bin/env node
import { recoveryDomain } from '../lib/impact-04b.mjs';
import { getChangedFiles } from '../lib/pr-gate-context.mjs';

const domains = [
  recoveryDomain,
  {
    name: 'auth_rbac',
    patterns: [/^app\/api\/auth\//, /^context\/UserContext\.tsx$/, /^lib\/access-control\.ts$/, /^lib\/session-token\.ts$/],
    requiredChecks: ['check', 'pr:gate'],
  },
  {
    name: 'payments',
    patterns: [/^app\/api\/payments\//, /^app\/api\/refunds\//, /^app\/api\/chargebacks\//, /^lib\/payment-/, /^infra\/mysql\/init\/001_payments\.sql$/],
    requiredChecks: ['check', 'qa:payments21', 'qa:exceptions', 'pr:gate'],
  },
  {
    name: 'orders_ops',
    patterns: [/^app\/api\/orders\//, /^app\/api\/production-jobs\//, /^app\/api\/shipments\//, /^lib\/order-store\.ts$/, /^lib\/production-store\.ts$/, /^lib\/shipment-store\.ts$/],
    requiredChecks: ['check', 'qa:coreops', 'pr:gate'],
  },
  {
    name: 'frontend_core',
    patterns: [/^app\/(account|admin|checkout|help-center|policies)\//, /^components\/navigation\//],
    requiredChecks: ['check', 'pr:gate'],
  },
];
const baselineChecks = ['check', 'pr:gate'];

const changedFiles = getChangedFiles();
if (changedFiles.length === 0) {
  console.log(JSON.stringify({ status: 'PASS', reason: 'no_changes_detected' }, null, 2));
  process.exit(0);
}

const impactedDomains = domains
  .filter((domain) => changedFiles.some((file) => domain.patterns.some((pattern) => pattern.test(file))))
  .map((domain) => domain.name);

const mappedFiles = new Set(
  domains
    .flatMap((domain) => changedFiles.filter((file) => domain.patterns.some((pattern) => pattern.test(file))))
);
const unmappedFiles = changedFiles.filter((file) => !mappedFiles.has(file));
const requiredChecks = [...new Set([
  ...baselineChecks,
  ...domains.filter((d) => impactedDomains.includes(d.name)).flatMap((d) => d.requiredChecks),
])];

const executedChecks = (process.env.EXECUTED_CHECKS || '')
  .split(',')
  .map((v) => v.trim())
  .filter(Boolean);
const missingChecks = requiredChecks.filter((check) => !executedChecks.includes(check));

if (missingChecks.length > 0) {
  console.error(
    JSON.stringify(
      {
        status: 'FAIL',
        reason: 'missing_required_checks',
        impactedDomains,
        unmappedFiles,
        requiredChecks,
        executedChecks,
        missingChecks,
        hint: 'Run npm run pr:premerge so completed checks are recorded before impact validation.',
      },
      null,
      2
    )
  );
  process.exit(1);
}

console.log(JSON.stringify({
  status: 'PASS',
  reason: impactedDomains.length > 0 ? 'impact_checks_satisfied' : 'baseline_checks_satisfied_only',
  coverage: impactedDomains.length > 0 ? 'mapped_domains_plus_baseline' : 'static_baseline_only',
  impactedDomains,
  unmappedFiles,
  requiredChecks,
  executedChecks,
}, null, 2));
