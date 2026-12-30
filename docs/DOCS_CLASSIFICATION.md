# Document Classification (Normativo x Referencial)

Data de revisao: 2026-12-21

## Objetivo
Eliminar ambiguidade documental, deixando explicito:
- o que governa a execucao atual
- o que serve como snapshot ou navegacao
- o que existe apenas como ponte para contexto legado

## Regras
- `normativo de execucao`: define frente ativa, ordem de retomada, precedencia de fase, gate ou regra operacional viva. Em caso de conflito, prevalece.
- `referencial ativo`: precisa ser lido para contexto, snapshot, localizacao ou historico recente, mas nao autoriza mudanca sozinho.
- `redirecionador legado`: permanece em `docs/` apenas para apontar explicitamente a fonte atual correta e evitar consulta em arquivo superado.
- `arquivo morto`: vive em `docs/archive/` e nao participa da camada ativa de decisao.
- `.tmp-store/**` e runtime local descartavel. Seus JSON, SQLite, logs e saidas de scripts nao sao documentos de autoridade e nao podem definir frente ativa, bloqueio, objetivo ou ordem de retomada.
- `active-agent-plan.json` e `agent-route.json`, quando gerados em `.tmp-store/`, sao apenas caches derivados. Eles podem ser recriados por comando explicito, mas nunca prevalecem sobre `ACTIVE_FRONT`, `NEXT_SESSION_TRIGGER` ou `session-state`.

## Hierarquia pratica de autoridade
1. `docs/ACTIVE_FRONT.md`
2. `docs/NEXT_SESSION_TRIGGER.md`
3. `docs/PLANO_MESTRE_CONTINUIDADE_TECNICA.md`
4. `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md`
5. documento de dominio ou readiness correspondente
6. Evidência da frente, limitada à versão e ao ambiente da prova
7. documentos de navegacao e governanca referencial

Leitura correta:
- esta lista define quem prevalece em caso de conflito
- ela nao substitui a ordem de consulta operacional de `docs/README_DOCS_HIERARCHY.md` e `docs/NEXT_SESSION_TRIGGER.md`

## Classificacao oficial

### Normativos de execucao
- `docs/DOCS_CLASSIFICATION.md` define a precedência e a classificação do acervo.
- `docs/ACTIVE_FRONT.md`
- `docs/NEXT_SESSION_TRIGGER.md`
- `docs/PLANO_MESTRE_CONTINUIDADE_TECNICA.md`
- `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md`
- `docs/FASE_1_VENDA_DE_PRODUTO.md`
- `docs/PHASE_HANDOFF_FASE_1_PARA_FASE_2.md`
- `docs/FASE_2_MOVIMENTOS_CAMPANHAS_E_AFILIADOS.md`
- `docs/FRONTEND_FASE_2_MOVIMENTOS_CAMPANHAS_E_AFILIADOS.md`
- `docs/BACKEND_FASE_2_MOVIMENTOS_CAMPANHAS_E_AFILIADOS.md`
- `docs/PHASE_HANDOFF_FASE_2_PARA_FASE_3.md`
- `docs/FASE_3_CATALOGO_ESCALAVEL_ARTE_CURADORIA_E_COMPOSICAO_CONTROLADA.md`
- `docs/PRECONDICAO_OPERACIONAL_PAGAMENTO_REAL_E_PERSISTENCIA_FINANCEIRA.md`
- `docs/FOLHA_OPERACIONAL_HOMOLOGACAO_GATEWAY_REAL.md`
- `docs/PAYMENTS_GATEWAY_REAL_CUTOVER_RUNBOOK.md`
- `docs/GO_LIVE_E2E_PROOF_RUNBOOK.md`
- `docs/PAYMENTS_DEFINITION_OF_DONE.md`
- `docs/ORDERS_LOGISTICS_DEFINITION_OF_DONE.md`
- `docs/CATALOG_CURATION_DEFINITION_OF_DONE.md`
- `docs/SUPPORT_TICKETS_DEFINITION_OF_DONE.md`
- `docs/ROLES_MATRIX.md`
- `docs/ROUTE_DEFINITION_OF_DONE.md`
- `docs/STATE_MACHINES.md`
- `docs/PR_TEMPLATE_EXECUTION_GOVERNANCE.md`

### Referenciais ativos
- `docs/almanaque/**` — o [Almanaque técnico](almanaque/README.md) e seus capítulos orientam a consulta por problema. A autoridade permanece nas fontes de domínio, na frente ativa e na matriz de implementação.
- `CONTRIBUTING.md` como entrada de trabalho humano; nao autoriza mudanca sozinho e deve redirecionar para documentos normativos.
- `docs/EXECUTION_TRACKING.md` é o índice de evidências exigidas por controles de PR e entrega. O ciclo de agosto está em [arquivo histórico](archive/EXECUTION_TRACKING_HISTORY_2026-08-03.md).
- `docs/NONFINANCIAL_AUDIT_STATUS.md` resume as provas datadas da frente não financeira.
- `docs/SYSTEM_AUDIT_REGISTER.md` como registro referencial de evidencias e adiamentos da auditoria; nao autoriza mudancas nem substitui documentos normativos.
- `docs/AI_AGENTS_ROUTING_MATRIX.md`
- `docs/README_DOCS_HIERARCHY.md`
- `docs/EXECUTION_CONSOLIDATED_MASTER.md` como crosswalk consolidado e ponte de leitura; nao usar para definir precedencia nem para resolver conflito
- `docs/EXECUTION_OPERATING_TEMPLATE.md`
- `docs/GOVERNANCE_COBIT_ITIL_BASELINE.md`
- `docs/CODEBASE_MAP.md`
- `docs/ARCHITECTURE.md`
- `docs/API_CONTRACTS.md`
- `docs/JOURNEY_MATRIX_BY_ROLE.md`
- `docs/USER_360_ROLE_ALIGNMENT.md`
- `docs/REGISTRATION_MATRIX_BY_ROLE.md`
- `docs/SENSITIVE_FIELDS_MATRIX.md`
- `docs/WORKFLOW_RBAC_ACCESS_MATRIX.md`
- `docs/CHANGELOG_GOVERNANCE.md`
- `docs/MVP_ROADMAP.md`
- `docs/PAYMENTS_MULTI_GATEWAY_SETUP.md`
- `docs/P3_ENV_READY_TO_FILL.md`
- `docs/P3_HOMOLOG_CUTOVER_EVIDENCE_TEMPLATE.md`
- `docs/CHECKLIST_RELEASE_PAGAMENTOS.md`

Os grupos seguintes complementam os referenciais ativos. Guias locais explicam a pasta correspondente. Contratos e políticas orientam seu domínio dentro do escopo autorizado. Datas, resultados de checklists, exemplos e planos anteriores exigem confirmação antes de uma nova decisão de entrega.

#### Governança e consulta local
- `README.md`
- `.github/PULL_REQUEST_TEMPLATE.md`
- `app/design-system/fonts/README.md` — procedência, licenças e hashes dos arquivos tipográficos locais.
- `config/README.md`
- `context/README.md`
- `data/README.md`
- `hooks/README.md`
- `lib/README.md`
- `scripts/README.md`
- `tests/README.md`
- `tests/smoke/README.md`
- `public/brand/README_BRAND_EXPORT.md`

#### Planejamento e critérios de fase
- `docs/PLANO_DESENVOLVIMENTO.md`
- `docs/PLANO_DESENVOLVIMENTO_FRONTEND.md`
- `docs/PLANO_DESENVOLVIMENTO_BACKEND.md`
- `docs/PLANO_REENTRADA_IA_E_MIDIA_REAL.md`
- `docs/FRONTEND_FASE_1_VENDA_DE_PRODUTO.md`
- `docs/FASE_1_MATRIZ_EXECUCAO.md`
- `docs/FASE_1_FREEZE_CHECKLIST.md`
- `docs/FASE_1_GO_NO_GO_CHECKLIST.md`
- `docs/FASE_2_READINESS_CHECKLIST.md`

#### Superfícies, papéis e integrações
- `docs/ROUTES.md`
- `docs/API_ROUTE_CLASSIFICATION.md`
- `docs/ROLE_SCOPE_POLICY.md`
- `docs/ROLE_ELEVATION_POLICY.md`
- `docs/AI_RULES.md`
- `docs/MODELO_OPERACIONAL_FISCAL_FINANCEIRO.md`

#### Experiência e conteúdo
- `docs/DESIGN.md`
- `docs/DESIGN_SYSTEM_ECOMMERCE_FLOWS.md`
- `docs/DESIGN_SYSTEM_MOTION_GRID_TYPE.md`
- `docs/DESIGN_SYSTEM_NAVIGATION_AND_OVERLAYS.md`
- `docs/ACCESSIBILITY_CONTRAST_MATRIX.md`
- `docs/BRAND_COLOR_SYSTEM.md`
- `docs/CONTENT_IMAGE_TEXT_GOVERNANCE.md`
- `docs/CONTENT_SYSTEM.md`
- `docs/MOMENTS_OF_TRUTH.md`
- `docs/UI_VOICE_TONE_GLOSSARY.md`
- `docs/TYPOGRAPHY_UX_UI_CHECKLIST.md`
- `docs/FRONTEND_SCREEN_REVIEW_CHECKLIST.md`

#### Qualidade, operação e exemplos
- `docs/BLIND_SPOT_CLOSURE_CHECKLIST.md`
- `docs/QA_ACCEPTANCE_TESTS.md`
- `docs/LOCAL_DOCKER_DATABASE_RUNBOOK.md`
- `docs/RUNBOOK_GO_LIVE.md`
- `docs/BACKFILL_EXTERNAL_PROMOTION_MANIFEST.example.json`

### Referências com uso limitado
Os textos abaixo preservam propostas. O aceite de cada instrumento depende da publicação de uma versão aprovada e legível. Conferir a [regra de publicação](../lib/term-publication.ts).
- `docs/TERMO_ARTISTA_BASE.md`
- `docs/TERMO_CONSUMIDOR_BASE.md`
- `docs/TERMO_INDUSTRIA_BASE.md`

### Histórico preservado no caminho original
- `docs/ops/CAMPAIGN_PUBLIC_DAILY_SUMMARY.md` relatório gerado. Conferir período e origem.
- `docs/ops/IMPACT_REVIEW_DAILY_SUMMARY.md` relatório gerado. Conferir período e origem.
- `docs/CHECKOUT_PAYMENT_EDGE_CASES_REPORT.md` resultados do recorte original. Conferir a matriz vigente.
- `docs/CONTENT_MIGRATION_LOJA_USERUAH.md` memória editorial da migração. Validar reaproveitamento em `docs/CONTENT_SYSTEM.md`.
- `docs/DECISIONS.md` preserva o contexto de decisões anteriores. Confirmar a regra vigente no documento do domínio e sua evolução em `docs/CHANGELOG_GOVERNANCE.md`.

### Redirecionadores legados
- Nenhum redirecionador legado permanece no acervo. Consultar a [hierarquia de documentos](README_DOCS_HIERARCHY.md) para localizar a fonte responsável.

### Arquivo morto
- `docs/archive/**` abrange todo o [arquivo histórico](archive/README.md), inclusive auditorias datadas.

## Regras anti-dupla autoridade
- `docs/ACTIVE_FRONT.md` define a frente serial ativa.
- `docs/NEXT_SESSION_TRIGGER.md` define a ordem obrigatoria de retomada.
- `.agents/session-state.json` e espelho operacional da frente documental: serve para continuidade estruturada, mas nao vence `ACTIVE_FRONT.md` quando houver divergencia.
- Nenhum arquivo em `.tmp-store/**` participa da resolucao de conflito documental ou da escolha da frente ativa.
- `docs/PLANO_MESTRE_CONTINUIDADE_TECNICA.md` define a continuidade macro e o plano executavel consolidado.
- `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md` define maturidade real do runtime.
- Autorizações, prompts e exemplos de ciclos anteriores valem apenas como contexto. Tratar fontes sem classificação confirmada como pistas até verificar a autoridade.
- Antes de agir, conferir escopo, branch, HEAD e mudanças locais. Separar intenção aprovada, código observado, testes com versão e ambiente, integração e homologação. Se houver conflito material, suspender só a ação afetada e registrar a dúvida.

## Manutenção por impacto
- Quem executa atualiza a fonte do domínio afetado. Registrar cada decisão aprovada uma vez em `docs/CHANGELOG_GOVERNANCE.md` com referência à regra.
- Na auditoria, registrar hipótese, tentativa, resultado, versão e aprendizado útil em `docs/SYSTEM_AUDIT_REGISTER.md`. Atualizar o resumo por referência se mudar a conclusão. Alterar a retomada apenas se mudar o próximo passo ou bloqueio.
- Reabrir uma prova quando mudar o requisito, código, dependência ou ambiente relevante, ou diante de lacuna demonstrada. Após duas tentativas equivalentes sem aprendizado, registrar o limite e mudar de hipótese.
- Ao substituir uma orientação, indicar sucessora e escopo superado, conferir consumidores e preservar o histórico.
- `docs/README_DOCS_HIERARCHY.md` orienta navegacao e `docs/EXECUTION_CONSOLIDATED_MASTER.md` funciona como crosswalk amplo, mas nenhum dos dois pode disputar frente ativa, serializacao ou autoridade com os docs acima.

## Gate de mudanca de classificacao
Para verificar cobertura e destinos dos links locais, execute `node --test tests/documentation-inventory.test.mjs` na raiz. Use uma entrada por caminho ou diretório reservado com `/**`. Uma entrada classifica o uso do documento e não certifica a atualidade de todas as suas afirmações.

Para mudar um documento entre categorias:
- [ ] atualizar este arquivo
- [ ] atualizar `docs/README_DOCS_HIERARCHY.md` se a ordem de consulta mudar
- [ ] atualizar `docs/EXECUTION_CONSOLIDATED_MASTER.md` se o crosswalk amplo precisar refletir nova fonte de dominio
- [ ] registrar decisao em `docs/CHANGELOG_GOVERNANCE.md`
