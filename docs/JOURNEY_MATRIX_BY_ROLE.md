# Journey Matrix by Role

Data de revisao: 2026-06-18  
Owner: Produto + UX + Engenharia

## Objetivo
Garantir que cada papel execute suas acoes essenciais sem atrito, com regras de UX coerentes por ambiente.

## Visitor (nao autenticado)
- Objetivo: descobrir catalogo e iniciar compra com confianca.
- Acoes essenciais:
  - navegar em `/`, `/shop`, `/product/[id]`, `/category/[slug]`
  - adicionar item ao carrinho
  - iniciar checkout e ser redirecionado para login sem quebra
- Falhas criticas a evitar:
  - promo em contexto errado
  - bloqueio sem mensagem clara

## Customer
- Objetivo: comprar, acompanhar e resolver pendencias de pos-compra.
- Acoes essenciais:
  - login
  - checkout (`order -> payment`)
  - acompanhar status em `/account/orders`
  - abrir ticket de suporte em caso de problema
- Falhas criticas a evitar:
  - status inconsistente entre pagamento/producao/envio
  - mensagem transacional confusa

## Artist
- Objetivo: acompanhar impacto autoral sem espelhar a jornada do cliente.
- Acoes essenciais:
  - abrir `/artist` como home canonica
  - revisar portfolio em `/artist/portfolio`
  - acompanhar pedidos vinculados em `/artist/orders`
- Falhas criticas a evitar:
  - reaproveitar copy ou CTA da conta do cliente
  - ledger autoral responder com superficie bloqueada por papel

## Community Manager
- Objetivo: operar campanhas e receita da comunidade com ownership claro.
- Acoes essenciais:
  - abrir `/community` como home canonica
  - gerir campanhas em `/community/campaigns`
  - acompanhar ledger e payout em `/community/revenue`
- Falhas criticas a evitar:
  - campanha de outra comunidade aparecer na lista
  - dashboard apontar para jornada de cliente bloqueada

## Affiliate
- Objetivo: operar links e leitura de performance sem depender de namespace de cliente.
- Acoes essenciais:
  - abrir `/affiliate` como home canonica
  - consultar inventario em `/affiliate/links`
  - acessar politicas e diretrizes sem redirecionamento quebrado
- Falhas criticas a evitar:
  - dashboard apontar para `/account/*` ou superficie financeira bloqueada
  - CTA de divulgacao cair em namespace fora do papel

## Supplier
- Objetivo: operar carteira, producao e expedicao sem escapar do ownership estrito.
- Acoes essenciais:
  - abrir `/supplier` como home canonica
  - revisar pedidos em `/supplier/orders`
  - operar fila em `/supplier/production`
  - registrar rastreio em `/supplier/shipments`
- Falhas criticas a evitar:
  - ocultar as linhas proprias do fornecedor em pedidos compartilhados
  - permitir mutacao/endereco de pedido sem ownership unico do fornecedor

## Curator
- Objetivo: resolver fila editorial e encaminhar risco cross-role na superficie certa.
- Acoes essenciais:
  - abrir `/curation` como home canonica
  - revisar fila em `/curation/artworks`
  - acessar governanca em `/admin/impact-reviews`
- Falhas criticas a evitar:
  - tratar `/admin` como home do papel
  - misturar fila editorial com governanca operacional ampla

## Platform Admin
- Objetivo: configurar operacao sem dependencia de dev.
- Acoes essenciais:
  - abrir `/admin` como home canonica
  - gerir conectores de pagamento
  - definir gateway padrao e rollback
  - consultar trilha de auditoria
  - transitar por superficies operacionais canonicas sem depender de alias legado
- Falhas criticas a evitar:
  - acao critica sem rastreabilidade
  - necessidade de env flag para operacao de negocio

## Support Agent
- Objetivo: resolver chamados com contexto operacional limitado ao pedido e ao atendimento.
- Acoes essenciais:
  - abrir `/support` como home canonica
  - consultar `/support/tickets`
  - abrir contexto do pedido com status de pedido, producao/envio e mensagens do ticket
  - responder ticket com transicao correta
- Falhas criticas a evitar:
  - acesso a dados fora de escopo RBAC
  - prometer ou expor dados financeiros fora do escopo de atendimento

## Finance Admin
- Objetivo: decidir payout, reconciliacao e risco sem ambiguidade de superficie.
- Acoes essenciais:
  - abrir `/finance` como home canonica
  - executar fila de payout em `/finance/payouts`
  - revisar somente itens do dominio financeiro em `/admin/impact-reviews`
- Falhas criticas a evitar:
  - dashboard apontando para alias legado
  - decisao financeira sem trilha de risco

## Production Operator
- Objetivo: executar producao e envio com seguranca.
- Acoes essenciais:
  - abrir `/production` como home canonica
  - iniciar producao em estado valido
  - enviar pedido com tracking + carrier
  - registrar evento auditavel
- Falhas criticas a evitar:
  - transicao invalida sem bloqueio
  - envio sem rastreio
  - CTA do dashboard apontar para namespace bloqueado

## Evidencia de jornadas — gates atuais
- `qa:role:journeys`, `qa:role:closure` e `qa:base:roles` nao devem ser tratados como evidencia global vigente sem revisar o escopo atual do script e seu estado no `package.json`.
- `qa:role:closure` e `qa:base:roles` estao explicitamente em quarentena/fail-fast por misturarem dominios e evidencias heterogeneas; nao os executar como prova de fechamento por papel.
- A suite `qa:role:journeys` inclui `finance_admin`; durante a auditoria nao financeira, nao executa-la como gate isolado ate que exista recorte seguro por dominio.
- A evidencia de jornada deve ser decomposta em gates pequenos, com papeis, rotas e APIs declarados, excluindo pagamentos, financeiro e persistencia quando a frente ativa exigir.
- Esta matriz descreve objetivos de produto por papel; os gates citados acima sao historicos/nao elegiveis como prova da cobertura atual.

## Regras especificas de cadastro e elegibilidade
- `incomplete` descreve completude do cadastro e nao bloqueia todas as operacoes automaticamente.
- Endpoints de criacao/submissao verificam seus pre-requisitos e consentimentos por acao; `blocked` e `paused` dependem de enforcement por estado persistido, registrado para a fase final.

## Regras transversais
- Mensagens operacionais devem priorizar clareza sobre marketing.
- Promocao/componente de comportamento nao aparece em ambiente operacional.
- Fallback obrigatorio para copy com variavel dinamica.
