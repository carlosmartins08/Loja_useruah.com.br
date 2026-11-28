import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const modulePath = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/campaign-list-loader.ts');
const source = await readFile(modulePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { createLatestCampaignListLoader } = await import(moduleUrl);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test('older campaign list response cannot replace a newer list after creation', async () => {
  const initialRequest = deferred();
  const reconciliationRequest = deferred();
  const requests = [initialRequest, reconciliationRequest];
  let currentCampaigns = [];
  let loadError = false;
  let loading = true;
  const loadCampaigns = createLatestCampaignListLoader({
    getCampaigns: () => requests.shift().promise,
    onCampaigns: (campaigns) => {
      currentCampaigns = campaigns;
      loadError = false;
      loading = false;
    },
    onCurrentRequestError: () => {
      loadError = true;
      loading = false;
    },
  });

  const initialLoad = loadCampaigns();
  const reconciliationLoad = loadCampaigns();
  reconciliationRequest.resolve([{ campaignId: 'new-campaign' }]);
  assert.equal(await reconciliationLoad, true);
  initialRequest.resolve([{ campaignId: 'old-snapshot' }]);

  assert.equal(await initialLoad, false);
  assert.deepEqual(currentCampaigns, [{ campaignId: 'new-campaign' }]);
});

test('current reconciliation failure clears loading and stale success cannot replace the error state', async () => {
  const initialRequest = deferred();
  const reconciliationRequest = deferred();
  const requests = [initialRequest, reconciliationRequest];
  let currentCampaigns = [];
  let loading = true;
  let loadError = false;
  const loadCampaigns = createLatestCampaignListLoader({
    getCampaigns: () => requests.shift().promise,
    onCampaigns: (campaigns) => {
      currentCampaigns = campaigns;
      loadError = false;
      loading = false;
    },
    onCurrentRequestError: () => {
      loadError = true;
      loading = false;
    },
  });

  const initialLoad = loadCampaigns();
  const reconciliationLoad = loadCampaigns();
  reconciliationRequest.reject(new Error('current reconciliation failure'));

  await assert.rejects(reconciliationLoad, /current reconciliation failure/);
  assert.equal(loading, false);
  assert.equal(loadError, true);

  initialRequest.resolve([{ campaignId: 'old-snapshot' }]);
  assert.equal(await initialLoad, false);
  assert.deepEqual(currentCampaigns, []);
  assert.equal(loading, false);
  assert.equal(loadError, true);
});

test('an obsolete initial response cannot clear loading while reconciliation is pending', async () => {
  const initialRequest = deferred();
  const reconciliationRequest = deferred();
  const requests = [initialRequest, reconciliationRequest];
  let currentCampaigns = [];
  let loading = true;
  const loadCampaigns = createLatestCampaignListLoader({
    getCampaigns: () => requests.shift().promise,
    onCampaigns: (campaigns) => {
      currentCampaigns = campaigns;
      loading = false;
    },
    onCurrentRequestError: () => { loading = false; },
  });

  const initialLoad = loadCampaigns();
  const reconciliationLoad = loadCampaigns();
  initialRequest.resolve([{ campaignId: 'old-snapshot' }]);

  assert.equal(await initialLoad, false);
  assert.equal(loading, true);
  assert.deepEqual(currentCampaigns, []);

  reconciliationRequest.resolve([{ campaignId: 'new-campaign' }]);
  assert.equal(await reconciliationLoad, true);
  assert.equal(loading, false);
  assert.deepEqual(currentCampaigns, [{ campaignId: 'new-campaign' }]);
});

test('an obsolete list failure is ignored while the current request can still succeed', async () => {
  const staleRequest = deferred();
  const currentRequest = deferred();
  const requests = [staleRequest, currentRequest];
  let currentCampaigns = [];
  const loadCampaigns = createLatestCampaignListLoader({
    getCampaigns: () => requests.shift().promise,
    onCampaigns: (campaigns) => { currentCampaigns = campaigns; },
    onCurrentRequestError: () => {},
  });

  const staleLoad = loadCampaigns();
  const currentLoad = loadCampaigns();
  currentRequest.resolve([{ campaignId: 'latest' }]);
  assert.equal(await currentLoad, true);
  staleRequest.reject(new Error('stale network failure'));

  assert.equal(await staleLoad, false);
  assert.deepEqual(currentCampaigns, [{ campaignId: 'latest' }]);
});

test('the current list failure remains visible to its caller', async () => {
  const expectedError = new Error('current network failure');
  const loadCampaigns = createLatestCampaignListLoader({
    getCampaigns: async () => { throw expectedError; },
    onCampaigns: () => assert.fail('failed request must not publish data'),
    onCurrentRequestError: () => {},
  });

  await assert.rejects(loadCampaigns(), (error) => error === expectedError);
});
