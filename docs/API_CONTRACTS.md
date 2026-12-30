# API Contracts

## Visual local · V2.14.3
GET `/api/experimental/visual/status` só no perfil visual de desenvolvimento em 127.0.0.1:3311, sem parâmetros ou cache. Retorna 200 com `profile`, `sha` e `offer` (active, expired ou missing) após leitura do produto publicado. Falha de catálogo ou disponibilidade retorna 503 sanitizado. Fora do perfil a rota fica indisponível. A sessão visual usa `ruah_visual_session` e não habilita termos ou pedidos.

## 03B · Superfície experimental local

Somente em desenvolvimento isolado na origem `http://127.0.0.1:3311`, com JSON e sem cache. [Sessão](../app/api/experimental/session/route.ts) em `/api/experimental/session`. GET consulta a identidade fictícia. POST recebe apenas `code`. Com `x-k-intent: reserve` confere o destino sem autenticar. O resgate instala cookie HttpOnly exclusivo. DELETE revoga. Resposta com `owner` e `expiresAt` em milissegundos ou ambos nulos. GET e POST bem-sucedidos incluem o relógio do servidor em `x-k-now` (ms). Sem papel da aplicação comum.

[POST /api/experimental/cart/quote](../app/api/experimental/cart/quote/route.ts) recebe `intentions` com variante, SKU e quantidade, prova anterior opcional e flags de revisão e confirmação. Retorna 200 com `ready`, `changed` ou `refused`. Valores em centavos, prazo em dias e validade ISO. A resposta inclui `serverNowMs`, `identities` de catálogo e `capacity` compartilhada quando válida. Recusa sem totais. Entradas inválidas, código recusado, origem incorreta, perfil ausente, excesso de bytes, formato incorreto ou falha de dependência geram respectivamente 400, 401, 403, 404, 413, 415 ou 503 conforme a rota. Ver [jornada](almanaque/08-JORNADAS-E-CONTRATOS.md).

## PersistÃƒÂªncia e migraÃƒÂ§ÃƒÂµes

As migraÃƒÂ§ÃƒÂµes MySQL sÃƒÂ£o internas ÃƒÂ  operaÃƒÂ§ÃƒÂ£o e nÃƒÂ£o alteram payloads, status HTTP ou semÃƒÂ¢ntica dos endpoints. O contrato pÃƒÂºblico permanece congelado; qualquer mudanÃƒÂ§a de resposta exige revisÃƒÂ£o prÃƒÂ³pria neste documento e prova de compatibilidade.

Data de revisao global: 2026-05-19
Revisao parcial: 2026-10-30 Ã¢â‚¬â€ auth/session, auth/register, auth/registration/me, terms/accept, politica de ambiente de sessao, mutacoes de Impact Review e POST auth/elevations.

Este documento define os contratos mÃƒÆ’Ã‚Â­nimos de API para os fluxos crÃƒÆ’Ã‚Â­ticos do MVP.

`docs/STATE_MACHINES.md` ÃƒÆ’Ã‚Â© a fonte normativa ÃƒÆ’Ã‚Âºnica para estados, transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Âµes, bloqueios e eventos de auditoria.

Este documento nÃƒÆ’Ã‚Â£o deve recriar mÃƒÆ’Ã‚Â¡quinas de estado. Cada endpoint deve apenas referenciar:
- machine;
- transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o permitida;
- evento emitido;
- regras de idempotÃƒÆ’Ã‚Âªncia, auditoria e reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o.

## Regras globais obrigatorias
- `401`: nÃƒÆ’Ã‚Â£o autenticado.
- `403`: autenticado sem permissÃƒÆ’Ã‚Â£o.
- `409`: transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o invÃƒÆ’Ã‚Â¡lida ou conflito de estado (`invalid_transition`).
- Endpoints financeiros manuais exigem `reason`.
- Webhooks exigem assinatura e idempotÃƒÆ’Ã‚Âªncia por identificador ÃƒÆ’Ã‚Âºnico do evento.
- Toda transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o crÃƒÆ’Ã‚Â­tica gera `AuditLog`.

## Protecao de origem para mutacoes

- As mutacoes cookie-authenticated de sessao/conta, termos, tickets, campanhas, obras, catalogo, producao, revisoes de impacto e operacoes administrativas de cadastro/integracao exigem `Origin` igual a origem da requisicao; se `Sec-Fetch-Site` estiver presente, deve ser `same-origin`.
- `POST /api/auth/login` e `POST /api/auth/register` tambem exigem `Origin` same-origin, mesmo sem cookie preexistente.
- `POST /api/affiliate/links` e `POST /api/affiliate/links/:id/{activate,pause}` tambem usam essa guarda quando autenticadas por cookie; a falha retorna `403 csrf_rejected`. A guarda nao altera papel, ownership, transicao nem atribuicao.
- Falha na verificacao retorna `403 csrf_rejected`. A verificacao nao altera a autorizacao de papel/ownership nem se aplica a metodos de leitura.
- Rotas financeiras/mistas congeladas, incluindo checkout, pedidos, comissoes, pagamentos, payout/refund/chargeback e a leitura de ops-alerts, permanecem fora desta revisao. No dominio de afiliados, `POST /api/affiliate/links` e `POST /api/affiliate/links/:id/activate|pause` recebem guarda de transporte; logica de atribuicao/conversao, metricas, comissoes e persistencia permanecem fora do escopo. `PATCH /api/admin/ops-alerts/:id` recebeu somente a guarda de origem (`403 csrf_rejected` para falha em sessao cookie); a logica mista de workflow/log permanece inalterada. Os endpoints `POST /api/auth/elevations` e `POST /api/auth/elevations/:id/{approve,reject}` receberam guards de origem e limites de corpo; as regras de risco, permissao e persistencia da elevacao nao foram alteradas. Webhooks nao foram modificados; verificar assinatura por endpoint na fase financeira.
- `POST /api/production-jobs/:id/ship` recebe somente esta guarda de origem; sua sequencia operacional e conciliacao de comissao nao foram alteradas.
- A origem externa efetivamente vista por Route Handlers atras do proxy/hosting ainda requer validacao em runtime; comportamento de clientes nao-browser com cookie sem `Origin` nao foi validado.

### `POST /api/auth/elevations`

- Exige ator autenticado; mutacoes com cookie de sessao exigem `Origin` same-origin e, quando presente, `Sec-Fetch-Site: same-origin` (`403 csrf_rejected`). Atores via header em dev/QA sem cookie mantem o comportamento existente.
- Corpo JSON limitado a 16 KiB (`413 payload_too_large`). JSON malformado ou campos obrigatorios ausentes, nao-string ou vazios apos `trim` retornam `422 validation_error`.
- Mantem a autorizacao existente para acoes de alto risco (`403 forbidden`) e os retornos de sucesso `202` (solicitada) ou `201` (aprovada automaticamente). Duracao continua limitada a 5Ã¢â‚¬â€œ120 minutos.

### `POST /api/auth/elevations/:id/approve` e `/reject`

- Mutacoes com cookie de sessao exigem origem same-origin; sem cookie, o modo de ator por header em dev/QA permanece compativel (`403 csrf_rejected` quando a origem do cookie falha).
- Corpo JSON limitado a 16 KiB (`413 payload_too_large`); `rationale` obrigatoria, nao vazia apos `trim` e limitada a 4.000 caracteres (`422 validation_error`).
- Mantem a autorizacao de `finance_admin`/`platform_admin`, transicoes existentes e resposta `409 invalid_transition`; decisoes concluÃƒÂ­das retornam `200`, ator ausente `401` e sem permissao `403 forbidden`.

### `GET /api/auth/elevations` e `GET /api/admin/elevations`

- As duas respostas de sucesso usam `Cache-Control: private, no-store`, pois incluem escopo, justificativas e estado de elevacoes de privilegio.
- A rota `/api/auth/elevations` lista somente registros do ator autenticado; `/api/admin/elevations` exige `finance_admin` ou `platform_admin` e retorna a fila operacional.

## Campos mÃƒÆ’Ã‚Â­nimos de AuditLog (quando obrigatÃƒÆ’Ã‚Â³rio)
- `actor_id`
- `actor_role`
- `action`
- `entity_type`
- `entity_id`
- `previous_status`
- `new_status`
- `reason`
- `created_at`

---

## Autenticacao e sessao

PolÃƒÂ­tica comum: os cookies de sessÃƒÂ£o usam `Secure` em runtimes production-like e em `VERCEL_ENV=preview`; Preview exige `AUTH_SESSION_SECRET`.

### POST /api/auth/login

- Objetivo: autenticar uma identidade existente e emitir o cookie `ruah_session`.
- Payload: `{ "email": "string", "password": "string" }`.
- `email` deve ter formato vÃƒÂ¡lido e de 4 a 254 caracteres apÃƒÂ³s `trim`; espaÃƒÂ§os externos sÃƒÂ£o removidos antes da autenticaÃƒÂ§ÃƒÂ£o. `password` aceita de 4 a 1024 caracteres, preservando contas legadas cujo mÃƒÂ­nimo pode ser inferior ao cadastro novo.
- Sucesso: `{ "ok": true, "session": AuthSession }` e cookie HTTP-only com validade de 7 dias; o token assinado tambem inclui emissao e expiracao verificadas no servidor.
- A resposta de sucesso envia `Cache-Control: private, no-store` por incluir dados da sessÃƒÂ£o autenticada.
- Erros: `413 payload_too_large` acima de 16 KiB, `422 validation_error`, `401 invalid_credentials`, `503 auth_persistence_unavailable`.
- Fonte de identidade: `lib/user-identity-store.ts`; MySQL quando `PAYMENT_PERSISTENCE=mysql`.

### POST /api/auth/register

- Objetivo: criar identidade e registro de persona; quando `termsAccepted=true`, registrar o aceite especÃƒÂ­fico da persona somente se o instrumento correspondente estiver publicado; e emitir `ruah_session`. A flag geral de cadastro continua no metadata mesmo quando nÃƒÂ£o hÃƒÂ¡ instrumento publicado.
- Payload obrigatÃƒÂ³rio: `{ "persona": "ALMA|FAROL|SOPRO", "fullName": "string", "email": "string", "password": "string", "termsAccepted": boolean, "draft": object }`. `draft` deve ser objeto JSON, nÃƒÂ£o array; os campos seguem a allowlist global do formulÃƒÂ¡rio atual descrita abaixo.
- Limites: corpo atÃƒÂ© 16 KiB; `fullName` de 3 a 200 caracteres; `email` vÃƒÂ¡lido atÃƒÂ© 254 caracteres; `password` de 6 a 1024 caracteres; `termsAccepted` ÃƒÂ© boolean obrigatÃƒÂ³rio (`false` ÃƒÂ© aceito); `draft` ÃƒÂ© objeto JSON, nÃƒÂ£o array.
- O objeto de topo e `draft` usam allowlists; `draft` aceita somente os campos textuais `fullName`, `email`, `phone`, `cpf`, `interest`, `institutionName`, `cnpj`, `communitySize`, `leaderName`, `whatsapp`, `artisticName`, `creativeEmail`, `portfolioUrl` e `manifesto`, alÃƒÂ©m de `termsAccepted` booleano. Chave desconhecida ou tipo invÃƒÂ¡lido retorna `422 validation_error`; senha e metadados administrativos nÃƒÂ£o pertencem ao rascunho. Para a persona atual, e-mails devem ser vÃƒÂ¡lidos e ter atÃƒÂ© 254 caracteres; telefone/WhatsApp aceitam 10Ã¢â‚¬â€œ11 dÃƒÂ­gitos; CPF aceita 11 dÃƒÂ­gitos e CNPJ, quando preenchido, 14 dÃƒÂ­gitos. CPF/CNPJ nÃƒÂ£o tÃƒÂªm validaÃƒÂ§ÃƒÂ£o de checksum ou titularidade. PortfÃƒÂ³lio, quando preenchido, exige URL HTTP(S), hostname e ausÃƒÂªncia de credenciais embutidas. Valores vazios continuam vÃƒÂ¡lidos para permitir cadastro incompleto. Valores brutos de `draft.email` e `creativeEmail` aceitam ate 254 caracteres, `phone` e `whatsapp` ate 15, `cpf` ate 14 e `cnpj` ate 18, em qualquer persona; excesso retorna `422 validation_error`. Os limites correspondem aos formatos emitidos pelo formulario. O teto total permanece 16 KiB; limites para os demais textos e enums de `interest`/`communitySize` permanecem pendentes. O `metadata.termsAccepted` armazenado ÃƒÂ© canonicalizado pelo booleano de topo.
- Personas: `ALMA` Ã¢â€ â€™ `customer`; `FAROL` Ã¢â€ â€™ `community_manager`; `SOPRO` Ã¢â€ â€™ `artist`. Completude ÃƒÂ© calculada pela matriz aplicÃƒÂ¡vel ao papel; status retornado ÃƒÂ© `active` ou `incomplete` e `matrix.missingFields` enumera o que falta.
- Sucesso `201`: `{ "ok": true, "status": RegistrationStatus, "session": AuthSession, "matrix": { "complete": boolean, "missingFields": string[] } }`.
- A resposta de sucesso envia `Cache-Control: private, no-store` por incluir dados da sessÃƒÂ£o autenticada.
- Emite cookie `ruah_session` HTTP-only, `SameSite=Lax`, path `/` e validade de 7 dias.
- Erros: `413 payload_too_large` acima de 16 KiB, `422 validation_error` (payload invÃƒÂ¡lido; `invalid_role` ÃƒÂ© uma guarda defensiva), `409 email_already_exists`, `503 auth_persistence_unavailable`.
- A senha ÃƒÂ© persistida somente como hash `scrypt`; fixtures demo nÃƒÂ£o sÃƒÂ£o vÃƒÂ¡lidas como persistÃƒÂªncia de produÃƒÂ§ÃƒÂ£o.

### GET/DELETE /api/auth/session

- As respostas GET enviam `Cache-Control: private, no-store` para impedir armazenamento da sessÃƒÂ£o no navegador ou em caches compartilhados.

- `GET` lÃƒÂª o cookie assinado e valida assinatura e expiracao. Com sessao valida, responde `{ "ok": true, "authenticated": true, "session": AuthSession, "expiresInSeconds": number }`; `expiresInSeconds` informa o tempo restante no relogio do servidor para o cliente agendar revalidacao. Sem sessao valida, responde `{ "ok": true, "authenticated": false, "session": null }`. Tokens legados sem claims temporais sao rejeitados e exigem novo login.
- `DELETE` responde `{ "ok": true }` e remove o cookie `ruah_session` do navegador.
- O token continua sendo o contrato de sessÃƒÂ£o; ownership e RBAC sÃƒÂ£o decididos no servidor a partir do ator autenticado.
- O cookie usa `Secure` sempre que o servidor classifica o runtime como production-like (NODE_ENV, marcadores de deploy/staging ou URL HTTPS publica), igual ao critÃƒÂ©rio de segredo e RBAC.

### PATCH /api/auth/session/active-role

- Exige token assinado valido e papel solicitado dentro do `roles` assinado; entrada fora do escopo retorna `403`.
- Em runtime production-like, trocar do papel atual e bloqueado (`403 role_switch_disabled_in_production`); papel primario nao pode ser expandido pelo cliente.
- Sessao renovada preserva `issuedAt`/`expiresAt`; cookie usa `Secure` no mesmo criterio production-like.
- Respostas de sucesso com `session` enviam `Cache-Control: private, no-store`, tanto quando o papel jÃƒÂ¡ estava ativo como quando foi alterado.

### GET/PATCH /api/auth/registration/me

- As respostas GET enviam `Cache-Control: private, no-store`; o cadastro pode conter dados pessoais e nÃƒÂ£o deve ser armazenado por caches.

O GET devolve somente campos conhecidos do rascunho de cadastro com tipos primitivos esperados; metadata arbitrario enviado pelo cliente e campos de senha sao excluidos.

- `GET` responde `200`; sem sessÃƒÂ£o retorna `{ "ok": true, "authenticated": false, "registration": null }`; com sessÃƒÂ£o retorna `authenticated: true` e o registro associado ou `null`. A projeÃƒÂ§ÃƒÂ£o inclui `registrationId`, `role`, `persona`, `status`, `fullName`, `email`, `metadata`, `createdAt` e `updatedAt`; `metadata` sÃƒÂ³ expÃƒÂµe `fullName`, `email`, `phone`, `cpf`, `interest`, `institutionName`, `cnpj`, `communitySize`, `leaderName`, `whatsapp`, `artisticName`, `creativeEmail`, `portfolioUrl`, `manifesto` e `termsAccepted`, se presentes com tipos permitidos.
- `PATCH` exige sessao valida e `activeRole` compativel com `persona` (`ALMA`, `FAROL` ou `SOPRO`). Payload exige `persona`, `fullName` de 3 a 200 caracteres, email valido ate 254 caracteres, `termsAccepted` boolean e `draft` como objeto JSON; nao exige nem usa senha e o cliente atualizado deve omiti-la. A sessao autenticada comprova que a credencial ja existe.
- O payload de topo e `draft` usam allowlists; `draft` usa os 14 campos textuais globais e `termsAccepted` booleano, pois o cliente envia chaves de todas as personas no mesmo payload. Chave desconhecida ou tipo invÃƒÂ¡lido retorna `422 validation_error`; senha, campos de histÃƒÂ³rico administrativo e `password` no topo sÃƒÂ£o rejeitados. Formatos da persona atual seguem as regras de POST acima; campos vazios permanecem aceitos para perfis incompletos. `metadata.termsAccepted` segue o booleano de topo.
- Sucesso `200`: `{ "ok": true, "registration": { "registrationId", "role", "persona", "status", "updatedAt" } }`.
- O `email` deve ser igual ao e-mail canonico da sessao autenticada; tentar altera-lo neste endpoint responde `409 email_change_requires_verification`. A troca de identidade exige fluxo separado com verificacao. Senha permanece exclusiva do cadastro inicial/login e nao e alterada por este PATCH.
- Se `termsAccepted` for true, registra o aceite da versÃƒÂ£o corrente quando o instrumento da persona estiver publicado e ainda nÃƒÂ£o houver aceite. Atualmente, `artist_base` nÃƒÂ£o estÃƒÂ¡ publicado: para `SOPRO`, a flag geral nÃƒÂ£o cria aceite especÃƒÂ­fico de artista nem libera as aÃƒÂ§ÃƒÂµes que exigem esse termo.
- Erros observados: `401 unauthorized`, `413 payload_too_large` acima de 16 KiB, `422 validation_error`, `403 forbidden_role_context`, `409 email_change_requires_verification`.
- A semantica de contato deve continuar separada da identidade de login; mudanca do e-mail de login exige fluxo proprio verificado.

---

## POST /api/orders

- While `PRODUCT_PURCHASE_READINESS.canPurchase` is false, authenticated customer requests return `409 purchase_temporarily_unavailable` with `detail=sku_mapping_unavailable` before reading the body or resolving catalog items. This is a server-side gate; the UI gate alone is not authoritative.

### Objetivo
Criar pedido a partir do checkout e iniciar ciclo do `order`.

### Roles autorizados
- `customer`
- `support_agent` (execuÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o assistida)
- `platform_admin`

### Machine consumida
- Machine: `order`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `draft -> placed`

### Payload
```json
{
  "items": [
    {
      "catalogItemId": "string",
      "variantId": "string",
      "quantity": 1
    }
  ],
  "customer": {
    "name": "string",
    "email": "string"
  },
  "shippingAddress": {
    "cep": "string",
    "street": "string",
    "number": "string",
    "city": "string",
    "state": "string"
  }
}
```

### Resposta de sucesso
```json
{
  "orderId": "string",
  "status": "placed"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado inicial invÃƒÆ’Ã‚Â¡lido |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `order.placed`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- Recomendado header `x-idempotency-key` para evitar duplicaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o de pedido em retry.

### ObservaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Âµes
- NÃƒÆ’Ã‚Â£o confirmar produÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o neste endpoint.

---

## GET /api/orders

### Autorizacao e escopo
- `platform_admin`: pode consultar todos os pedidos.
- `customer`: consulta somente os pedidos do proprio ator.
- `supplier`: consulta pedidos associados e recebe somente suas linhas; endereco, identidade do cliente, totais do pedido e dados de pagamento nao sao incluidos.
- `support_agent` deve usar o contexto de atendimento; `finance_admin` deve usar os endpoints do domÃƒÂ­nio financeiro. Ambos recebem `403` nesta lista operacional.
- Ator ausente recebe `401`.

### Resposta
Clientes e `platform_admin` recebem pedidos completos visiveis com status operacional, envio e pagamento. Fornecedores recebem orderId, createdAt e linhas proprias limitadas a identificadores, descricoes do produto/variante e quantidade. Status do pedido/producao/envio so e incluido quando todos os itens pertencem ao fornecedor; em pedidos compartilhados, os tres campos sao `null`. Nao ha consulta de status de pagamento para esse papel.
Para fornecedor, `hasSingleSupplierOwnership` indica elegibilidade de operacao sem revelar identificadores de outros fornecedores.
Nas respostas de lista e detalhe, o estado de envio `created` e normalizado para `shipped`.

---

## GET /api/orders/:id/status

- As respostas de sucesso para fornecedor, cliente e `platform_admin` enviam `Cache-Control: private, no-store`.

### Objetivo
Retornar a projecao operacional do pedido visivel ao ator autenticado.

### Papeis e escopo atuais (verificados no codigo)
- customer: somente pedidos proprios
- support_agent: sem acesso; deve usar contexto de atendimento
- supplier: pedidos associados; resposta limitada as linhas proprias, sem preco, pagamento ou timeline
- platform_admin: todos os pedidos
- production_operator e finance_admin nao sao autorizados pelo handler atual.

### Requisicao
Sem corpo. Exige ator autenticado (401); responde 404 para pedido inexistente e 403 para papel/escopo negado. Cliente e platform_admin recebem status do pedido/pagamento/producao, itens, resumo de envio e timeline. Fornecedor recebe somente linhas proprias sem precos e dados descritivos de produto/variante; os estados agregados do pedido/producao/envio so sao incluidos quando todos os itens pertencem ao fornecedor, e os tres campos sao `null` em pedidos compartilhados. A resposta inclui `hasSingleSupplierOwnership`.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator ausente |
| 403 | forbidden | papel ou escopo do pedido negado |
| 404 | not_found | pedido nao existe |

### Auditoria
Este handler GET nao grava audit log.
---


## GET /api/shipments/:orderId

- Respostas de sucesso enviam `Cache-Control: private, no-store`; o rastreio ÃƒÂ© restrito ao cliente, fornecedor autorizado ou administraÃƒÂ§ÃƒÂ£o.

### Objetivo
Return shipment tracking for an order, or a null shipment while none exists.

### Papeis e escopo atuais (verificados no codigo)
- customer: somente pedidos proprios
- support_agent: sem acesso; deve usar contexto de atendimento
- supplier: somente pedidos com ownership de fornecedor univoco; pedidos multissupplier recebem `403` nesta leitura de tracking
- platform_admin: todos os pedidos
- production_operator nao e autorizado pelo handler atual.

### Requisicao
Sem corpo. Exige ator autenticado (`401`); responde `404` para pedido inexistente e `403` para papel/escopo negado. Retorna `ok`, `orderId` e shipment nulo ou, quando existe, `trackingCode`, `carrier` e `createdAt`; o registro interno completo nao e devolvido.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator ausente |
| 403 | forbidden | papel ou escopo do pedido negado |
| 404 | not_found | pedido nao existe |
---

## POST /api/orders/:id/cancel

### Objetivo
Cancelar pedido conforme regras operacionais.

### Roles autorizados
- `customer` (somente em `placed`)
- `support_agent`
- `platform_admin`

### Machine consumida
- Machine: `order`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `placed -> cancelled`, `paid -> cancelled` (somente administrativo)

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "orderId": "string",
  "status": "cancelled"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o para estado atual |
| 409 | `invalid_transition` | transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o nÃƒÆ’Ã‚Â£o permitida |
| 422 | `validation_error` | `reason` ausente quando exigido |

### Evento emitido
- `order.cancelled`

### AuditoriaLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- RequisiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Âµes repetidas para pedido jÃƒÆ’Ã‚Â¡ cancelado devem responder sucesso controlado (`already_cancelled`).

### ObservaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Âµes
- Proibido: `delivered -> cancelled`, `closed -> cancelled`.

---

## POST /api/payments/checkout

### Objetivo
Iniciar pagamento do pedido e abrir ciclo da machine `payment`.

### Roles autorizados
- `customer`
- `support_agent` (execuÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o assistida)
- `platform_admin`

### Machine consumida
- Machine: `payment`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `created -> processing`

### Payload
```json
{
  "orderId": "string",
  "method": "card",
  "provider": "stripe"
}
```

`amount`, `currency` e `items` nÃƒÂ£o fazem parte da autoridade de entrada deste endpoint. Se enviados por clientes legados, sÃƒÂ£o ignorados; o backend deriva valor, moeda e itens do pedido persistido antes de chamar o provider.

### Regra de autoridade financeira

O valor cobrado deve ser exatamente `order.totalAmount`; nenhum valor enviado pelo cliente pode substituir o snapshot do pedido.

### Resposta de sucesso
```json
{
  "paymentId": "string",
  "providerReference": "string",
  "status": "processing"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | pagamento jÃƒÆ’Ã‚Â¡ iniciado sem regra de retry |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `payment.checkout_started`

### AuditoriaLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- Header obrigatÃƒÆ’Ã‚Â³rio: `x-idempotency-key`.
- Reenvio com mesma chave nÃƒÆ’Ã‚Â£o pode criar nova cobranÃƒÆ’Ã‚Â§a.

---

## GET /api/payments/:id/status

### Objetivo
Consultar status de pagamento por `paymentId`.

### Roles autorizados
- `customer` (escopo prÃƒÆ’Ã‚Â³prio)
- `support_agent`
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `payment`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: consulta (sem transiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o)

### Payload
Sem body.

### Resposta de sucesso
```json
{
  "paymentId": "string",
  "status": "approved"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | sem escopo de leitura |
| 404 | `not_found` | pagamento inexistente |

### Evento emitido
- `payment.status_viewed` (opcional)

### AuditoriaLog
ObrigatÃƒÆ’Ã‚Â³rio: nÃƒÆ’Ã‚Â£o

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
NÃƒÆ’Ã‚Â£o aplicÃƒÆ’Ã‚Â¡vel.

---

## POST /api/payments/webhook

### Objetivo
Receber eventos do gateway e reconciliar estados de `payment` e reflexo em `order`.

### Roles autorizados
- endpoint tÃƒÆ’Ã‚Â©cnico (provedor/gateway)

### Machine consumida
- Machine: `payment` (principal), com reflexo em `order`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `processing -> approved|failed`, `approved -> refunded|partially_refunded|chargeback`

### Payload
```json
{
  "eventId": "string",
  "providerReference": "string",
  "status": "approved"
}
```

### Resposta de sucesso
```json
{
  "received": true,
  "processed": true
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | assinatura ausente/invÃƒÆ’Ã‚Â¡lida |
| 409 | `duplicate_event` | evento jÃƒÆ’Ã‚Â¡ processado |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `payment.approved`
- `payment.failed`
- `payment.refunded`
- `chargeback.received`

### AuditoriaLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- Headers obrigatÃƒÆ’Ã‚Â³rios: `x-signature` e identificador ÃƒÆ’Ã‚Âºnico (`x-idempotency-key` ou `eventId`).
- Evento duplicado deve retornar sucesso controlado (`already_processed`) sem novo efeito financeiro.

---

## POST /api/production-jobs

Todas as rotas operacionais de `/api/production-jobs` exigem ator autenticado e aplicam papel e escopo do pedido em qualquer modo de RBAC. A desativacao de RBAC nao libera leitura ou mutacao para outros papeis.

- Respostas de sucesso (201 criado ou 200 reutilizado) enviam `Cache-Control: private, no-store`.

### Objetivo
Criar ou reutilizar job queued para pedido com status paid.

### Papeis e escopo atuais (verificados no codigo)
- production_operator: todos os pedidos
- platform_admin: todos os pedidos
- supplier: somente pedidos cujos itens pertencem a um unico supplierId igual ao ator; pedidos multi-supplier sao negados

O handler exige ator autenticado e workspace de producao. A criacao manual esta disponivel na tela administrativa de pedidos, na carteira do fornecedor para pedido `paid` exclusivamente seu e na fila do operador, que recebe uma selecao operacional minima de pedidos elegiveis. O servidor confirma a elegibilidade e reutiliza job existente. Automatizar a criacao depende da fase de outbox/pagamentos.

### Requisicao
Payload: { "orderId": "string" }.

### Sucesso
Retorna { ok, job, created }. HTTP 201 quando cria; HTTP 200 quando reutiliza job existente. O contexto operacional nÃƒÂ£o ÃƒÂ© incluÃƒÂ­do nesta resposta; consultas autorizadas de detalhe mantÃƒÂªm o contrato de contexto de produÃƒÂ§ÃƒÂ£o.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator nao autenticado |
| 403 | forbidden | ator sem role ou escopo de pedido necessario |
| 404 | not_found | pedido nao existe |
| 409 | invalid_transition | status do pedido nao e paid |
| 413 | payload_too_large | corpo JSON excede 16 KiB |
| 422 | validation_error | orderId invalido |

### Auditoria
O audit log production.created e gravado somente quando um novo job e criado.
---

## GET /api/production-jobs/eligible-orders

- Exige ator autenticado; somente `production_operator` e `platform_admin` podem consultar. `supplier` usa sua carteira propria.
- Retorna `401 unauthorized` sem ator e `403 forbidden` para os demais papeis, antes de ler pedidos.
- Retorna `200 { ok: true, orders: [{ orderId, createdAt, itemCount }] }` com `Cache-Control: private, no-store`. Inclui apenas pedidos em estado `paid` sem job associado. Nao inclui cliente, endereco, valores ou status de pagamento.
- A listagem e indicativa: `POST /api/production-jobs` revalida papel, escopo e estado e pode retornar `409` caso o pedido mude entre consulta e criacao. A consulta atual percorre pedidos sem paginacao; escala/paginacao dependem da fase de persistencia.

---

## GET /api/production-jobs

- Respostas de sucesso enviam `Cache-Control: private, no-store`; a lista ÃƒÂ© filtrada pelo escopo operacional do ator.

### Objetivo
Listar jobs visiveis ao ator, filtrados pelo escopo de pedido.

### Papeis atuais
- production_operator
- supplier (somente jobs de pedidos cujos itens pertencem a um unico supplierId igual ao ator; pedidos multi-supplier sao negados)
- platform_admin

support_agent nao e autorizado pelo guard atual do workspace.

### Requisicao e resposta
Sem corpo. Retorna { ok: true, jobs: [...] }.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator nao autenticado |
| 403 | forbidden | ator sem role de acesso a producao |
---

## GET /api/production-jobs/by-order/:orderId

- Respostas de sucesso enviam `Cache-Control: private, no-store`, inclusive quando nenhum job foi encontrado.

### Objetivo
Consultar job e contexto operacional por pedido.

### Papeis atuais
- production_operator e platform_admin: escopo global
- supplier: somente pedidos cujos itens pertencem a um unico supplierId igual ao ator; pedidos multi-supplier sao negados

### Resposta
Sem corpo. Retorna `{ ok, job, operationalContext, dispatch }`; quando nao existe job, retorna `{ ok: true, job: null }`. `operationalContext` inclui os itens e o endereco de entrega usado para fulfillment. `supplier` recebe essa resposta apenas para pedido com `supplierId` unico igual ao seu; pedidos multi-supplier sao negados. A exibicao do endereco ao fornecedor esta aprovada quando ele e responsavel por expedir diretamente ao cliente. `dispatch` e uma projecao `{ provider, status }`; payloads de requisicao/resposta do fornecedor nao sao expostos.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator ausente |
| 403 | forbidden | role ou escopo sem acesso |
| 404 | not_found | pedido inexistente |

---

## GET /api/production-jobs/:id

- Respostas de sucesso enviam `Cache-Control: private, no-store`; o contexto pode incluir endereÃƒÂ§o de entrega sob escopo de fulfillment autorizado.

### Objetivo
Ler job quando o ator pode acessar o workspace de producao e o pedido relacionado.

### Papeis atuais
- production_operator
- supplier (somente pedidos cujos itens pertencem a um unico supplierId igual ao ator; pedidos multi-supplier sao negados)
- platform_admin

support_agent nao e autorizado pelo guard atual do workspace.

### Requisicao e resposta
Sem corpo. Retorna `{ ok, job, operationalContext, dispatch }`. `operationalContext` inclui itens e endereco de entrega para fulfillment; `supplier` so recebe o contexto de pedido com `supplierId` unico igual ao seu. Pedidos multi-supplier sao negados. `dispatch` e uma projecao `{ provider, status }`; payloads de requisicao/resposta do fornecedor nao sao expostos.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator nao autenticado |
| 403 | forbidden | ator sem role ou escopo de pedido |
| 404 | not_found | job or related pedido nao existe |
---

## POST /api/production-jobs/:id/start

- Sucesso e erro 502 com resumo de despacho enviam `Cache-Control: private, no-store`.

### Objetivo
Despachar job queued ao fornecedor, depois atualizar job para in_progress e pedido para in_production.

### Papeis e escopo atuais
- production_operator: todos os pedidos
- platform_admin: todos os pedidos
- supplier: somente pedidos no escopo do fornecedor

### Requisicao
Este handler nao le corpo da requisicao.

### Pre-condicoes
O job precisa estar queued e o pedido paid. Falha bloqueante no despacho ao fornecedor impede as atualizacoes locais.

### Sucesso
Retorna `{ ok, job, order: { orderId, status }, dispatch: { provider, status } | null }`. A resposta de erro `502 supplier_dispatch_failed` tambem contem apenas o resumo do dispatch; payloads de pedido e do fornecedor nao sao retornados.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator nao autenticado |
| 403 | forbidden | ator sem role ou escopo de pedido |
| 404 | not_found or order_not_found | job, pedido ou destino de atualizacao ausente |
| 409 | invalid_transition | job nao esta queued ou pedido nao esta paid |
| 502 | supplier_dispatch_failed | falha bloqueante no despacho ao fornecedor |

Repetir a chamada depois de o job chegar a in_progress retorna 409; nao ha sucesso controlado para repeticao nesse estado.
---

## POST /api/production-jobs/:id/ship

- Sucesso normal e resposta idempotente `already_shipped` enviam `Cache-Control: private, no-store`.

### Objetivo
Marcar job in_progress como shipped, atualizar o pedido, criar/reutilizar envio e reconciliar disponibilidade de comissao.

### Papeis e escopo atuais
- production_operator: todos os pedidos
- platform_admin: todos os pedidos
- supplier: somente pedidos no escopo do fornecedor

### Requisicao
Payload JSON com limite de 16 KiB: { "trackingCode": "string", "carrier": "string" }. Ambos devem ser strings nao vazias apos trim; o handler nao aplica limite maximo por campo.

### Pre-condicoes
Job status is in_progress and status do pedido is in_production or paid. Se o job ja estiver shipped, o handler retorna HTTP 200 com status already_shipped, job e envio existente/reutilizado.

### Sucesso
Retorna `{ ok, job, shipment, order: { orderId, status } }`. O pedido completo, incluindo `customerId`, valores e detalhamento financeiro, nao e devolvido.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator nao autenticado |
| 403 | forbidden | ator sem role ou escopo de pedido |
| 404 | not_found or order_not_found | job, pedido ou destino de atualizacao ausente |
| 409 | invalid_transition | status do job/pedido incompativel |
| 413 | payload_too_large | corpo JSON acima de 16 KiB |
| 422 | validation_error | JSON malformado ou trackingCode/carrier ausente/invalido |
---

## POST /api/payouts

### Objetivo
Solicitar saque.

### Roles autorizados
- `artist`
- `community_manager`

### Machine consumida
- Machine: `payout`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `requested -> under_review` (triagem financeira subsequente)

### Payload
```json
{
  "amount": 100.5
}
```

### Resposta de sucesso
```json
{
  "payoutId": "string",
  "status": "requested"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | saldo/estado nÃƒÆ’Ã‚Â£o elegÃƒÆ’Ã‚Â­vel |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `payout.requested`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- RepetiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o da solicitaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o com mesma chave deve evitar duplicaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o.

---

## POST /api/payouts/:id/approve

### Objetivo
Aprovar saque apÃƒÆ’Ã‚Â³s anÃƒÆ’Ã‚Â¡lise financeira.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `payout`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `under_review -> approved`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "payoutId": "string",
  "status": "approved"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite aprovaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o |
| 422 | `validation_error` | `reason` ausente quando exigido |

### Evento emitido
- `payout.approved`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- AprovaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o repetida deve retornar sucesso controlado sem duplicar efeito.

---

## POST /api/payouts/:id/reject

### Objetivo
Rejeitar saque.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `payout`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `under_review -> rejected`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "payoutId": "string",
  "status": "rejected"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite rejeiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o |
| 422 | `validation_error` | `reason` ausente |

### Evento emitido
- `payout.rejected`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
NÃƒÆ’Ã‚Â£o aplicÃƒÆ’Ã‚Â¡vel alÃƒÆ’Ã‚Â©m de controle de repetiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o da mesma decisÃƒÆ’Ã‚Â£o.

---

## POST /api/payouts/:id/mark-paid

### Objetivo
Marcar saque como pago apÃƒÆ’Ã‚Â³s execuÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o financeira.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `payout`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `approved -> paid`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "payoutId": "string",
  "status": "paid"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite marcar pago |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `payout.paid`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- RepetiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o nÃƒÆ’Ã‚Â£o pode duplicar repasse.

---

## POST /api/refunds

### Objetivo
Solicitar estorno.

### Roles autorizados
- `customer`
- `support_agent`
- `finance_admin`

### Machine consumida
- Machine: `refund`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `requested -> under_review`

### Payload
```json
{
  "orderId": "string",
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "refundId": "string",
  "status": "requested"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `refund.requested`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- Duplicidade de solicitaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o para mesma ordem deve ser controlada por regra de negÃƒÆ’Ã‚Â³cio.

---

## POST /api/refunds/:id/approve

### Objetivo
Aprovar estorno.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `refund`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `under_review -> approved`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "refundId": "string",
  "status": "approved"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite aprovaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o |
| 422 | `validation_error` | `reason` ausente |

### Evento emitido
- `refund.approved`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- AprovaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o repetida nÃƒÆ’Ã‚Â£o pode duplicar efeito financeiro.

---

## POST /api/refunds/:id/reject

### Objetivo
Rejeitar estorno.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `refund`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `under_review -> rejected`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "refundId": "string",
  "status": "rejected"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite rejeiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o |
| 422 | `validation_error` | `reason` ausente |

### Evento emitido
- `refund.rejected`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
NÃƒÆ’Ã‚Â£o aplicÃƒÆ’Ã‚Â¡vel alÃƒÆ’Ã‚Â©m de controle de repetiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o.

---

## POST /api/chargebacks/webhook

### Objetivo
Receber chargeback externo e abrir/atualizar caso de contestaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o.

### Roles autorizados
- endpoint tÃƒÆ’Ã‚Â©cnico (provedor/gateway)

### Machine consumida
- Machine: `chargeback`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `received -> under_review` (ou atualizaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o de decisÃƒÆ’Ã‚Â£o conforme evento)

### Payload
```json
{
  "eventId": "string",
  "providerReference": "string",
  "status": "received"
}
```

### Resposta de sucesso
```json
{
  "received": true,
  "processed": true
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | assinatura ausente/invÃƒÆ’Ã‚Â¡lida |
| 409 | `duplicate_event` | evento jÃƒÆ’Ã‚Â¡ processado |
| 422 | `validation_error` | payload invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `chargeback.received`
- `chargeback.won`
- `chargeback.lost`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- Headers obrigatÃƒÆ’Ã‚Â³rios: `x-signature` e identificador ÃƒÆ’Ã‚Âºnico (`x-idempotency-key` ou `eventId`).
- Duplicado deve retornar sucesso controlado (`already_processed`) sem novo efeito.

---

## POST /api/chargebacks/:id/resolve

### Objetivo
Registrar resoluÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o administrativa final do chargeback.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `chargeback`
- TransiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o: `under_review -> contested|lost` e `won|lost -> settled` conforme decisÃƒÆ’Ã‚Â£o operacional

### Payload
```json
{
  "resolution": "contested",
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "chargebackId": "string",
  "status": "contested"
}
```

### Erros esperados
| CÃƒÆ’Ã‚Â³digo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | usuÃƒÆ’Ã‚Â¡rio nÃƒÆ’Ã‚Â£o autenticado |
| 403 | `forbidden` | role sem permissÃƒÆ’Ã‚Â£o |
| 409 | `invalid_transition` | estado nÃƒÆ’Ã‚Â£o permite resoluÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o solicitada |
| 422 | `validation_error` | `resolution`/`reason` invÃƒÆ’Ã‚Â¡lido |

### Evento emitido
- `chargeback.contested`
- `chargeback.settled`

### AuditLog
ObrigatÃƒÆ’Ã‚Â³rio: sim

### IdempotÃƒÆ’Ã‚Âªncia/reconciliaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o
- RepetiÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o da mesma resoluÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o nÃƒÆ’Ã‚Â£o pode duplicar impacto no ledger.


## GET /api/support/orders/:orderId/context

- Respostas de sucesso enviam `Cache-Control: private, no-store`; o contexto contÃƒÂ©m mensagens de tickets e dados operacionais do pedido.

### Objetivo
Fornecer ao suporte contexto de pedido, tickets e producao/envio, sem mutacao do pedido, da producao ou do envio. A resposta e uma projecao operacional minima: nao inclui dados de pagamento, auditoria, endereco de entrega ou dados pessoais do cliente.

### Roles autorizados
- `support_agent`
- `platform_admin`

### Machine consumida
- Machine: `order`, `production`, `shipment`, `ticket`
- Transicao: consulta (sem transicao)

### Payload
Sem body.

### Resposta de sucesso
Inclui status do pedido/producao, status e rastreio do envio, e mensagens dos tickets vinculados. `production` e `shipment` podem ser `null` quando ausentes. Identificadores internos de cliente e dados financeiros nao sao expostos.

```json
{
  "ok": true,
  "order": {
    "id": "string",
    "status": "placed"
  },
  "production": { "status": "queued" },
  "shipment": {
    "status": "shipped",
    "trackingCode": "string",
    "carrier": "string"
  },
  "tickets": [
    {
      "ticketId": "string",
      "subject": "string",
      "status": "open",
      "messages": [{ "at": "ISO_DATE", "actorRole": "customer", "message": "string" }]
    }
  ]
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | pedido inexistente |

### Evento emitido
- `support.context_viewed` (opcional)

Status de pagamento, identificadores pessoais de cliente, detalhes de revisao e dados de auditoria sao omitidos desta resposta.

### AuditLog
Obrigatorio: nao

### Idempotencia/reconciliacao
Nao aplicavel.

---

## GET /api/tickets

- Respostas de sucesso enviam `Cache-Control: private, no-store`; tickets sÃƒÂ£o filtrados pelo escopo de atendimento do ator.

### Objetivo
Listar tickets visiveis ao ator. Parametro de consulta opcional: orderId.

### Visibilidade atual
- customer: tickets proprios
- support_agent e platform_admin: todos os tickets no escopo consultado

### Requisicao e resposta
Sem corpo. `orderId` e opcional; quando informado, filtra pelo pedido. Hoje a coleÃƒÂ§ÃƒÂ£o ÃƒÂ© retornada sem paginaÃƒÂ§ÃƒÂ£o.

Sucesso: `{ "ok": true, "tickets": [Ticket] }`. Para `customer` e `support_agent`, cada `Ticket` contÃƒÂ©m `ticketId`, `orderId`, `subject`, `status`, `createdAt`, `updatedAt` e `messages` (`id`, `actorRole`, `message`, `createdAt`). Essa projeÃƒÂ§ÃƒÂ£o omite `customerId` e IDs internos de ator nas mensagens. `platform_admin` recebe o registro interno completo conforme `toTicketApiView`; nÃƒÂ£o trate a projeÃƒÂ§ÃƒÂ£o como uniforme entre papÃƒÂ©is.

### Erros
| Codigo | Erro | Condicao |
| --- | --- | --- |
| 401 | unauthorized | ator ausente |

---

## POST /api/tickets

- A resposta `201` inclui assunto e mensagens do ticket e envia `Cache-Control: private, no-store`.
- Exige ator autenticado com papel `customer`; ator ausente recebe `401`, outro papel recebe `403 forbidden`.
- Com cookie de sessÃƒÂ£o, falha na proteÃƒÂ§ÃƒÂ£o same-origin retorna `403 csrf_rejected` antes da checagem de papel.
- Recebe `{ "orderId": "string", "subject": "string", "message": "string" }`; os trÃƒÂªs campos devem conter texto nÃƒÂ£o vazio apÃƒÂ³s trim.
- A criaÃƒÂ§ÃƒÂ£o sÃƒÂ³ ocorre quando o pedido existe e pertence ao cliente autenticado. Sucesso: `201 { "ok": true, "ticket": Ticket }`.
- O POST nÃƒÂ£o implementa chave de idempotÃƒÂªncia: perda de resposta ou falha depois da criaÃƒÂ§ÃƒÂ£o pode deixar resultado ambÃƒÂ­guo. A interface compara a lista atualizada com a tentativa quando hÃƒÂ¡ snapshot confiÃƒÂ¡vel; sem correspondÃƒÂªncia, mantÃƒÂ©m o bloqueio atÃƒÂ© o cliente confirmar explicitamente que aceita o risco de duplicidade ao reenviar. Essa reconciliaÃƒÂ§ÃƒÂ£o visual nÃƒÂ£o garante exatamente uma criaÃƒÂ§ÃƒÂ£o entre abas, reloads ou atrasos de leitura.
- Erros: `401 unauthorized`, `403 forbidden` para papel incompatÃƒÂ­vel, `404 not_found` para pedido inexistente ou fora do escopo do cliente, `413 payload_too_large` acima de 32 KiB, `422 validation_error`.
---

## POST /api/orders/:orderId/cancel (implementacao ativa)

### Objetivo
Cancelar pedido em estado permitido e sincronizar efeitos financeiros quando houver pagamento aprovado.

### Roles autorizados
- `customer` (somente pedido proprio em `placed`)
- `support_agent`
- `platform_admin`

### Machine consumida
- Machine: `order`
- Transicao: `placed -> cancelled`, `paid -> cancelled` (administrativo)

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "ok": true,
  "order": {
    "orderId": "string",
    "status": "cancelled"
  },
  "payment": {
    "paymentId": "string",
    "status": "refunded"
  }
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | pedido inexistente |
| 409 | `invalid_transition` | pedido fora de estado cancelavel |
| 422 | `validation_error` | payload invalido |

O payload tambem rejeita como `422` objetos JSON malformados: cada elemento de `detailImages` e `modelMockups` precisa ser objeto nao-nulo/nÃƒÂ£o-array com `label` e `src` string; cada `variants` item exige `variantId`, `label` e `image` string, `price` number e `inStock` boolean. `colorImages` e `pricingPolicy`, quando enviados, precisam ser objetos nao-array; os valores numericos de politica e as demais regras continuam sujeitos ao schema e regras de negocio da rota.

### Evento emitido
- `order.cancelled`
- `payment.refunded` (quando aplicavel)

### AuditLog
Obrigatorio: sim

---

## GET /api/admin/matrix-audit

- RBAC sem configuracao retorna `503 service_unavailable`; ator ausente retorna `401`; papel fora da allowlist retorna `403`. Todas as respostas incluem `Cache-Control: private, no-store`.

- Respostas de sucesso enviam `Cache-Control: private, no-store`; a projeÃƒÂ§ÃƒÂ£o varia entre administraÃƒÂ§ÃƒÂ£o e curadoria.

### Autorizacao e projecao
- `platform_admin` recebe `summary`, `registrationDrift` e `catalogDrift`.
- `curator` recebe somente `summary.catalogInconsistencies` e `catalogDrift`; a rota nao consulta cadastros para esse papel.
- Outros papeis recebem `403`.
- `registrationDrift` identifica usuario, papel, status e campos obrigatorios ausentes; `catalogDrift` identifica item, estado de publicacao e violaÃƒÂ§ÃƒÂµes da politica de preco.

## GET /api/admin/ops-alerts e PATCH /api/admin/ops-alerts/:id

- RBAC precisa estar configurado; caso contrario retorna `503 service_unavailable`. Sem ator retorna `401`; papel fora da allowlist retorna `403`. Respostas incluem `Cache-Control: private, no-store`.
- `platform_admin` consulta e atualiza alertas de revisao, risco de payout e operacao vencida.
- `finance_admin` consulta somente `payout_batch_settlement.alert.at_risk` e so pode atualizar IDs presentes nesse recorte; outros IDs retornam `404`.
- Outros papeis nao recebem acesso a esta fila. As contagens/resumos sao calculadas apenas sobre alertas visiveis ao papel.
- `PATCH` aceita `workflowStatus` (`new`, `in_progress`, `resolved`), `owner` nao vazio e `note` opcional textual; payload invalido retorna `422`.
- Emissao derivada de alerta de operacao vencida ocorre somente durante leitura por `platform_admin`.

## GET /api/admin/suppliers/intelligence

### Autorizacao e resposta
- Todas as respostas incluem `Cache-Control: private, no-store`.
- RBAC nao configurado retorna `503 service_unavailable`; ator ausente retorna `401 unauthorized`; somente `platform_admin` e `finance_admin` podem prosseguir, e demais papeis recebem `403 forbidden`.
- Query opcional `supplierId` filtra o resultado.
- `platform_admin` recebe os campos financeiros com nomes semanticos (`lineItemCount`, `grossItemValueAcrossAllOrderStates`, `averageLineItemGrossAcrossAllOrderStates`) mais prazo medio, taxa no prazo, score de competitividade e alertas operacionais.
- `finance_admin` recebe somente `supplierId`, `lineItemCount`, `grossItemValueAcrossAllOrderStates` e `averageLineItemGrossAcrossAllOrderStates`. Contagem e media sao por linha de item (nao por unidades/pedidos); o bruto inclui todos os estados, inclusive cancelados, e nao representa receita reconhecida.
- Nao foi localizado consumidor de interface nesta revisao; o endpoint permanece disponivel ate confirmar seu proposito/consumidor.

---

## POST /api/refunds

### Objetivo
Abrir solicitacao de refund para pedido pago com idempotencia.

### Roles autorizados
- `support_agent`
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `refund`
- Transicao: `none -> requested`

### Payload
```json
{
  "orderId": "string",
  "reason": "string"
}
```

### Headers obrigatorios
- `x-idempotency-key`

### Resposta de sucesso
```json
{
  "ok": true,
  "refund": {
    "refundId": "string",
    "status": "requested"
  },
  "reused": false
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | pedido inexistente |
| 404 | `payment_not_found` | pedido sem pagamento |
| 409 | `invalid_transition` | pagamento fora de `approved` |
| 422 | `validation_error` | payload invalido ou sem idempotency key |

### Evento emitido
- `refund.requested`

### AuditLog
Obrigatorio: sim

---

## POST /api/refunds/:refundId/approve

### Objetivo
Aprovar refund solicitado e aplicar efeitos financeiros internos.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `refund`
- Transicao: `requested -> approved`

### Resposta de sucesso
```json
{
  "ok": true,
  "refund": {
    "refundId": "string",
    "status": "approved"
  }
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | refund inexistente |
| 409 | `invalid_transition` | refund fora de `requested` |

### Evento emitido
- `refund.approved`
- `payment.refunded`

### AuditLog
Obrigatorio: sim

---

## POST /api/refunds/:refundId/reject

### Objetivo
Rejeitar refund solicitado.

### Roles autorizados
- `finance_admin`
- `platform_admin`

### Machine consumida
- Machine: `refund`
- Transicao: `requested -> rejected`

### Payload
```json
{
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "ok": true,
  "refund": {
    "refundId": "string",
    "status": "rejected"
  }
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | refund inexistente |
| 409 | `invalid_transition` | refund fora de `requested` |
| 422 | `validation_error` | motivo ausente |

### Evento emitido
- `refund.rejected`

### AuditLog
Obrigatorio: sim

---

## POST /api/chargebacks/webhook

### Objetivo
Registrar chargeback recebido por webhook e aplicar efeito financeiro idempotente.

### Machine consumida
- Machine: `chargeback`
- Transicao: `none -> received`

### Payload
```json
{
  "eventId": "string",
  "providerReference": "string",
  "reason": "string"
}
```

### Resposta de sucesso
```json
{
  "ok": true,
  "status": "processed",
  "payment": {
    "paymentId": "string",
    "status": "chargeback"
  }
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 404 | `payment_not_found` | provider reference inexistente |
| 422 | `validation_error` | payload invalido |

### Idempotencia/reconciliacao
- Chave por `eventId` (ou `x-idempotency-key`).
- Reenvio retorna `status=already_processed` sem duplicar impacto.

### Observacoes
- Chargeback nao sobrescreve `refund` ja aprovado; `refund` e `chargeback` permanecem trilhas separadas.

---

## POST /api/terms/accept

### Objetivo
Registrar aceite versionado de termos para gates de industria/artista/consumidor.

### Payload
```json
{}
```

- O servidor deriva usuario e entidade do ator autenticado, tipo de termo do papel ativo e versao vigente da configuracao (`TERM_VERSION_*`). O cliente nao escolhe identidade, entidade nem versao.
- Papeis suportados: `customer` Ã¢â€ â€™ `consumer_base`, `community_manager` Ã¢â€ â€™ `industry_base`, `artist` Ã¢â€ â€™ `artist_base`.
- O corpo deve ser um objeto JSON vazio e tem limite de 2 KiB. Corpo malformado retorna `422 validation_error`; corpo acima do limite retorna `413 payload_too_large`. Campos extras, array, valor nulo ou outro formato tambÃƒÂ©m retornam `422 validation_error`.

### Resposta de sucesso
```json
{
  "ok": true,
  "acceptance": {
    "termType": "consumer_base",
    "termVersion": "v1"
  }
}
```

Status HTTP de sucesso: `201`. Resposta de sucesso envia `Cache-Control: private, no-store`.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator autenticado ausente |
| 403 | `forbidden_role_context` | papel ativo sem mapeamento para aceite de termos |
| 409 | `term_not_published` | o instrumento versionado do papel ainda nao foi publicado; atualmente aplica-se a `artist_base`, `industry_base` e `consumer_base` |
| 413 | `payload_too_large` | corpo acima de 2 KiB |
| 422 | `validation_error` | corpo malformado, nÃƒÂ£o vazio ou fora do formato de objeto |

### Observacoes
- `TERMS_ENFORCE_INDUSTRY|ARTIST|CONSUMER` controlam gates de acao especificos; nao liberam aceite de termo sem publicacao. A versao registrada e resolvida pelo servidor para que um cliente antigo nao grave aceite de uma versao desatualizada.
- `artist_base`, `industry_base` e `consumer_base` estao suspensos ate haver textos aprovados, versionados e acessiveis. Cadastro e edicao de perfil continuam disponiveis com o aceite separado das regras gerais da loja. Acoes do gestor que exigem `industry_base` ficam bloqueadas; a guarda de `consumer_base` em pedidos depende de `TERMS_ENFORCE_CONSUMER` e permanece como limite de configuracao da fase final.

### Idempotencia/reconciliacao
Nao aplicavel.

---

## GET /api/tickets/:id

- Respostas de sucesso enviam `Cache-Control: private, no-store`; a rota retorna somente ticket legÃƒÂ­vel pelo ator.

### Objetivo
Consultar ticket por id respeitando escopo de leitura.

### Roles autorizados
- `customer` (apenas proprio ticket)
- `support_agent`
- `platform_admin`

### Machine consumida
- Machine: `ticket`
- Transicao: consulta (sem transicao)

### Payload
Sem body.

### Resposta de sucesso
```json
{
  "ok": true,
  "ticket": {
    "ticketId": "string",
    "orderId": "string",
    "subject": "string",
    "status": "open",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601",
    "messages": [
      { "id": "string", "actorRole": "string", "message": "string", "createdAt": "ISO-8601" }
    ]
  }
}
```

`customer` e `support_agent` recebem a projeÃƒÂ§ÃƒÂ£o acima, sem `customerId` ou IDs internos de ator. `platform_admin` recebe o registro interno completo conforme `toTicketApiView`.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 404 | `not_found` | ticket inexistente ou fora do escopo de leitura (resposta uniforme para evitar enumeraÃƒÂ§ÃƒÂ£o de IDs) |

### Evento emitido
- `ticket.viewed` (opcional)

### AuditLog
Obrigatorio: nao

### Idempotencia/reconciliacao
Nao aplicavel.

---

## POST /api/tickets/:id/reply

- A resposta de sucesso inclui dados do ticket e envia `Cache-Control: private, no-store`.
- Corpo JSON de ate 16 KiB; `message` deve ser string nao vazia apos `trim`.
- Com cookie de sessao, falha na protecao same-origin retorna `403 csrf_rejected`. Ticket inexistente ou ator fora do escopo retorna `404 not_found` de forma uniforme. O escopo e aplicado em todos os ambientes: cliente acessa o proprio ticket; suporte e administracao acessam tickets operacionais.


### Objetivo
Responder ticket sem alterar estados operacionais de pedido/pagamento/producao/envio.

### Roles autorizados
- `customer` (proprio ticket)
- `support_agent`
- `platform_admin`

### Machine consumida
- Machine: `ticket`
- Customer reply: `resolved -> open`; support reply: `open -> in_progress`; other replies preserve current status.

### Payload
```json
{
  "message": "string"
}
```

### Resposta de sucesso
```json
{
  "ok": true,
  "ticket": {
    "ticketId": "string",
    "orderId": "string",
    "subject": "string",
    "status": "open | in_progress | resolved",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601",
    "messages": [
      { "id": "string", "actorRole": "string", "message": "string", "createdAt": "ISO-8601" }
    ]
  }
}
```

O cliente autorizado so recebe o proprio ticket; a resposta inclui a conversa para que a interface possa atualizar a thread sem uma segunda leitura. `platform_admin` segue a projecao administrativa implementada.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 413 | `payload_too_large` | corpo JSON excede 16 KiB |
| 401 | `unauthorized` | ator ausente |
| 403 | `csrf_rejected` | falha de same-origin com cookie de sessao |
| 404 | `not_found` | ticket inexistente ou ator sem escopo de resposta (resposta uniforme) |
| 422 | `validation_error` | payload invalido |
| 503 | `ticket_persistence_unavailable` | leitura, append ou AuditLog falhou; o append pode ter ocorrido antes da falha |

### Evento emitido
- O handler grava AuditLog com `ticket.reply_by_support` ou `ticket.reply_by_customer`.
- Entrega externa de notificacoes nao foi localizada; nao presumir envio.

### AuditLog
Obrigatorio: sim

### Idempotencia/reconciliacao
- A rota nao e idempotente: cada POST aceito acrescenta uma mensagem; nao ha chave de deduplicacao.
- Em falha de rede/5xx, o suporte deve atualizar a conversa e conferir se a mensagem aparece antes de reenviar. A interface bloqueia novo envio ate a atualizacao ter sucesso.
- Uma falha posterior ao append (por exemplo, AuditLog) pode devolver 503 mesmo com a resposta gravada; leitura reconcilia o resultado visivel, mas nao resolve atomicidade ou concorrencia.

## GET /api/commissions/me

### Objetivo
Consultar ledger financeiro do proprio dono (`artist` ou `community_manager`) com separacao de saldo pendente, disponivel e solicitado.

### Roles autorizados
- `artist`
- `community_manager`

### Machine consumida
- Machine: `commission_ledger`
- Transicao: consulta/reconciliacao de disponibilidade (sem mutacao operacional em order/payment/production)

### Payload
Sem body.

### Resposta de sucesso
```json
{
  "ownerId": "string",
  "ownerRole": "artist",
  "balances": {
    "pending": 10.5,
    "availableGross": 8.0,
    "requested": 2.0,
    "availableToWithdraw": 6.0
  },
  "commissions": [],
  "payouts": []
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |

### Evento emitido
- `commission.ledger_viewed` (opcional)

### AuditLog
Obrigatorio: nao

### Idempotencia/reconciliacao
- Consulta idempotente; sem efeito em estado operacional de venda.

---

## POST /api/payouts (recorte inicial)

### Objetivo
Solicitar saque inicial com base no saldo `available` do proprio dono.

### Roles autorizados
- `artist`
- `community_manager`

### Machine consumida
- Machine: `payout`
- Transicao: `none -> requested`

### Payload
```json
{
  "amount": 10.5,
  "currency": "BRL"
}
```

### Resposta de sucesso
```json
{
  "payout": {
    "payoutId": "string",
    "status": "requested"
  }
}
```

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `forbidden` | role sem permissao |
| 409 | `insufficient_available_balance` | valor acima do saldo disponivel |
| 422 | `validation_error` | payload invalido ou `x-idempotency-key` ausente |

### Evento emitido
- `payout.requested`

### AuditLog
Obrigatorio: sim

### Idempotencia/reconciliacao
- Header obrigatorio: `x-idempotency-key`.
- Reenvio com mesma chave retorna o mesmo payout sem duplicacao.

### Observacoes
- Neste recorte, `payout.requested` nao marca comissao como `paid`.
- Aprovacao e pagamento de saque ficam para recorte financeiro posterior.

---

## GET /api/artworks

- Respostas de sucesso enviam `Cache-Control: private, no-store`; a fila/recorte do autor ÃƒÂ© privada por papel.

### Objetivo
Listar obras do autor ou da fila de curadoria conforme o papel do ator.

### Filtros e projeÃƒÂ§ÃƒÂ£o
- Query params opcionais: `authorId`, `status` (`submitted|under_review|approved|rejected`), `submittedFrom`, `submittedTo`.
- `curator` e `platform_admin` podem consultar a fila e filtrar por autor; demais atores recebem somente suas proprias obras em qualquer modo. Solicitar authorId alheio ao proprio ator resulta em 403.
- Status ausente ou invÃƒÂ¡lido nÃƒÂ£o aplica filtro de status.
- Sucesso: `{ "ok": true, "artworks": [...] }`.

### Fonte de dados
- `PAYMENT_PERSISTENCE=mysql`: tabela `artworks`;
- SQLite/local: somente quando declarado explicitamente;
- falha de persistÃƒÂªncia nÃƒÂ£o usa arquivo local como fallback.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente em qualquer modo |
| 403 | `forbidden` | ator fora do escopo |
| 503 | `artwork_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

## POST /api/artworks

### Objetivo
Submeter uma obra para curadoria em `submitted`.

`sourceAsset` deve ser URL absoluto HTTPS, sem credenciais embutidas, com ate 2.048 caracteres e hostname com ponto. URLs com IP literal ou hostnames locais comuns (`localhost`, `.local`, `.internal`, `.lan`, `.home`, `.corp`) sao rejeitados. A API nao busca nem baixa esse destino; a curadoria pode abrir o link por acao explicita e recebe aviso de que a loja nao verificou o destino. Referencias fora desse contrato retornam `422 validation_error`.
Essa validacao e sintatica: nao resolve DNS nem segue/verifica redirects. Ela nao prova que um hostname com ponto seja externo ou confiavel.

O corpo deve ser um objeto JSON, `metadata` deve ser um objeto JSON e `metadata.applicability`, quando informado, tambÃƒÂ©m deve ser um objeto JSON. Valores nÃƒÂ£o objeto nesses campos retornam `422 validation_error`.

O objeto raiz aceita somente `sourceAsset` e `metadata`. `metadata` aceita `theme`, `category`, `tags` e `applicability`; esta ÃƒÂºltima aceita somente `allowedProductBaseIds`, `allowedCategories`, `allowedFits`, `allowedPrintTypes` e `blockedProductBaseIds`. Chaves nÃƒÂ£o reconhecidas nesses nÃƒÂ­veis retornam `422 validation_error`.

`metadata.theme` e `metadata.category` sÃƒÂ£o obrigatÃƒÂ³rios e devem conter texto nÃƒÂ£o vazio apÃƒÂ³s `trim`. `metadata.tags` deve ser um array; cada tag enviada deve ser texto nÃƒÂ£o vazio apÃƒÂ³s `trim` (o array pode estar vazio). Valores fora dessas regras retornam `422 validation_error`.

Toda submissÃƒÂ£o exige ator autenticado e papel permitido (`artist`, `community_manager` ou `platform_admin`), inclusive no modo legado sem RBAC; chamadas anÃƒÂ´nimas retornam `401 unauthorized` e outros papÃƒÂ©is recebem `403 forbidden`. Para artistas, publicaÃƒÂ§ÃƒÂ£o de `artist_base`, cadastro correspondente, `displayName`, `bio` e aceite vigente sÃƒÂ£o verificados independentemente do modo RBAC. Enquanto `artist_base` nÃƒÂ£o estiver publicado, artistas recebem `403 term_not_published`. Gestores comunitÃƒÂ¡rios precisam de `organizationName`, `responsibleName` e aceite vigente `industry_base` em qualquer modo. O status global `incomplete` nÃƒÂ£o bloqueia a aÃƒÂ§ÃƒÂ£o por si sÃƒÂ³.

Erros adicionais para artista e gestor comunitÃƒÂ¡rio em qualquer modo: `422 registration_required`, `422 registration_action_requirements_incomplete` (inclui `missingFields`) e `503 registration_validation_unavailable`.
Enquanto `industry_base` estiver suspenso, a submissao de obra pelo gestor com os campos de cadastro exigidos retorna `403 term_not_published` antes da criacao; o aceite vigente volta a ser satisfazivel apenas apos publicar texto versionado para leitura.
Resposta de sucesso `201` envia `Cache-Control: private, no-store`.

### Fonte de dados
- `artworks` ÃƒÂ© a autoridade da obra e de seu metadata de aplicabilidade.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 413 | `payload_too_large` | corpo JSON excede 128 KiB |
| 401 | `unauthorized` | sem sessÃƒÂ£o/ator autenticado |
| 403 | `forbidden`, `term_not_published`, `terms_not_accepted` | ator sem permissÃƒÂ£o, termo de artista nÃƒÂ£o publicado ou aceite obrigatÃƒÂ³rio ausente |
| 422 | `validation_error` | payload invÃƒÂ¡lido |
| 503 | `artwork_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

## POST /api/artworks/:id/start-review, /approve, /reject

### Objetivo
Executar as transiÃƒÂ§ÃƒÂµes `submitted -> under_review -> approved|rejected`.
Ator autenticado e obrigatorio em qualquer modo. Roles autorizados: `curator` e `platform_admin`; outros atores recebem 403. Todas as respostas da factory enviam `Cache-Control: private, no-store`.

`start-review` permite `submitted -> under_review`; `approve` e `reject` permitem `under_review -> approved|rejected`. Corpo nao e consumido por `start-review`/`approve`; `/reject` exige objeto JSON com `reason` textual nao vazio apos `trim`, com limite de 16 KiB.

Retry quando a obra ja esta no estado-alvo retorna `200`, `{ ok: true, artwork, reused: true }` e nao emite outro AuditLog. Outros estados retornam `409 invalid_transition` e, quando conhecido, `currentStatus`.

Cada transicao bem-sucedida emite AuditLog: `artwork_review_started`, `artwork_approved` ou `artwork_rejected`.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente em qualquer modo |
| 403 | `forbidden` | ator sem permissÃƒÂ£o |
| 404 | `not_found` | obra inexistente |
| 409 | `invalid_transition` | estado incompatÃƒÂ­vel |
| 413 | `payload_too_large` | apenas `/reject`: corpo JSON excede 16 KiB |
| 422 | `validation_error` | motivo de rejeiÃƒÂ§ÃƒÂ£o ausente |
| 503 | `artwork_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

Se o AuditLog falhar depois da escrita do estado, a resposta e `503`, mas a mutacao pode ter sido aplicada. O retry no estado-alvo retorna sucesso idempotente e nao repara o evento ausente; reconciliacao/atomicidade ficam para a fase de persistencia. JSON malformado, corpo nao-objeto ou `reason` ausente/invalido em `/reject` retornam `422 validation_error`.

## GET /api/admin/impact-reviews

### Objetivo
Ler a fila e o histÃƒÂ³rico de governanÃƒÂ§a cross-role.

### Fonte de dados
- `PAYMENT_PERSISTENCE=mysql`: tabela `impact_reviews`;
- SQLite/local: somente quando declarado explicitamente;
- `entity_type/entity_id` preservam o vÃƒÂ­nculo lÃƒÂ³gico com o domÃƒÂ­nio consumidor.

### Escopo de leitura por papel
- `platform_admin`: todos os domÃƒÂ­nios.
- `curator`: `supplier_catalog` e `campaign_growth` (CatalogItem/Campaign).
- `finance_admin`: somente `payout_finance` (Payout/Refund/Chargeback).
- `support_agent`: sem acesso ÃƒÂ  fila geral; um feed de suporte exige vÃƒÂ­nculo ao caso e projeÃƒÂ§ÃƒÂ£o mÃƒÂ­nima prÃƒÂ³prios.
- O mesmo recorte por domÃƒÂ­nio ÃƒÂ© aplicado ÃƒÂ  rota de notificaÃƒÂ§ÃƒÂµes; decisÃƒÂµes de approve/reject continuam restritas a `platform_admin`.
- As respostas `GET` da fila e das notificaÃƒÂ§ÃƒÂµes enviam `Cache-Control: private, no-store`.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator nao autenticado |
| 403 | `forbidden` | ator sem acesso ÃƒÂ  governanÃƒÂ§a |
| 503 | `impact_review_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

## GET /api/admin/impact-reviews/notifications

- Exige ator autenticado com acesso ÃƒÂ  leitura de revisÃƒÂµes: `platform_admin`, `finance_admin` ou `curator`; `support_agent` e os demais papÃƒÂ©is recebem `403`.
- O filtro por domÃƒÂ­nio ÃƒÂ© igual ao da fila: administraÃƒÂ§ÃƒÂ£o tem acesso completo, finanÃƒÂ§as lÃƒÂª `payout_finance`, curadoria lÃƒÂª `supplier_catalog` e `campaign_growth`.
- Query `limit`: padrÃƒÂ£o 20; valores positivos sÃƒÂ£o limitados a 100; valor invÃƒÂ¡lido ou menor que 1 volta ao padrÃƒÂ£o.
- Sucesso: `{ "ok": true, "logs": [{ "id", "action", "createdAt", "responsePayload": { "headline?", "body?" } }] }`. A resposta ÃƒÂ© uma projeÃƒÂ§ÃƒÂ£o mÃƒÂ­nima; nÃƒÂ£o inclui `requestPayload`, `provider`, `statusCode`, erro nem payload bruto do log.
- Sucesso envia `Cache-Control: private, no-store`.
- Erros: `401 unauthorized`, `403 forbidden`; `503 impact_review_persistence_unavailable` se a leitura necessÃƒÂ¡ria para filtrar por domÃƒÂ­nio falhar.

---

## GET /api/audit-logs

- Respostas de sucesso enviam `Cache-Control: private, no-store`; os registros contÃƒÂªm dados operacionais e financeiros com escopo por papel.

- `401` quando nÃƒÂ£o hÃƒÂ¡ ator autenticado; `403` para papel sem acesso.
- `platform_admin` pode consultar o conjunto completo.
- `finance_admin` recebe somente registros cujos tipos de entidade sÃƒÂ£o Chargeback, Payment, PaymentConnector, Payout ou Refund.
- Outros papÃƒÂ©is recebem `403`; filtros enviados pelo cliente nÃƒÂ£o ampliam o escopo aplicado no servidor.
- Tipos financeiros adicionais devem ser adicionados somente apÃƒÂ³s mapear produtor e aÃƒÂ§ÃƒÂ£o; registros genÃƒÂ©ricos de Order nÃƒÂ£o sÃƒÂ£o incluÃƒÂ­dos porque tambÃƒÂ©m cobrem produÃƒÂ§ÃƒÂ£o/expediÃƒÂ§ÃƒÂ£o.

---

## POST /api/admin/impact-reviews/:id/approve ou /reject

### Payload e protecao
- `approve`: corpo JSON opcional; `reason` opcional. `reject`: `reason` obrigatorio e nao vazio apos trim.
- `reason`, quando enviado, tem no maximo 4.000 caracteres; o corpo JSON tem limite de 16 KiB.
- Com cookie de sessao, mutacoes sem `Origin`, com origem diferente da aplicacao ou com `Sec-Fetch-Site` presente diferente de `same-origin` sao rejeitadas.
- Origem rejeitada: `403 csrf_rejected`; corpo acima do limite: `413 payload_too_large`; JSON invÃƒÂ¡lido ou reason fora do limite: `422 validation_error`.
- Respostas de sucesso de approve/reject enviam `Cache-Control: private, no-store`.

### Objetivo
Decidir uma revisÃƒÂ£o em `pending_review`, preservando actor, motivo e trilha de auditoria.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator nao autenticado |
| 403 | `forbidden` | ator sem permissÃƒÂ£o |
| 404 | `not_found` | revisÃƒÂ£o inexistente |
| 409 | `invalid_transition` | revisÃƒÂ£o jÃƒÂ¡ decidida ou entidade incompatÃƒÂ­vel |
| 422 | `validation_error` | payload invÃƒÂ¡lido ou motivo ausente |
| 503 | `impact_review_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

## GET /api/catalog-items

Authorization invariant: only `curator` and `platform_admin` receive the internal projection and filters, regardless of RBAC mode. Anonymous and other roles receive the public published-only projection.

- A projecao administrativa e a busca publica com `q` enviam `Cache-Control: private, no-store`; a listagem publica sem `q` envia `Cache-Control: no-store` para refletir imediatamente publicacao/retirada de itens.

### Objetivo
Ler o catÃƒÂ¡logo publicado para visitantes ou o recorte administrativo autorizado.

### Fonte de dados
- `PAYMENT_PERSISTENCE=mysql`: somente `catalog_items` no MySQL;
- SQLite/local: somente quando o ambiente declarar explicitamente esse modo;
- falha de persistÃƒÂªncia nÃƒÂ£o usa `.tmp-store` como fallback.

### Resposta de sucesso
```json
{
  "ok": true,
  "items": []
}
```

- Sem papel de gestÃƒÂ£o do catÃƒÂ¡logo, retorna somente itens publicados na projeÃƒÂ§ÃƒÂ£o pÃƒÂºblica; `publicationStatus` e `artworkId` sÃƒÂ£o aplicados apenas ÃƒÂ  listagem interna de `curator`/`platform_admin`.
- A listagem interna aceita `publicationStatus` (`draft`, `pending_review`, `ready`, `published`, `archived`) e `artworkId`; valor de status desconhecido ÃƒÂ© ignorado pelo handler atual.
- Com `q`, a rota executa busca publica apenas em itens publicados, independentemente do papel ativo, e retorna no maximo 8 resultados por relevancia. O texto e normalizado sem diferenciar caixa ou acentos e comparado com nome, categoria, segmento e tags.
- `q` e opcional, limitado a 80 caracteres apos `trim`; queries normalizadas com menos de 3 caracteres retornam lista vazia. A resposta de busca tem projecao reduzida: `catalogItemId`, `name`, `category`, `segment`, `tags` e `image`. Sem `q`, a listagem publica preserva `price` como valor base e `variants`; agora tambem inclui `displayPrice`, calculado pela regra de apresentacao do catalogo: primeira variante marcada `inStock`, ou primeira variante como fallback, ou `price` base quando nao ha variantes. A listagem interna permanece inalterada.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 400 | `invalid_search_query` | `q` excede 80 caracteres |
| 503 | `catalog_persistence_unavailable` | fonte configurada indisponÃƒÂ­vel |

---

## POST /api/catalog-items

The `curator`/`platform_admin` allowlist is enforced regardless of RBAC mode; missing actor returns `401`, and an authenticated role outside the allowlist returns `403`.

### Objetivo
Criar `CatalogItem` a partir de `Artwork` aprovada.

### Roles autorizados
- `curator`
- `platform_admin`
- O aceite `industry_base` nao se aplica a esta operacao de curadoria/admin; ele permanece exigido nas acoes de campanha de `community_manager`.

### Machine consumida
- Machine: `artwork` + `catalog`
- Regra: so cria quando `artwork.status=approved`

### Taxonomia
- `category`, quando informada, aceita somente `Autoral`, `Campanhas`, `Fardamento` ou `AcessÃƒÂ³rios`.
- `segment`, quando informado, aceita somente `Base` ou `Customizada`.
- A taxonomia do contrato e compartilhada com a tipagem do catÃƒÂ¡logo e os filtros da loja.
- O corpo aceita `artworkId`, `productBaseId`, `name`, `price`, `image`, `colorImages`, `fit`, `fabric`, `printTypeDescription`, `washGuide`, `installmentCount`, `detailImages`, `modelMockups`, `variants` e, opcionalmente, `category`, `segment`, `tags` e `pricingPolicy`. Chaves extras retornam `422 validation_error`, inclusive em linhas de imagem (`label`, `src`), variantes (`variantId`, `label`, `price`, `image`, `inStock`) e polÃƒÂ­tica de preÃƒÂ§o (`minPrice`, `suggestedPrice`, `promoPriceFloor`). As chaves de `colorImages` sÃƒÂ£o dinÃƒÂ¢micas; cada valor deve ser texto nÃƒÂ£o vazio.
- O handler avalia os campos sensÃƒÂ­veis `priceTable`, `materialSpec` e `productionLeadTime` no perfil `supplier`. Como a polÃƒÂ­tica atual classifica campos dessa lista como sensÃƒÂ­veis, o status inicial deste endpoint ÃƒÂ© `pending_review`; a resposta `draft` documentada anteriormente nÃƒÂ£o corresponde ao comportamento atual.
- Sucesso retorna `{ "ok": true, "item": CatalogItem, "created": boolean, "governance": { "supplierRegistrationComplete", "missingSupplierFields", "requiresImpactReview", "impactSensitiveFields", "initialStatus", "reviewId", "reviewDueAt" } }`; HTTP `201` para novo item e `200` quando um item existente ÃƒÂ© reutilizado.
- Respostas de sucesso enviam `Cache-Control: private, no-store`.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | papel sem permissao |
| 404 | `artwork_not_found` | artwork inexistente |
| 409 | `invalid_transition` | artwork nao aprovada |
| 413 | `payload_too_large` | corpo JSON excede 128 KiB |
| 422 | `validation_error` | payload invalido |

### Evento emitido
- `catalog_item_created`

### AuditLog
Obrigatorio: sim

---

## POST /api/catalog-items/:id/publish

### Objetivo
Publicar `CatalogItem` no catalogo publico.

Resposta de sucesso, inclusive quando o item ja estava publicado: `Cache-Control: private, no-store`.

### Roles autorizados
- `curator`
- `platform_admin`

### Machine consumida
- Machine: `catalog`
- Transicao: `ready -> published`

### Regras obrigatorias
- Repetir a publicacao de item ja `published` retorna sucesso idempotente (`reused=true`) sem novo audit.
- Item deve estar em `ready` para uma nova publicacao; outros estados retornam `409 invalid_transition`.
- A arte associada deve existir e estar aprovada; arte rejeitada ou ainda nao aprovada bloqueia a publicacao.
- Quando a arte declarar `allowedProductBaseIds`, o `productBaseId` do item deve estar na lista; bases bloqueadas em `blockedProductBaseIds` nunca podem ser publicadas.
- Exigir `pricingPolicy`; `promoPriceFloor` e cada preco (item e variantes) devem ser maiores ou iguais a `minPrice`.
- `validateCatalogItemBusinessRules` deve passar para imagem, imagens por cor, parcelas, preco e variantes.
- Revisao de impacto pendente ou mais recente rejeitada bloqueia a publicacao; uma revisao aprovada nao bloqueia.
- O corpo e opcional; quando presente, deve ser objeto que aceita apenas `reason` opcional do tipo string. JSON `null` e invalido. Limite de leitura: 16 KiB.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found`/`artwork_not_found` | item ou artwork inexistente |
| 409 | `invalid_transition` | estado nao `ready`, revisao de impacto pendente/rejeitada, arte nao elegivel, aplicabilidade incompatÃƒÂ­vel, politica/precos ou regras de negocio invalidos |
| 413 | `payload_too_large` | corpo excede 16 KiB |
| 422 | `validation_error` | JSON invalido ou corpo/`reason` com tipo invalido |
| 503 | `catalog_persistence_unavailable` | falha em leitura, revisao, publicacao ou audit; detalhe interno nao e exposto. Se o append do AuditLog falhar apos o store publicar, o estado pode ja ser `published`; reler antes de repetir. O retry idempotente nao reconstitui o evento de audit. |

Revisoes de impacto tambem bloqueiam a transicao: resposta `409 invalid_transition` com `detail=impact_review_pending`, `reviewId` e `dueAt` quando houver revisao pendente; ou `detail=impact_review_rejected` e `reviewId` quando a revisao mais recente foi rejeitada. Um item inexistente e um estado diferente de `ready` sao resolvidos antes da consulta de governanca; item ja publicado retorna sucesso idempotente sem ler revisoes.

### Evento emitido
- `catalog_item_published`

### AuditLog
Obrigatorio: sim

---

## POST /api/catalog-items/:id/ready

### Objetivo
Promover item de `draft` ou `pending_review` para `ready` antes da publicacao.

Resposta de sucesso usa `Cache-Control: private, no-store`. Se o item ja estiver `ready`, retorna `200` com `reused=true` e nao grava novo AuditLog.

### Roles autorizados
- `curator`
- `platform_admin`

### Machine consumida
- Machine: `catalog`
- Transicoes: `draft -> ready` e `pending_review -> ready`.
- Para `pending_review`, a revisao de impacto pendente ou rejeitada impede a transicao.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | item inexistente |
| 409 | `invalid_transition` | item fora de `draft`, `pending_review` ou `ready`; revisao pendente/rejeitada tambem bloqueia `draft`/`pending_review` |
| 413 | `payload_too_large` | corpo excede 16 KiB |
| 422 | `validation_error` | JSON invalido ou corpo/`reason` com tipo invalido; o corpo e opcional, mas quando presente deve ser objeto apenas com `reason` string opcional |
| 503 | `catalog_persistence_unavailable` | falha em leitura, revisao, transicao ou AuditLog; detalhe interno nao e exposto |

Uma revisao de impacto pendente ou rejeitada tambem bloqueia a transicao com `409 invalid_transition`, usando `detail=impact_review_pending` (com `reviewId` e `dueAt`) ou `detail=impact_review_rejected` (com `reviewId`).

O item e consultado antes da governanca: inexistente retorna `404`, estado fora da transicao retorna `409`, e o estado alvo `ready` retorna sucesso idempotente antes das consultas de revisao. Se o estado for `draft` ou `pending_review`, a transicao so prossegue quando nao houver revisao pendente nem a revisao mais recente rejeitada. A falha de AuditLog pode ocorrer depois da transicao persistida; nesse caso o `503` nao prova que o item permaneceu no estado anterior, e um retry de item ja `ready` nao reconstitui o evento. Esse risco de auditoria exige reconciliacao na fase de persistencia.

### Evento emitido
- `catalog_item_ready`

### AuditLog
Obrigatorio: sim

---

## POST /api/catalog-items/:id/unpublish

### Objetivo
Despublicar item do catalogo e arquivar com motivo.

Resposta de sucesso: `Cache-Control: private, no-store`.

### Roles autorizados
- `curator`
- `platform_admin`

### Machine consumida
- Machine: `catalog`
- Transicao: `published -> archived`

### Regras obrigatorias
- A rota exige `reason` textual nao vazio apos trim. A interface solicita a justificativa real do operador para arquivar e envia o valor aparado; cancelar ou deixar o prompt vazio nao envia a acao.
- O corpo JSON tem limite de 16 KiB; JSON invalido e corpo acima do limite falham antes da transicao.
- As afirmacoes anteriores desta secao sobre estados aceitos, sucesso idempotente e efeitos de AuditLog nao foram revalidadas contra a implementacao do catalog store nesta fase; permanecem pendentes de verificacao na fase final de persistencia.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | item inexistente |
| 409 | `invalid_transition` | item fora de `published` |
| 413 | `payload_too_large` | corpo excede 16 KiB |
| 422 | `validation_error` | JSON invalido ou motivo ausente/vazio |

### Evento emitido
- `catalog_item_archived`

### AuditLog
Obrigatorio: sim

---

## POST /api/catalog-items/:id/reopen

### Objetivo
Reabrir item arquivado para novo ciclo de catalogacao.

Resposta de sucesso: `Cache-Control: private, no-store`.

### Roles autorizados
- `curator`
- `platform_admin`

### Machine consumida
- Machine: `catalog`
- Transicao: `archived -> draft`

### Regras obrigatorias
- `reason` obrigatorio.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 401 | `unauthorized` | ator ausente |
| 403 | `forbidden` | role sem permissao |
| 404 | `not_found` | item inexistente |
| 409 | `invalid_transition` | item fora de `archived` e `draft` |
| 413 | `payload_too_large` | corpo excede 16 KiB |
| 422 | `validation_error` | JSON invalido ou motivo ausente/invalido |
| 503 | `catalog_persistence_unavailable` | leitura, transicao ou auditoria indisponivel; a transicao pode ter ocorrido antes da falha de auditoria |

### Evento emitido
- `catalog_item_reopened`

### AuditLog
Obrigatorio: sim

Falha de auditoria apos a transicao retorna 503 sem rollback. Um retry em `draft` retorna sucesso idempotente e nao repara o evento ausente; conciliacao permanece pendente da fase de persistencia.

---

## POST /api/catalog-items/bootstrap

The documented anonymous bootstrap exception is limited to local, non-production-like runtime with RBAC disabled. It does not grant anonymous access to catalog management routes.

### Objetivo
Popular catalogo publicado inicial em desenvolvimento ou em QA isolado, com IDs legados `1..6` para manter compatibilidade imediata com links existentes (`/product/:id`). Em ambientes production-like ou Vercel Preview, retorna `404`, exceto QA explicitamente isolado com banco de QA e artefato Next isolado.

### Roles autorizados
- `curator`
- `platform_admin`

### Regras
- O endpoint nao aceita payload; o batch vem de `BRAND_BOOTSTRAP_SEEDS` e processa IDs `1..6` sequencialmente.
- Anonymous bootstrap is allowed only in local, non-production-like runtime when RBAC is disabled. The exception is implemented explicitly in this route and does not relax the general catalog management policy.
- Production-like e Vercel Preview retornam `404 not_found`, exceto quando a excecao `isIsolatedCatalogQaRuntime` aceita os tres sinais configurados: `QA_REQUIRE_ISOLATED_DATABASE=true`, `QA_NEXT_DIST_DIR` sob `.tmp-store/qa-next-*` e URL MySQL cujo nome contem `qa|test|disposable|ephemeral`.
- Para cada seed ausente, cria artwork aprovada, cria CatalogItem, aprova automaticamente a revisao de impacto, promove a `ready` e tenta publicar. Isso e comportamento de bootstrap local/QA; nao representa o fluxo de governanca de produto.
- Para cada ID que ja existe, preserva e reporta o estado atual, sem reparar, reabrir, rever ou publicar aquele item; por isso a resposta pode ser parcial.
- Registra um AuditLog agregado `catalog_bootstrap_seeded`; `new_status` e `partial` quando nem todos os resultados estao publicados. A rota nao declara `Cache-Control` explicitamente.
- A operacao nao e atomica: falha durante o batch pode deixar seeds criados parcialmente. Como IDs existentes sao ignorados numa repeticao, retry nao necessariamente termina nem reconcilia o batch.

### Erros esperados
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `csrf_rejected` | verificacao same-origin falha |
| 403 | `forbidden` | role sem permissao quando RBAC esta ativo |
| 404 | `not_found` | chamada bloqueada em production-like/Vercel Preview sem todos os sinais aceitos da excecao QA |
| 500 | erro interno do framework | falha nao tratada em store, revisao, notificacao ou AuditLog; o corpo exato depende do runtime |

**Risco condicional de configuracao:** a excecao de QA verifica o formato e o nome do schema, mas nao valida host allowlisted nem compara a URL ativa com uma fonte de producao. Marcadores de QA configurados indevidamente junto a uma conexao compartilhada poderiam permitir criacao/publicacao de seeds em ambiente publicamente exposto. Os valores de ambiente e o banco ativo nao foram inspecionados; endurecer/validar a conexao pertence a fase final de ambiente/persistencia.

### Evento emitido
- `catalog_bootstrap_seeded`

### AuditLog
Obrigatorio: sim

---

## Referral e atribuiÃƒÂ§ÃƒÂ£o

### POST /api/affiliate/links
- The `affiliate`/`platform_admin` role allowlist is enforced in every RBAC mode. A missing actor returns `401`; an authenticated role outside the allowlist returns `403`. Non-admins can create links only for their own actor ID.
- Exige origem same-origin quando ha cookie de sessao; corpo JSON limitado a 16 KiB. `label` aceita 1-120 caracteres e `channel` 1-80 apos trim; ambos sao armazenados sem espacos nas pontas. `targetPath` aceita ate 2048 e `slug` opcional nao vazio ate 80. Destinos devem ser caminhos internos seguros. Entrada fora do contrato retorna 422; corpo acima do limite retorna 413.
- Resposta de criacao contem somente os campos basicos do link projetados para a interface e declara `Cache-Control: private, no-store`.
- Cria `ReferralLink` para `affiliate` ou `platform_admin`.
- `PAYMENT_PERSISTENCE=mysql`: tabela `referral_links`.
- slug ÃƒÂ© ÃƒÂºnico globalmente; o contrato de criaÃƒÂ§ÃƒÂ£o permanece `201`.

### GET /api/affiliate/links
- The `affiliate`/`platform_admin` role allowlist is enforced in every RBAC mode. A missing actor returns `401`; an authenticated role outside the allowlist returns `403`. Non-admins can read only their own links.
- Resposta da lista usa allowlist dos campos consumidos pela interface e `Cache-Control: private, no-store`.
- LÃƒÂª links do owner e deriva mÃƒÂ©tricas a partir de `referral_events`.
- `clickCount`, `conversionCount`, `conversionRate` e `revenueAmount` nÃƒÂ£o sÃƒÂ£o armazenados como estado duplicado.

### POST /api/affiliate/links/:id/activate
- A missing actor returns `401`; only an `affiliate` operating on an owned link or `platform_admin` can proceed, regardless of RBAC mode.
- Ativa um link pausado. Exige papel `affiliate` ou `platform_admin`; afiliado sÃƒÂ³ pode alterar link cujo `ownerId` corresponde ao ator, enquanto `platform_admin` pode operar em qualquer link.
- Com cookie de sessÃƒÂ£o, exige origem same-origin; falha retorna `403 csrf_rejected` antes da autorizaÃƒÂ§ÃƒÂ£o e da leitura do link.
- TransiÃƒÂ§ÃƒÂ£o permitida: `paused` Ã¢â€ â€™ `active`. Se jÃƒÂ¡ estiver `active`, retorna `200` com `{ ok: true, link, reused: true }`; se a transiÃƒÂ§ÃƒÂ£o nÃƒÂ£o for permitida, retorna `409 { error: "invalid_transition", status }`.
- Ambas as respostas de sucesso, incluindo o caso `reused`, enviam `Cache-Control: private, no-store`.
- Erros: `401 unauthorized` sem ator; `403 forbidden` sem papel ou fora do ownership; `404 not_found` para link inexistente.
- Ao alterar o estado, emite `referral_link_activated` no audit log e retorna `200 { ok: true, link }`.

### POST /api/affiliate/links/:id/pause
- A missing actor returns `401`; only an `affiliate` operating on an owned link or `platform_admin` can proceed, regardless of RBAC mode.
- Pausa um link ativo. Exige papel `affiliate` ou `platform_admin`; afiliado sÃƒÂ³ pode alterar link cujo `ownerId` corresponde ao ator, enquanto `platform_admin` pode operar em qualquer link.
- Com cookie de sessÃƒÂ£o, exige origem same-origin; falha retorna `403 csrf_rejected` antes da autorizaÃƒÂ§ÃƒÂ£o e da leitura do link.
- TransiÃƒÂ§ÃƒÂ£o permitida: `active` Ã¢â€ â€™ `paused`. Se jÃƒÂ¡ estiver `paused`, retorna `200` com `{ ok: true, link, reused: true }`; se a transiÃƒÂ§ÃƒÂ£o nÃƒÂ£o for permitida, retorna `409 { error: "invalid_transition", status }`.
- Ambas as respostas de sucesso, incluindo o caso `reused`, enviam `Cache-Control: private, no-store`.
- Erros: `401 unauthorized` sem ator; `403 forbidden` sem papel ou fora do ownership; `404 not_found` para link inexistente.
- Ao alterar o estado, emite `referral_link_paused` no audit log e retorna `200 { ok: true, link }`.

### GET /af/:slug
- SÃƒÂ³ links `active` registram `ReferralEvent` do tipo `click` e definem `ruah_referral_link_id`.
- Link inexistente ou pausado redireciona para `/shop` sem atribuiÃƒÂ§ÃƒÂ£o.

### POST /api/affiliate/links/:id/conversions
- Apenas `platform_admin` registra conversÃƒÂ£o no contrato atual.
- ConversÃƒÂ£o ÃƒÂ© idempotente por `referralLinkId + orderId`; repetiÃƒÂ§ÃƒÂ£o retorna `reused=true`.
- `PAYMENT_PERSISTENCE=mysql`: tabela `referral_events`.

### PersistÃƒÂªncia por ambiente
- MySQL ÃƒÂ© a autoridade em ambientes integrados.
- JSON/SQLite sÃƒÂ³ sÃƒÂ£o permitidos quando o modo local/QA ÃƒÂ© explicitamente declarado.
- NÃƒÂ£o existe fallback silencioso para `.tmp-store` em modo MySQL.

---

## POST /api/campaigns

### Objetivo
Criar campanha em `draft` e abrir review sensivel de growth (`campaign_growth`).

### Roles autorizados
- `community_manager`
- `platform_admin`

### Validacao do payload
- `organizationId`, `name`, `description` e `progressivePriceRule` devem conter texto nao vazio apos trim.
- `budget` deve ser um numero finito maior ou igual a zero.
- `startsAt` e `endsAt`, quando enviados, devem ser datas existentes no formato `YYYY-MM-DD`; quando ambas forem enviadas, `endsAt` nao pode anteceder `startsAt`.
- Essas datas definem a janela de disponibilidade publica: inicio e fim inclusivos, comparados como dias de calendario no fuso operacional `America/Fortaleza`. Limite ausente significa janela aberta naquele lado.
- Texto sem limites maximos definidos continua pendente de contrato de produto.
- Corpo JSON acima de 32 KiB retorna `413 payload_too_large` (apÃƒÂ³s autorizaÃƒÂ§ÃƒÂ£o e prÃƒÂ©-requisitos de elegibilidade).

## GET /api/admin/registrations e GET /api/admin/registrations/export

- A listagem e a exportaÃƒÂ§ÃƒÂ£o usam `Cache-Control: private, no-store` por conterem dados pessoais de cadastro.
- O filtro `role` aceita qualquer papel da lista `UserRole`, incluindo `curator` e `affiliate`; papel invÃƒÂ¡lido ÃƒÂ© ignorado como ausÃƒÂªncia de filtro.

- `platform_admin` pode consultar/exportar a fila conforme filtros de status e papel.
- `support_agent` nao pode consultar nem exportar a fila de cadastros; seu escopo operacional aprovado e pedido, tickets e producao/envio.
- Para ambos os GETs: RBAC sem configuracao retorna `503 service_unavailable` antes de consultar/exportar a fila; sem ator autenticado retorna `401 unauthorized`; ator sem papel autorizado retorna `403 forbidden`. Todas essas respostas usam `Cache-Control: private, no-store`.
- A lista retorna somente os campos de metadados usados pela fila (historico de contato e ultima acao), nao metadados arbitrarios do cadastro.
- A exportacao CSV retorna dados pessoais da fila, usa `Cache-Control: private, no-store` e registra ator, papel, filtros, quantidade e limite no audit log. O conteudo exportado nao e copiado para o log.
- A acao `record_reminder` registra um contato manual informado por um operador. Ela nao envia e-mail nem confirma entrega.

## PATCH /api/admin/registrations/:userId/actions

- Corpo JSON limitado a 16 KiB (`413 payload_too_large`); `reason` exige ao menos 5 caracteres apÃƒÂ³s `trim` e aceita no mÃƒÂ¡ximo 4.000 caracteres (`422 validation_error` fora do intervalo).
- Payload: `{ "action": "record_reminder" | "set_status", "reason": "string (5Ã¢â‚¬â€œ4.000 caracteres)", "status?": RegistrationStatus }`.
- `record_reminder` exige `platform_admin`. A acao apenas registra contato e nao envia e-mail.
- `set_status` exige `platform_admin`. Para `approved` ou `active`, o cadastro precisa estar completo e ter aceite vigente aplicavel ao papel.
- Sucesso: `{ "ok": true }`, com `Cache-Control: private, no-store`; a interface recarrega a fila e nÃƒÂ£o precisa do registro completo na resposta da mutaÃƒÂ§ÃƒÂ£o.
- Erros: `401 unauthorized`, `403 forbidden`, `404 not_found`, `413 payload_too_large`, `422 validation_error` (inclui `terms_not_accepted` ou `registration_matrix_incomplete` em `detail`) e `503 registration_validation_unavailable`.

## POST /api/admin/suppliers/integrations/dimona/test

- Exige `platform_admin`; outros atores recebem `403 forbidden`.
- Sucesso: `200 { "ok": true }`.
- Falha de conectividade: `502 { "ok": false, "error": "integration_unavailable" }`.
- O endpoint registra somente metadados do ping; payload externo nao e devolvido nem copiado para o log.

As mutaÃ§Ãµes de campanha exigem ator autenticado e papel/ownership autorizados mesmo quando RBAC estÃ¡ desativado. `community_manager` precisa de cadastro correspondente, `organizationName`, `responsibleName` e aceite vigente `industry_base` para criar campanha, vincular produto ou submeter campanha. Status global `incomplete` sozinho nÃƒÂ£o bloqueia essas aÃƒÂ§ÃƒÂµes. `platform_admin` nÃƒÂ£o precisa de cadastro comunitÃƒÂ¡rio.
Enquanto `industry_base` estiver suspenso, a criacao, a submissao e os vinculos de produto por `community_manager` com os campos de cadastro exigidos retornam `403 term_not_published` antes das mutacoes; `terms_not_accepted` passa a ser aplicavel depois da publicacao.

### Erros esperados para `community_manager`
| Codigo | Erro | Quando ocorre |
| --- | --- | --- |
| 403 | `terms_not_accepted` | aceite `industry_base` vigente ausente |
| 422 | `registration_required` | registro ausente ou role incompatÃƒÂ­vel |
| 422 | `registration_action_requirements_incomplete` | campos exigidos ausentes (`missingFields`) |
| 503 | `registration_validation_unavailable` | fonte do registro ou do aceite indisponÃƒÂ­vel |

`DELETE /api/campaigns/:id/products` e `POST /api/campaigns/:id/close` continuam disponÃƒÂ­veis ao dono autorizado sem aceite vigente, pois reduzem atividade.

### Machine consumida
- Machine: `campaign`
- Transicao: `none -> draft`

### Evento emitido
- `campaign.created`
- `impact_review_notify.created_pending`

### AuditLog
Obrigatorio: sim

### PersistÃƒÂªncia
- `PAYMENT_PERSISTENCE=mysql`: `campaigns` ÃƒÂ© a fonte oficial.
- modo local/QA explicitamente declarado: usa o store local correspondente.
- nÃƒÂ£o existe fallback silencioso de MySQL para `.tmp-store`.

---

## POST /api/campaigns/:id/submit

Precondition confirmed in the handler: at least one linked `CatalogItem` must currently have `publicationStatus=published`; otherwise the route returns `409 invalid_transition` with `detail=campaign_requires_published_product`.

### Objetivo
Submeter campanha para revisao.

### Roles autorizados
- `community_manager`
- `platform_admin`

### Machine consumida
- Machine: `campaign`
- Transicao: `draft|rejected -> pending_review`
- A campanha deve ter ao menos um `CatalogItem` vinculado que esteja `published`; caso contrario, retorna `409 invalid_transition` com `detail=campaign_requires_published_product`.

### Evento emitido
- `campaign.submitted`

### AuditLog
Obrigatorio: sim

### Autoridade de distribuiÃƒÂ§ÃƒÂ£o
- `Campaign` guarda estado, owner, regra progressiva e janela da campanha.
- `CampaignProduct` guarda somente o vÃƒÂ­nculo com `CatalogItem` e ÃƒÂ© ÃƒÂºnico por `(campaignId, catalogItemId)`.
- a vitrine pÃƒÂºblica exige `campaign.status=active`, estar dentro da janela inclusiva `startsAt`/`endsAt` (fuso `America/Fortaleza`), vÃƒÂ­nculo existente e `CatalogItem.publicationStatus=published`.
- o nome, preÃƒÂ§o, mÃƒÂ­dia, variantes e publicaÃƒÂ§ÃƒÂ£o do produto nÃƒÂ£o sÃƒÂ£o duplicados em campanha.

---

## POST /api/campaigns/:id/products

O corpo JSON tem limite de 32 KiB (`413 payload_too_large`). `community_manager` precisa de cadastro, `organizationName`, `responsibleName` e aceite vigente `industry_base` em qualquer modo; corpo malformado ou identificador invalido retorna `422 validation_error`, campanha/item inexistente retorna `404`, e campanha nao mutavel ou item nao publicado retorna `409 invalid_transition`.
Enquanto `industry_base` estiver suspenso, a acao de vinculo do gestor com os campos de cadastro exigidos retorna `403 term_not_published` antes de alterar a campanha.
Respostas de sucesso de `POST /api/campaigns`, mutaÃƒÂ§ÃƒÂµes de estado da campanha e operaÃƒÂ§ÃƒÂµes de vÃƒÂ­nculo de produto enviam `Cache-Control: private, no-store`.

### Objetivo
Vincular um `CatalogItem` publicado ÃƒÂ  campanha ainda mutÃƒÂ¡vel.

### PersistÃƒÂªncia
- `PAYMENT_PERSISTENCE=mysql`: tabela `campaign_products`.
- modo local/QA explicitamente declarado: store local correspondente.
- vÃƒÂ­nculo repetido ÃƒÂ© idempotente e retorna `reused=true`.

### Regras
- item inexistente retorna `catalog_item_not_found`.
- item nÃƒÂ£o publicado ou campanha bloqueada retorna `invalid_transition`.
- a operaÃƒÂ§ÃƒÂ£o emite `campaign.product_linked` quando cria vÃƒÂ­nculo novo.
- The response `link.item` preserves base `price` and adds `displayPrice` using the shared catalog variant-display rule; this field is presentation-only and does not alter campaign linking or order totals.

---

## GET /api/campaigns e GET /api/campaigns/:id

The detail readiness exposes `hasPublishedLinkedProducts` and `publishedProductCount`; `canSubmit` and `canActivate` require a currently published linked item. `campaign.productCount` remains the raw number of links.

- Respostas de sucesso enviam `Cache-Control: private, no-store`; os dados retornados dependem do papel e ownership, e podem incluir orÃƒÂ§amento autorizado.

### AutorizaÃƒÂ§ÃƒÂ£o e escopo
- As leituras operacionais de lista, detalhe e produtos vinculados exigem ator autenticado e papel/ownership autorizado em todos os modos de RBAC; sem ator retornam `401` e papel sem permissao retorna `403`. A leitura publica usa `/api/campaigns/:id/public`.
- A coleÃƒÂ§ÃƒÂ£o aceita `status` e `organizationId`; `community_manager` recebe somente campanhas prÃƒÂ³prias. Resultados tambÃƒÂ©m sÃƒÂ£o filtrados pela permissÃƒÂ£o de leitura da campanha.
- A coleÃƒÂ§ÃƒÂ£o retorna `campaigns` com `productCount` e resumo da revisÃƒÂ£o de governanÃƒÂ§a (`reviewId`, `status`, `dueAt`, `updatedAt`, `decisionReason`).
- `budget` sÃƒÂ³ ÃƒÂ© retornado a `platform_admin` e ao `community_manager` dono, tanto na coleÃƒÂ§ÃƒÂ£o, detalhe e leitura de produtos. Curadoria nÃƒÂ£o recebe esse campo; `progressivePriceRule` permanece visÃƒÂ­vel para permitir a revisÃƒÂ£o de impacto de growth.
- No detalhe, `readiness.isPublicStorefrontLive` requer status `active` e janela de datas aberta; datas invÃƒÂ¡lidas ou campanha fora do perÃƒÂ­odo produzem `false` e blocker `PUBLIC_STOREFRONT_OFFLINE`.
- No detalhe, cada `linkedProducts[].item` preserva `price` base e inclui `displayPrice`, calculado pela regra compartilhada de apresentaÃƒÂ§ÃƒÂ£o do catÃƒÂ¡logo; ÃƒÂ© um campo de apresentaÃƒÂ§ÃƒÂ£o e nÃƒÂ£o altera valores de pedido.
- Campanha inexistente retorna `404`.

## GET/DELETE /api/campaigns/:id/products

`DELETE` limita o corpo JSON a 32 KiB (`413 payload_too_large`); corpo malformado ou invalido retorna `422 validation_error`.

- A resposta de sucesso do `GET` envia `Cache-Control: private, no-store` porque inclui campanha, vÃƒÂ­nculos e dados de catÃƒÂ¡logo sob escopo privado.

- `GET` exige leitura da campanha e retorna `campaign` e seus `links`, cada um com projeÃƒÂ§ÃƒÂ£o do item de catÃƒÂ¡logo (ou `item: null` se o item nÃƒÂ£o existir). Respostas: `401`, `403`, `404`.
- Each `links[].item` preserves base `price` and includes `displayPrice` using the same catalog presentation rule as the public catalog list and storefront.
- A propriedade `campaign` omite `budget` para atores sem acesso financeiro (curadoria incluÃƒÂ­da); `platform_admin` e dono `community_manager` recebem o valor.
- `DELETE` exige que o ator possa gerir produtos da campanha e que ela esteja em `draft`, `rejected` ou `paused`. Recebe `{ "catalogItemId": "..." }`; corpo invÃƒÂ¡lido retorna `422`, campanha nÃƒÂ£o editÃƒÂ¡vel retorna `409` (`campaign_products_locked`), vÃƒÂ­nculo ausente retorna `404`.
- RemoÃƒÂ§ÃƒÂ£o registra `campaign.product_unlinked`. Donos autorizados podem remover produtos sem consentimento atual para reduzir atividade; a regra ÃƒÂ© intencional e tambÃƒÂ©m se aplica ao fechamento pelo dono.

## POST /api/campaigns/:id/reject, /pause, /close e /cancel

- `reject`: `platform_admin` ou `curator`; exige ator autenticado e `{ "reason": "..." }`, transição `pending_review -> rejected`; payload inválido `422`, campanha inexistente `404`, estado inválido `409`, mesmo com RBAC desativado.
- Rejeicao direta checa Campaign e ImpactReview pendente antes de mutar. Se houver revisao pendente, retorna 409 invalid_transition com detail=impact_review_pending e reviewId; a decisao segue pela rota canonica de ImpactReview, sem conceder autoridade de decisao ao curator.
- Falhas de leitura, escrita ou AuditLog retornam 503 campaign_persistence_unavailable; o AuditLog pode falhar apos o status chegar a rejected, e retry nao repara o evento. Checagem de review e transicao continuam nao atomicas; concorrencia com submissao/review fica para fase de persistencia.
- `pause`: `platform_admin` ou `curator`; exige ator autenticado; transição `active -> paused`.
- `close`: `platform_admin` ou dono `community_manager`; exige ator autenticado; transições `active|paused -> closed`. Não exige consentimento atual do dono.
- `cancel`: somente `platform_admin`; exige ator autenticado e `{ "reason": "..." }`, transições `active|paused -> cancelled`.
- Todas exigem sessÃƒÂ£o sob RBAC (`401`), negam papel/escopo (`403`), registram AuditLog em sucesso e retornam `409` para transiÃƒÂ§ÃƒÂ£o invÃƒÂ¡lida. `reject` e `cancel` retornam `422` para motivo ausente/invÃƒÂ¡lido; as rotas de status retornam `404` para campanha inexistente.

---

- Approve/pause/reject success responses apply the actor-aware campaign projection; curator does not receive campaign budget.
## GET /api/campaigns/:id/public

### Objetivo
Resolver o estado pÃƒÂºblico da campanha sem misturar catÃƒÂ¡logo editorial com estado de distribuiÃƒÂ§ÃƒÂ£o.

### Estados
- `active`: campanha com status `active` dentro da janela configurada; produtos sÃƒÂ£o filtrados por vÃƒÂ­nculo e publicaÃƒÂ§ÃƒÂ£o do catÃƒÂ¡logo.
- `inactive`: status diferente de `active`, antes do inÃƒÂ­cio, apÃƒÂ³s o fim ou datas configuradas invÃƒÂ¡lidas; retorna somente estado e mensagem genÃƒÂ©rica, sem resumo, regra de preÃƒÂ§o, datas ou produtos. A pÃƒÂ¡gina pÃƒÂºblica correspondente ÃƒÂ© genÃƒÂ©rica e `noindex,follow`.
- `not_found`: campanha inexistente; retorna somente estado e mensagem genÃƒÂ©rica.
- Todas as respostas desta rota, inclusive `404`, enviam `Cache-Control: no-store`; status e janela alteram quais detalhes podem ser exibidos.
- Somente `active` dentro da janela inclui resumo, storefront e produtos. Na loja, `/shop?campaignId=...` para campanha inativa ou fora da janela nÃƒÂ£o envia identificador solicitado, nome, organizaÃƒÂ§ÃƒÂ£o, regra de preÃƒÂ§o ou contexto de campanha ao cliente; a pÃƒÂ¡gina recebe apenas estado e mensagem genÃƒÂ©rica.

---

## POST /api/campaigns/:id/approve

For `pending_review` or `paused` campaigns, activation also requires at least one currently published linked item; otherwise the route returns `409 invalid_transition` with `detail=campaign_requires_published_product`.

### Objetivo
Aprovar campanha e ativar, respeitando bloqueio de review sensivel.

O status `active` pode ser definido antes do inicio programado; a vitrine publica so fica disponivel dentro da janela inclusiva configurada.

### Roles autorizados
- `platform_admin`
- `curator`

### Projecao da resposta
- A resposta de sucesso projeta a campanha pelo papel; curadoria nao recebe `budget`.

### Machine consumida
- Machine: `campaign`
- Transicao: `pending_review|paused -> active`

### Regras obrigatorias
- Bloquear quando existir `impact_review_pending`.
- Bloquear quando ultimo review sensivel estiver `rejected`.
- Ativacao inicial (`pending_review -> active`) e reativacao (`paused -> active`) exigem ultima ImpactReview existente e `approved`. Ausencia retorna `409 invalid_transition` com `detail=impact_review_required`; outro estado nao aprovado retorna `409` antes de consultar produto ou mudar status.

### Evento emitido
- `campaign.approved` ou `campaign.reactivated`

### AuditLog
Obrigatorio: sim

### Artist term publication gate (current)
`artist_base` is suspended until approved, versioned text is available to read. `POST /api/terms/accept` returns `409 term_not_published`; artist artwork submission returns `403 term_not_published`. Legacy acceptance does not satisfy current action eligibility. Signup/profile correction remain available, but the general store-policy checkbox is not an artist-term acceptance.

## 04A · Sessão experimental local

Sob `/api/experimental/session`, apenas no perfil exclusivo, JSON privado sem cache. GET `/terms` consulta o termo e o aceite próprio. POST exige confirmação explícita da versão e conteúdo vigentes. Criação 201 e repetição 200. Somente A escreve. Sessão ausente 401, B sem escrita 403.

POST `/orders` exige Idempotency-Key UUID e o [contrato](../lib/p04-contract.ts) de revisão, intenções, prova, condições, aceite e confirmação. Criação 201, repetição idêntica 200 e divergência 409. Estrutura inválida 400, seleção incompatível 422. GET `/orders/attempts/[key]` e `/orders/[orderId]` devolvem comprovante do titular ou 404. Em erro de dependência ou resposta incerta, preservar a tentativa e consultar antes de reenviar. Ver [jornada](almanaque/08-JORNADAS-E-CONTRATOS.md).

### 04B · Recuperação pelo titular

O perfil local 04B acrescenta GET `/api/experimental/session/orders` sem parâmetros. A sessão revalidada determina o titular. HTTP 200 entrega o recibo da única vaga desta execução. Ausência e pedido de outra conta têm o mesmo 404. Sessão inválida retorna 401, origem ou consulta indevida 403 e indisponibilidade ou inconsistência interna 503. Respostas privadas sem cache compartilhado. Nunca inferir ausência de uma falha. Sem busca pública ou consulta global.

As respostas de criação e consulta projetam o registro congelado. `orderId`, `confirmedAt`, `termsVersion`, versão da oferta (`version`), moeda, linhas com cor, tamanho, SKU, quantidade e valores em centavos, subtotal, frete, total, dias e identificação experimental. Não expor chave, hash, dono ou sessão. Preservar a leitura por ID e tentativa. Em GET por chave, `X-Cart-Revision` opcional exige a revisão original quando informado, com 409 em divergência.

Consultar o recibo não altera o carrinho nem cria novos registros. Para reconciliar uma tentativa local, consultar pela chave com a revisão e pelo titular. Em caso de outro vencedor, mostrar o recibo e preservar os itens. Somente duas ausências definitivas permitem oferecer reenvio explícito da mesma tentativa. Um resultado contraditório ou incerto mantém a tentativa protegida.
