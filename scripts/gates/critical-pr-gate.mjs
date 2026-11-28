#!/usr/bin/env node
import { getChangedFiles, parsePrField, readPullRequestBody } from '../lib/pr-gate-context.mjs';

const criticalMatchers = [
  /^app\/api\/payments\//,
  /^app\/api\/orders\//,
  /^app\/api\/production-jobs\//,
  /^app\/api\/shipments\//,
  /^lib\/payment-/,
  /^lib\/order-store\.ts$/,
  /^lib\/production-store\.ts$/,
  /^lib\/shipment-store\.ts$/,
];

const files = getChangedFiles();
const normalizedFiles = files.map((file) => file.replace(/\\/g, '/'));
const criticalTouched = normalizedFiles.some((file) => criticalMatchers.some((matcher) => matcher.test(file)));

if (!criticalTouched) {
  console.log(JSON.stringify({ status: 'PASS', reason: 'no_critical_changes' }, null, 2));
  process.exit(0);
}

const requiredFiles = ['docs/EXECUTION_TRACKING.md', 'docs/CHANGELOG_GOVERNANCE.md'];
const missingFiles = requiredFiles.filter((requiredFile) => !normalizedFiles.includes(requiredFile));

const prMetadata = process.env.GITHUB_EVENT_NAME === 'pull_request' ? readPullRequestBody() : '';
const requiredEnv = [
  ['PR_CHANGE_TYPE', 'Tipo da mudanca'],
  ['PR_RISK_LEVEL', 'Nivel de risco'],
  ['PR_SOURCE_DOC', 'Documento fonte'],
];
const allowedPrValues = {
  PR_CHANGE_TYPE: new Set(['feat', 'fix', 'docs', 'chore']),
  PR_RISK_LEVEL: new Set(['low', 'medium', 'high', 'critical']),
};
const missingEnv = [];
const invalidDerivedEnv = [];

for (const [key, label] of requiredEnv) {
  const configuredValue = process.env[key]?.trim();
  const derivedValue = !configuredValue && prMetadata ? parsePrField(prMetadata, label) : '';
  const value = configuredValue || derivedValue;

  if (!value) {
    missingEnv.push(key);
    continue;
  }

  const allowedValues = allowedPrValues[key];
  if (derivedValue && allowedValues && !allowedValues.has(derivedValue.toLowerCase())) {
    invalidDerivedEnv.push(key);
  }
}

if (missingFiles.length > 0 || missingEnv.length > 0 || invalidDerivedEnv.length > 0) {
  console.error(
    JSON.stringify(
      {
        status: 'FAIL',
        reason: 'critical_change_without_governance',
        criticalTouched,
        missingFiles,
        missingEnv,
        invalidDerivedEnv,
      },
      null,
      2
    )
  );
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: 'PASS',
      reason: 'critical_change_governance_ok',
      filesChecked: files.length,
    },
    null,
    2
  )
);
