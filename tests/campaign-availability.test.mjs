import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../lib/campaign-availability.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const {
  CAMPAIGN_OPERATIONAL_TIME_ZONE,
  formatCampaignDateForDisplay,
  getCampaignDateWindowState,
  isCampaignDateOnly,
  isCampaignPubliclyAvailable,
} = await import(moduleUrl);

test('uses the configured Brazil business timezone for inclusive date boundaries', () => {
  assert.equal(CAMPAIGN_OPERATIONAL_TIME_ZONE, 'America/Fortaleza');

  const campaign = { status: 'active', startsAt: '2026-10-30', endsAt: '2026-10-30' };
  assert.equal(isCampaignPubliclyAvailable(campaign, new Date('2026-10-30T02:59:59.999Z')), false);
  assert.equal(isCampaignPubliclyAvailable(campaign, new Date('2026-10-30T03:00:00.000Z')), true);
  assert.equal(isCampaignPubliclyAvailable(campaign, new Date('2026-10-31T02:59:59.999Z')), true);
  assert.equal(isCampaignPubliclyAvailable(campaign, new Date('2026-10-31T03:00:00.000Z')), false);
});

test('treats missing date bounds as open-ended', () => {
  assert.equal(isCampaignPubliclyAvailable({ status: 'active' }, new Date('2026-10-30T15:00:00.000Z')), true);
  assert.equal(isCampaignPubliclyAvailable({ status: 'active', endsAt: '2026-10-30' }, new Date('2026-10-30T15:00:00.000Z')), true);
  assert.equal(isCampaignPubliclyAvailable({ status: 'active', startsAt: '2026-10-30' }, new Date('2026-10-30T15:00:00.000Z')), true);
});

test('accepts date-only and serialized ISO calendar dates without local date shifting', () => {
  const mysqlCampaign = {
    status: 'active',
    startsAt: '2026-10-30T00:00:00.000Z',
    endsAt: '2026-10-30T00:00:00.000Z',
  };
  assert.equal(isCampaignPubliclyAvailable(mysqlCampaign, new Date('2026-10-30T03:00:00.000Z')), true);
  assert.equal(formatCampaignDateForDisplay('2026-10-30'), '30/10/2026');
  assert.equal(formatCampaignDateForDisplay('2026-10-30T00:00:00.000Z'), '30/10/2026');
});

test('fails closed for malformed date values and non-active campaigns', () => {
  assert.equal(isCampaignDateOnly('2024-02-29'), true);
  assert.equal(isCampaignDateOnly('2026-02-30'), false);
  assert.equal(getCampaignDateWindowState({ startsAt: '2026-02-30' }, new Date('2026-10-30T15:00:00.000Z')), 'invalid');
  assert.equal(isCampaignPubliclyAvailable({ status: 'active', endsAt: 'not-a-date' }, new Date('2026-10-30T15:00:00.000Z')), false);
  assert.equal(isCampaignPubliclyAvailable({ status: 'paused' }, new Date('2026-10-30T15:00:00.000Z')), false);
});
