import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildAgentRoute, formatAgentBrief } from '../scripts/lib/agent-context.mjs';
import { loadSkillCatalog } from '../scripts/lib/skill-catalog.mjs';

const root = path.resolve(process.cwd());

function assertRouteSummary(fixtureRoot, requestText, route) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/ops/agent-route.mjs'), requestText], {
    cwd: fixtureRoot, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const start = result.stdout.lastIndexOf('\n{\n');
  assert.notEqual(start, -1, 'JSON summary missing');
  const summary = JSON.parse(result.stdout.slice(start + 1));
  assert.deepEqual(summary, {
    status: route.executionStatus ?? 'PASS',
    output: null,
    stateWritten: false,
    activeFront: route.activeFront,
    requestText: route.requestText,
    requestType: route.requestType,
    routingMode: route.routingMode,
    skillCatalogStatus: route.skillCatalogStatus,
    executionPlan: Boolean(route.executionPlan),
    primaryAgents: route.requiredAgents,
    recommendedSkills: route.recommendedSkills?.slice(0, 5)?.map((skill) => skill.name) ?? [],
  });
}

test('storage handoff applies to new routes and previously generated briefs', () => {
  const route = buildAgentRoute(root, 'Retomar a missão atual');
  assert.ok(route.authorityDocs.includes('docs/EXECUTION_OPERATING_TEMPLATE.md'));
  for (const plan of [route, { authorityDocs: [] }]) {
    const brief = formatAgentBrief(plan);
    assert.match(brief, /Agentes e subagentes.*EXECUTION_OPERATING_TEMPLATE\.md#armazenamento/);
    assert.match(brief, /dados persistentes.*sem descarte automático/);
  }
});

test('routes critical-flow audit as read-only request without hiding active-front constraint', () => {
  const route = buildAgentRoute(
    root,
    'Auditoria 360 do fluxo critico catalogo produto carrinho checkout pedido pagamento webhook producao'
  );

  assert.equal(route.requestType, 'audit_360');
  assert.equal(route.routingMode, 'request_first');
  assert.equal(route.executionStatus, 'ROUTED_READ_ONLY');
  assert.equal(route.auditPlan.executionMode, 'read_only');
  assert.ok(route.auditPlan.scope.includes('payment'));
  assert.ok(route.activeFront);
  assert.equal(Boolean(route.activeFrontConstraint), route.blocked);
});

test('keeps ordinary routing tied to the active front', () => {
  const route = buildAgentRoute(root, 'mostrar o briefing operacional atual');
  const activeFrontText = fs.readFileSync(path.join(root, 'docs', 'ACTIVE_FRONT.md'), 'utf8');
  const expectedFront = activeFrontText.match(/Status da frente:\s*`([^`]+)`/i)?.[1];

  assert.equal(route.requestType, 'continuity');
  assert.equal(route.routingMode, 'active_front');
  assert.ok(expectedFront, 'ACTIVE_FRONT must declare the active status');
  assert.equal(route.activeFront, expectedFront);
  assert.deepEqual(route.authorityDocs.slice(0, 2), ['docs/ACTIVE_FRONT.md', 'docs/NEXT_SESSION_TRIGGER.md']);
  assert.ok(route.authorityDocs.includes('docs/CHANGELOG_GOVERNANCE.md'));
  assert.ok(route.authorityDocs.includes('docs/NONFINANCIAL_AUDIT_STATUS.md'));
  for (const historical of ['docs/EXECUTION_TRACKING.md', 'docs/DECISIONS.md']) {
    assert.ok(!route.authorityDocs.includes(historical), historical);
  }
  for (const doc of route.authorityDocs) {
    assert.ok(fs.existsSync(path.join(root, doc)), doc);
  }
});

test('mission continuity reads the current handoff without reopening historical audits', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'useruah-continuity-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture, 'docs'));
  fs.writeFileSync(path.join(fixture, 'docs', 'ACTIVE_FRONT.md'), [
    'Status da frente: `FRONT_MISSION_I_CONTINUITY`',
    '## Objetivo atual', 'B2 concluída. Próxima entrega H1.',
    '## Proximo passo exato', 'Conferir a PR nº 4.', 'Aguardar autorização.',
    '## Histórico', 'Retome a auditoria sistêmica.',
  ].join('\r\n'));
  const route = buildAgentRoute(fixture, 'Retomar H1');
  assert.equal(route.currentMission, 'B2 concluída. Próxima entrega H1.');
  assert.deepEqual(route.nextActions, ['Conferir a PR nº 4.\r\nAguardar autorização.']);
  assert.equal(route.auditPlan, null);
  assert.equal(route.executionPlan, null);
  assert.match(formatAgentBrief(route), /Compra pública bloqueada/);
  assertRouteSummary(fixture, 'Retomar H1', route);
});

test('keeps ACTIVE_FRONT ahead of a divergent session-state mirror', (t) => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'useruah-agent-context-'));
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }));

  fs.mkdirSync(path.join(fixtureRoot, 'docs'), { recursive: true });
  fs.mkdirSync(path.join(fixtureRoot, '.agents'), { recursive: true });
  fs.mkdirSync(path.join(fixtureRoot, 'skills'), { recursive: true });
  fs.writeFileSync(path.join(fixtureRoot, 'skills', 'CATALOGO.md'), '');
  fs.writeFileSync(
    path.join(fixtureRoot, 'docs', 'ACTIVE_FRONT.md'),
    '# Active Front\nBranch: `docs-branch`\nStatus da frente: `FRONT_DOCUMENTARY_AUTHORITY`\n\n## Objetivo atual\nDocumento vence o espelho.\n\n## Proximo passo\nContinuar.\n'
  );
  fs.writeFileSync(
    path.join(fixtureRoot, '.agents', 'session-state.json'),
    JSON.stringify({
      activeFront: 'FRONT_STALE_CACHE_VALUE',
      objective: 'Espelho divergente.',
      branch: 'session-branch',
      blocked: false,
    })
  );

  const route = buildAgentRoute(fixtureRoot, 'mostrar o briefing operacional atual');

  assert.equal(route.activeFront, 'FRONT_DOCUMENTARY_AUTHORITY');
  assert.equal(route.objective, 'Documento vence o espelho.');
  assert.equal(route.branch, 'docs-branch');
});

test('preserves W7 and W8 in the controlled execution history', () => {
  const route = buildAgentRoute(root, 'Criar um plano pratico de continuidade sem reabrir pagamentos');

  const waveIds = route.executionPlan.waves.map((wave) => wave.id);
  assert.ok(waveIds.includes('W7'));
  assert.ok(waveIds.includes('W8'));
});

test('routes structural coherence work as a read-only audit with phased evidence', () => {
  const route = buildAgentRoute(root, 'Organizar a casa e eliminar incoerencias de arquitetura, dados, contratos, ambientes e documentacao');

  assert.equal(route.requestType, 'coherence_audit');
  assert.equal(route.routingMode, 'request_first');
  assert.equal(route.executionStatus, 'ROUTED_READ_ONLY');
  assert.equal(route.auditPlan.auditType, 'coherence_audit');
  assert.ok(route.auditPlan.phases.includes('authority_baseline'));
  assert.ok(route.auditPlan.scope.includes('persistence'));
  assert.ok(route.auditPlan.findingSchema.includes('acceptanceCriteria'));
  assert.equal(route.activeFrontConstraint, null);
});

test('routes complete-delivery requests as a gated execution plan', () => {
  const route = buildAgentRoute(
    root,
    'Criar um plano pratico para chegar a 100% da funcionalidade sem quebrar o projeto, sem duplicidade ou incoerencia'
  );

  assert.equal(route.requestType, 'execution_plan');
  assert.equal(route.routingMode, 'request_first');
  assert.equal(route.executionStatus, 'PLANNED_CONTROLLED_EXECUTION');
  assert.equal(route.executionPlan.executionType, 'controlled_delivery_plan');
  assert.ok(route.executionPlan.waves.some((wave) => wave.id === 'W0'));
  assert.ok(route.executionPlan.definitionOfDone.some((item) => item.includes('rollback definido')));
  assert.equal(route.activeFrontConstraint, null);
});


test('routes without a non-versioned skill catalog while exposing unavailable recommendations', (t) => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'useruah-agent-catalog-missing-'));
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }));

  fs.mkdirSync(path.join(fixtureRoot, 'docs'), { recursive: true });
  fs.writeFileSync(
    path.join(fixtureRoot, 'docs', 'ACTIVE_FRONT.md'),
    '# Active Front\nBranch: \`main\`\nStatus da frente: \`FRONT_SYSTEMIC_AUDIT_NONFINANCIAL\`\n\n## Objetivo atual\nAuditar.\n'
  );

  assert.throws(() => loadSkillCatalog(fixtureRoot), /Unable to locate skills\/CATALOGO\.md\. The skill catalog is required for explicit catalog queries\./);

  const route = buildAgentRoute(fixtureRoot, 'mostrar o briefing operacional atual');
  assert.equal(route.requestType, 'continuity');
  assert.equal(route.skillCatalogStatus, 'missing');
  assert.equal(route.catalogSize, null);
  assert.deepEqual(route.recommendedSkills, []);
  assert.match(formatAgentBrief(route), /WARNING: skills\/CATALOGO\.md not found/);
  assertRouteSummary(fixtureRoot, 'mostrar o briefing operacional atual', route);
});

test('uses a present catalog for actual skill recommendations', (t) => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'useruah-agent-catalog-present-'));
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }));

  fs.mkdirSync(path.join(fixtureRoot, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(fixtureRoot, 'docs'), { recursive: true });
  fs.writeFileSync(
    path.join(fixtureRoot, 'skills', 'CATALOGO.md'),
    'Nome: Revisao de catalogo\nTags: catalogo, revisao\nUso: revisar catalogo de produtos\nLocal: \`skills/catalogo.md\`\n'
  );
  fs.writeFileSync(
    path.join(fixtureRoot, 'docs', 'ACTIVE_FRONT.md'),
    '# Active Front\nBranch: \`main\`\nStatus da frente: \`FRONT_SYSTEMIC_AUDIT_NONFINANCIAL\`\n\n## Objetivo atual\nRevisar catalogo de produtos.\n'
  );

  const route = buildAgentRoute(fixtureRoot, 'revisar catalogo');
  assert.equal(route.skillCatalogStatus, 'available');
  assert.equal(route.catalogSize, 1);
  assert.equal(route.recommendedSkills[0]?.name, 'Revisao de catalogo');
  assertRouteSummary(fixtureRoot, 'revisar catalogo', route);
});
