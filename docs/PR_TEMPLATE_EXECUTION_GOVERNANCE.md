# PR Template - Execution Governance (Obrigatorio)

Use este template em todo PR que altere fluxo, estado, contrato, permissao ou comportamento operacional.

Manter a branch curta, limitada à entrega que está sendo validada. Para D1, conferir a regra vigente no Plano Mestre § 56 e na frente ativa. Registrar base, HEAD, árvore prevista, revisão independente, CI obrigatória e autorização expressa da direção por SHA. Se a base ou o conteúdo mudar, revalidar antes de integrar. Após o merge, conferir ancestralidade, árvore e CI da main antes do aceite. Registrar o resultado na fonte de continuidade.

## 0) Classificacao de mudanca (COBIT/ITIL)
- Tipo de mudanca:
  - [ ] `standard` (baixo risco, procedimento conhecido)
  - [ ] `normal` (avaliacao completa obrigatoria)
  - [ ] `emergency` (restauracao urgente, RCA obrigatorio pos-merge)
- Janela de risco:
  - [ ] baixa
  - [ ] media
  - [ ] alta
- Existe incidente ativo relacionado?
  - [ ] Nao
  - [ ] Sim (informar ID/titulo):

## 1) Contexto e objetivo
- Problema que este PR resolve:
- Resultado esperado:
- Tipo da mudanca: `feat | fix | docs | chore` (obrigatorio; selecione exatamente um)
- Nivel de risco: `low | medium | high | critical` (obrigatorio; selecione exatamente um)
- Documento fonte:
- Dominio principal afetado (escolha 1):
  - [ ] Pagamentos
  - [ ] Pedidos/Logistica
  - [ ] Catalogo/Curadoria
  - [ ] Suporte/Tickets
  - [ ] RBAC/Permissoes
  - [ ] UI/Rotas

## 2) Fonte unica consultada (obrigatorio)
- Documento fonte do dominio (link/caminho):
- Secao do `docs/CODEBASE_MAP.md` usada para localizacao tecnica:
- Se houver divergencia encontrada, qual decisao foi adotada:
- Referencia ao crosswalk de apoio: `docs/EXECUTION_CONSOLIDATED_MASTER.md`
- Referencia de baseline de controle: `docs/GOVERNANCE_COBIT_ITIL_BASELINE.md`

## 2.1) Validacao 360 de usuario/papel (obrigatorio para RBAC, cadastro, rota e contrato)
- Papel(is) afetado(s):
- Documento de reconciliacao consultado: `docs/USER_360_ROLE_ALIGNMENT.md`
- Papel no dominio (`docs/ROLES_MATRIX.md`) confere com runtime/sessao?
  - [ ] Sim
  - [ ] Nao (descrever gap e plano faseado)
- Papel no runtime/sessao confere com rota frontend (`docs/WORKFLOW_RBAC_ACCESS_MATRIX.md`)?
  - [ ] Sim
  - [ ] Nao (descrever impacto e mitigacao)
- Papel confere com contrato/API (`docs/API_CONTRACTS.md`)?
  - [ ] Sim
  - [ ] Nao (descrever ajuste de compatibilidade)

Observacao de gate automatizado:
- O workflow de PR fornece o corpo real e a lista completa de arquivos alterados aos gates. Hoje, o gate exige a secao 2.1 para qualquer arquivo em `app/api/**`, `app/account/**` ou `app/admin/**`, para os modulos centrais de sessao/acesso/papeis e para os documentos de contrato/matriz de papel listados no gate.
- As mudancas criticas tambem exigem Tipo da mudanca, Nivel de risco e Documento fonte. Tipo e risco devem corresponder aos valores enumerados acima.

## 3) Mudanca de estado/contrato
- Este PR altera estado canonico?
  - [ ] Nao
  - [ ] Sim (descrever transicao e justificativa)
- Este PR altera contrato de API/campos?
  - [ ] Nao
  - [ ] Sim (descrever migration e compatibilidade)
- Backward compatibility preservada?
  - [ ] Sim
  - [ ] Nao (justificar)

## 4) Seguranca e governanca
- RBAC validado no backend:
  - [ ] Sim
  - [ ] Nao se aplica
- AuditLog para acao critica:
  - [ ] Sim
  - [ ] Nao se aplica
- Idempotencia aplicavel (pagamentos/webhook/eventos repetidos):
  - [ ] Sim
  - [ ] Nao se aplica

## 5) Evidencias de validacao
- [ ] CI de codigo do PR passou, incluindo `npm run test:financial-gate-boundary` (sem credenciais financeiras reais).
- [ ] Quando houver homologacao/cutover financeiro: `npm run alert:critical` executado na trilha operacional protegida `Financial Configuration Readiness` em `main`, com revisores, restricoes de branch e segredos configurados no GitHub; nao exigir esse alerta no inicio de PR comum.
- [ ] `npm run check` passou
- [ ] `npm run qa:content:governance` passou quando houve troca de texto/imagem
- [ ] Fluxo funcional principal testado
- [ ] Fluxo de erro/edge-case testado
- Evidencias (prints/logs/sumario):

## 6) Checklist integrado de frontend (quando aplicavel)
- [ ] Consultei `docs/DESIGN.md`, `docs/BRAND_COLOR_SYSTEM.md` e `docs/DESIGN_SYSTEM_MOTION_GRID_TYPE.md` antes de aprovar a alteracao visual.
- [ ] Todos os `href` alterados apontam para rotas existentes em `app/`.
- [ ] Fluxo principal validado manualmente: `home -> shop -> product -> cart -> checkout`.
- [ ] Metadata/SEO coerentes (`sitemap`, `robots`, JSON-LD) quando houver mudanca de rota/indexacao.
- [ ] Acessibilidade minima validada (semantica, teclado, foco, `alt`).
- [ ] Responsividade validada em mobile (>=360px), tablet e desktop.
- [ ] Sem overflow horizontal nao intencional.
- [ ] Sem token legado ou paralelo reintroduzido (`lumina-*`, `accent-blue`, cor hardcoded fora de contrato).
- [ ] Sem `z-index` arbitrario; apenas escala oficial de camadas.
- [ ] Sem padding lateral paralelo ao `section-container` sem justificativa explicita.
- [ ] A pagina usa familia de grid semantica coerente com o tipo de superficie.
- [ ] Checkout/pagamentos mantiveram contrato compativel e `x-idempotency-key`.
- [ ] Webhook manteve validacao de assinatura (`x-signature`) quando segredo existir.
- [ ] Se alterou PDP ou checkout, anexou evidencia visual desktop + mobile.
- [ ] Se alterou copy institucional ou editorial, validou acentuacao/UTF-8 e anexou resultado de `npm run qa:content:governance` quando aplicavel.
- [ ] Se alterou pagamento, anexou evidencia de 1 sucesso sandbox + 1 falha sandbox.

## 7) Impacto por camada
- Frontend:
- Backend/API:
- Dados/entidades:
- Observabilidade/eventos:

## 8) Risco e rollback (COBIT BAI06 / APO12)
- Risco principal da mudanca:
- Efeito esperado se falhar:
- Plano de rollback objetivo:
- Criterio de backout (quando reverter):
- Tempo estimado de rollback (minutos):

## 9) Checklist anticonflito (gate)
- [ ] Nao dupliquei regra em documento paralelo.
- [ ] Atualizei a regra na fonte do domínio afetado.
- [ ] Se o [controle de PR crítica](../scripts/gates/critical-pr-gate.mjs) se aplica, incluí no diff uma evidência datada em `docs/EXECUTION_TRACKING.md` e a decisão com impacto em `docs/CHANGELOG_GOVERNANCE.md`. Referenciei a fonte do domínio sem replicar a regra.
- [ ] Se alterei regra global, atualizei `docs/DOCS_CLASSIFICATION.md`, `docs/README_DOCS_HIERARCHY.md` e, se necessario, `docs/EXECUTION_CONSOLIDATED_MASTER.md` como crosswalk apenas.
- [ ] Se alterei rota/UI, alinhei `docs/ROUTE_DEFINITION_OF_DONE.md`.
- [ ] Se alterei criterio de PR, alinhei este template e o baseline COBIT/ITIL.
- [ ] Se alterei API/servico/store/componente critico, atualizei `docs/CODEBASE_MAP.md`.

## 10) Pos-merge (ITIL incidente/problema)
- [ ] Nenhuma pendencia
- [ ] Listar follow-ups com owner e prazo
- [ ] Se `emergency`, abrir RCA em ate 24h com causa raiz, acao preventiva, owner e prazo
- ID do incidente (se existir):
- Link da RCA (obrigatorio para `emergency`):
