# API Route Classification

Data de revisao: 2026-10-30

## Regra de classificacao

- `public`: sem autenticacao, sem dados sensiveis por usuario.
- `authenticated`: exige ator autenticado e escopo por role/ownership.
- `admin`: exige role administrativa explicita.
- `webhook`: endpoint tecnico com assinatura e idempotencia obrigatorias.

## Mapa por grupo

- `public`
  - `/api/auth/login`
  - `/api/auth/register`
  - `/api/auth/session` (GET sem sessao retorna `authenticated=false`)
  - `/api/payments/providers`

- `authenticated`
  - `/api/orders` (GET/POST com escopo por ator)
  - `/api/orders/:orderId/*`
  - `/api/payments/status/:paymentId`
  - `/api/production-jobs/by-order/:orderId`
  - `/api/shipments/:orderId`
  - `/api/tickets*`
  - `/api/commissions/me`
  - `/api/payouts*`
  - `/api/terms/accept`

- `admin`
  - `/api/admin/*`
  - `/api/audit-logs`

- `webhook`
  - `/api/payments/webhook`
  - `/api/chargebacks/webhook`

## Guardrails obrigatorios

- Toda rota nova deve ser classificada neste documento no mesmo PR.
- Rotas `authenticated` e `admin` devem padronizar:
  - `401 unauthorized` quando sem ator autenticado.
  - `403 forbidden` quando ator sem permissao.
- Rotas `webhook` devem falhar quando segredo de assinatura estiver ausente fora de QA controlado.

## RevisÃƒÂ£o parcial de rotas nÃƒÂ£o financeiras Ã¢â‚¬â€ 2026-10-30

A lista acima era incompleta e nÃƒÂ£o deve ser interpretada como inventÃƒÂ¡rio exaustivo. Os agrupamentos seguintes foram conferidos nos handlers ativos nesta revisÃƒÂ£o; contratos completos continuam em `docs/API_CONTRACTS.md`.

- **Leitura publica/projecao dupla:** `GET /api/catalog-items` retorna projecao publica para consumidores sem papel de gestao do catalogo e projecao interna para `curator`/`platform_admin`; `?q=` adiciona busca limitada a itens publicados com projecao minima e `private, no-store`.
- **CatÃƒÂ¡logo administrativo:** `POST /api/catalog-items` e transiÃƒÂ§ÃƒÂµes `ready`, `publish`, `unpublish`, `reopen` exigem papel de catÃƒÂ¡logo (`curator` ou `platform_admin`), alÃƒÂ©m das regras de estado aplicÃƒÂ¡veis.
- `POST /api/catalog-items/bootstrap` tambem e uma operacao exclusiva de `curator`/`platform_admin`, validada por origem e indisponivel em producao/Preview (404), salvo QA explicitamente isolado. O endpoint continua detalhado em `docs/API_CONTRACTS.md`.
- **Campanhas:** leituras operacionais privadas exigem ator autenticado e papel/ownership em qualquer modo de RBAC; `community_manager` lê somente campanhas próprias. Mutações também exigem ator e escopo autorizado em qualquer modo. `GET /api/campaigns/:id/public` é público e só inclui detalhes dentro do estado e janela autorizados.
- A projeÃƒÂ§ÃƒÂ£o de campanha omite `budget` para atores sem acesso financeiro, inclusive curadoria; o detalhe e a leitura de produtos seguem a mesma regra. `progressivePriceRule` permanece disponÃƒÂ­vel ÃƒÂ  curadoria para revisÃƒÂ£o de impacto.
- **Obras:** `GET /api/artworks` sempre exige ator; curator/platform_admin podem consultar a fila e filtrar por autor em qualquer modo; demais atores consultam somente obras com seu proprio actorId e recebem 403 ao solicitar authorId alheio. `POST /api/artworks` sempre exige ator e papel permitido (`artist`, `community_manager` ou `platform_admin`); artista/gestor comunitario passam pelos pre-requisitos da acao em qualquer modo, incluindo publicacao e aceite de termo aplicaveis. Revisoes sao guardadas por papel em qualquer modo.
- **AutenticaÃƒÂ§ÃƒÂ£o autenticada:** `PATCH /api/auth/session/active-role` exige sessÃƒÂ£o assinada; `GET/PATCH /api/auth/registration/me` consulta ou altera o cadastro do ator; o PATCH exige contexto de persona compatÃƒÂ­vel.
- **Suporte:** `/api/tickets*` exige ator; cliente acessa seus tickets, suporte/admin podem operar a fila. IDs fora do escopo agora respondem `404` para evitar enumeraÃƒÂ§ÃƒÂ£o; ausÃƒÂªncia de ator responde `401`. `/api/support/orders/:orderId/context` ÃƒÂ© restrito a suporte/admin e projeta status de pedido/produÃƒÂ§ÃƒÂ£o, rastreio de envio e mensagens de tickets, sem pagamento, auditoria, endereÃƒÂ§o ou dados pessoais do cliente.
- **Limites de payload:** `POST /api/tickets/:id/reply` (16 KiB), `POST /api/artworks` (128 KiB) e `POST /api/campaigns` (32 KiB) respondem `413 payload_too_large` ao exceder o teto, apÃƒÂ³s os gates anteriores de autorizaÃƒÂ§ÃƒÂ£o/elegibilidade.
- **Cadastro administrativo:** `/api/admin/registrations*` ÃƒÂ© restrito a `platform_admin`; suporte nÃƒÂ£o consulta nem exporta cadastros e nÃƒÂ£o registra lembretes. Seu escopo aprovado ÃƒÂ© pedido, tickets e produÃƒÂ§ÃƒÂ£o/envio.
- **IntegraÃƒÂ§ÃƒÂ£o administrativa:** `POST /api/admin/suppliers/integrations/dimona/test` ÃƒÂ© restrito a `platform_admin`.
- **Auditorias administrativas por domÃƒÂ­nio:** `GET /api/admin/matrix-audit` permite `platform_admin` (cadastro + catÃƒÂ¡logo/preÃƒÂ§os) e `curator` (somente catÃƒÂ¡logo/preÃƒÂ§os); as inconsistÃƒÂªncias de cadastro nÃƒÂ£o sÃƒÂ£o consultadas nem retornadas ÃƒÂ  curadoria. `GET /api/admin/suppliers/intelligence` ÃƒÂ© restrito a `platform_admin` e `finance_admin`, aplica projeÃƒÂ§ÃƒÂµes distintas por papel e responde `private, no-store`; `support_agent` nÃƒÂ£o tem necessidade operacional demonstrada para mÃƒÂ©tricas agregadas de fornecedores.
- **Logs de auditoria:** `GET /api/audit-logs` retorna o conjunto completo somente a `platform_admin`; `finance_admin` recebe apenas entidades `Chargeback`, `Payment`, `PaymentConnector`, `Payout` e `Refund`; demais papÃƒÂ©is recebem `403`. Filtros de query sÃƒÂ£o aplicados apÃƒÂ³s o recorte por papel e nÃƒÂ£o ampliam seu escopo. O limite padrÃƒÂ£o continua sem paginaÃƒÂ§ÃƒÂ£o e permanece como dÃƒÂ­vida contratual registrada para fase posterior.
- **SuperfÃƒÂ­cies administrativas sem consumidor de interface localizado:** nÃƒÂ£o foi encontrado consumidor de UI para matrix-audit ou supplier-intelligence. A ausÃƒÂªncia de tela nÃƒÂ£o prova que a API seja cÃƒÂ³digo morto; confirmar propÃƒÂ³sito e consumidor pretendido antes de removÃƒÂª-las ou criar nova interface.
- **SuperfÃƒÂ­cies mistas adiadas:** cockpit/summary e a leitura/lÃƒÂ³gica de domÃƒÂ­nio de ops-alerts misturam dados financeiros com outros domÃƒÂ­nios e permanecem para a fase final de pagamentos/persistÃƒÂªncia; o `PATCH /api/admin/ops-alerts/:id` recebeu somente guarda de origem nesta onda. NÃƒÂ£o inferir autorizaÃƒÂ§ÃƒÂ£o adequada apenas pelo prefixo `/api/admin`.
- **Limite desta revisao:** este anexo permanece parcial. Rotas de pagamento, operacoes de pedido/checkout, payouts/refunds/chargebacks e handlers mistos financeiros/persistidos nao foram revisados; affiliate, audit-logs e admin nao devem ser tratados como grupos uniformes sem validar cada metodo e projecao.

- **Links de afiliado:** `GET/POST /api/affiliate/links` e `POST /api/affiliate/links/:id/activate|pause` existem. Criacao, ativacao e pausa aplicam guarda de origem a sessoes cookie; a listagem inclui dados de receita e requer revisao por dominio/ownership. Conversoes/atribuicao financeira nao foram reavaliadas nesta onda.

## SemÃƒÂ¢ntica de autenticaÃƒÂ§ÃƒÂ£o e escopo

- A regra geral `401` significa ator ausente; `403` significa ator autenticado sem papel/permissÃƒÂ£o. Recursos individualmente fora do escopo podem responder `404` quando a existÃƒÂªncia do ID deve ser ocultada.
- A classificaÃƒÂ§ÃƒÂ£o acima ÃƒÂ© parcial: uma rota marcada `authenticated` pode possuir projeÃƒÂ§ÃƒÂµes por papel e nÃƒÂ£o implica que todos os papÃƒÂ©is autenticados vejam os mesmos dados.
- `GET /api/tickets` sem ator responde `401`; papel e titularidade filtram os resultados. PaginaÃƒÂ§ÃƒÂ£o e limites de mensagens continuam adiados porque exigem desenho no store/adapters.
- Mutacoes cookie-auth de sessao/conta, termos, tickets, campanhas, obras, catalogo, producao e operacoes administrativas de cadastro/integracao validam `Origin` same-origin e, quando presente, `Sec-Fetch-Site: same-origin`; falha retorna `403 csrf_rejected`. Login e cadastro tambem exigem `Origin`.
- `POST /api/affiliate/links/:id/activate` e `/pause` tambem validam origem para sessao por cookie (`403 csrf_rejected`); apenas a fronteira de transporte foi alterada, sem revisar atribuicao/conversao.
- As mutacoes `POST /api/auth/elevations`, `POST /api/auth/elevations/:id/approve|reject` e `POST /api/admin/impact-reviews/:id/approve|reject` tambem verificam origem no handler; limites de corpo e de justificativa estao em `API_CONTRACTS.md`. Essas rotas podem afetar decisoes financeiras: apenas a fronteira de transporte foi conferida nesta classificacao, sem reabrir regras nem persistencia.
- Permanecem fora desta revisao orders/checkout, payout/refund/chargeback e logica de mutacoes de afiliado ligada a atribuicao/conversao. Ativar/pausar link recebeu apenas guarda de transporte; transicoes, ownership, auditoria e atribuicao permanecem inalterados. A leitura de ops-alerts e mista; `PATCH /api/admin/ops-alerts/:id` recebeu somente verificacao de origem, mantendo workflow/log, autorizacao e persistencia inalterados. `/api/production-jobs/:id/ship` recebeu somente verificacao de origem; logica de pedido/comissao permanece inalterada.
- A verificacao de `request.url` contra `Origin` depende do host/origem preservado pelo proxy e ainda precisa de prova em runtime no hosting; clientes cookie-auth sem `Origin` nao foram identificados nos consumidores locais.

## Complemento de inventÃƒÂ¡rio Ã¢â‚¬â€ famÃƒÂ­lias anteriormente omitidas

Conferido nos Route Handlers e guards atuais em 2026-10-30; detalhes de contrato permanecem em `docs/API_CONTRACTS.md`.

- **ProduÃƒÂ§ÃƒÂ£o:** `GET/POST /api/production-jobs`, `GET /api/production-jobs/:id`, `POST /api/production-jobs/:id/start`, `POST /api/production-jobs/:id/ship` e `GET /api/production-jobs/by-order/:orderId` exigem ator e workspace de produÃƒÂ§ÃƒÂ£o. `production_operator` e `platform_admin` tÃƒÂªm escopo operacional; `supplier` ÃƒÂ© limitado a pedidos prÃƒÂ³prios elegÃƒÂ­veis, e pedidos multi-supplier sÃƒÂ£o negados. Esta classificaÃƒÂ§ÃƒÂ£o nÃƒÂ£o valida pedido, persistÃƒÂªncia, comissÃƒÂ£o ou pagamento.
- **RevisÃƒÂµes de impacto:** `GET /api/admin/impact-reviews` e `GET /api/admin/impact-reviews/notifications` exigem ator com permissÃƒÂ£o de leitura; escopos por domÃƒÂ­nio sÃƒÂ£o `platform_admin` (todos), `finance_admin` (`payout_finance`) e `curator` (`supplier_catalog`, `campaign_growth`). Suporte e demais papÃƒÂ©is recebem `403`. A rota de notificaÃƒÂ§ÃƒÂµes aceita `limit` e retorna projeÃƒÂ§ÃƒÂ£o allowlist; ambas as respostas de sucesso sÃƒÂ£o `private, no-store`.
- As decisoes `POST /api/admin/impact-reviews/:id/approve|reject` existem no contrato, mas nao sao resumidas nesta classificacao parcial: a familia pode incluir dominios financeiros reservados. Consultar o contrato especifico; nao inferir permissoes apenas do prefixo `/api/admin/*`.
- **ElevaÃƒÂ§ÃƒÂ£o de privilÃƒÂ©gio Ã¢â‚¬â€ classificaÃƒÂ§ÃƒÂ£o da fronteira, sem reabrir regras financeiras:** `GET/POST /api/auth/elevations` exige ator autenticado; a leitura ÃƒÂ© do prÃƒÂ³prio ator e mutaÃƒÂ§ÃƒÂµes de alto risco seguem guard especÃƒÂ­fico. `POST /api/auth/elevations/:id/approve` e `/reject`, alÃƒÂ©m de `GET /api/admin/elevations`, exigem `finance_admin` ou `platform_admin`. Corpo/origem/cache sÃƒÂ£o detalhados no contrato; regras de risco e impactos financeiros permanecem na fase reservada.

As linhas anteriores deste arquivo continuam registrando que classificaÃƒÂ§ÃƒÂ£o de acesso nÃƒÂ£o substitui teste funcional nem verificaÃƒÂ§ÃƒÂ£o dos domÃƒÂ­nios reservados.

Complemento de 2026-11-11: `GET /api/production-jobs/eligible-orders` exige `production_operator` ou `platform_admin` e projeta somente `orderId`, `createdAt` e `itemCount` de pedidos prontos para criacao de fila. `supplier` permanece na carteira propria. O POST existente continua a autoridade de elegibilidade e escopo; banco e pagamentos nao foram validados por esta classificacao.
