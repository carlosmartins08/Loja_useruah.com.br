# Registro de evidências e ponte para o histórico

Para retomar uma missão, consultar a [frente ativa](ACTIVE_FRONT.md) e o [gatilho de retomada](NEXT_SESSION_TRIGGER.md). Este índice não define a próxima tarefa nem autoriza liberação.

## Evidências posteriores exigidas por controles

Quando um controle exigir este caminho, incluir aqui somente data, PR ou versão, ambiente, resultado, limite e referência à prova. A seção serve à rastreabilidade. Para escopo e autorização, consultar a [classificação](DOCS_CLASSIFICATION.md).

Em PR crítica, seguir a seção 9 do [modelo de governança](PR_TEMPLATE_EXECUTION_GOVERNANCE.md). Uma exigência de prova P0, KPI ou homologação continua válida. Um registro de outra versão não atende ao controle atual.

### 23/12/2026 · Missão I · B2 e continuidade

- GitHub · [PR nº 2](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/2) com a nº 3 incorporada. B2 aceita em `ee7f1fd` (pais `88804f9` e `ed97c13`). [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/51297271653) aprovada em ambiente descartável. Plano Mestre v0.40 § 57. Sem homologação comercial.
- [PR nº 4](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/4) · A [falha de catálogo](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/50927768246) de `2ca96ef` não se reproduziu após incorporar a main em `2ae126b`. Passaram 17 testes locais de roteamento, inventário e fronteira financeira. Consultar a PR para a CI e a revisão do HEAD final.
- DB4 · Matriz local `db4.tsv` atualizada sem acessar bancos. Persistem as diferenças históricas em `order_creation_idempotency`, `payment_approved_outbox` e `payments.provider`. Investigar `mysql_runtime_initialization_failed` e `mysql_runtime_unavailable` apenas na fase descartável sob D3. MySQL, JSON e SQLite representam fontes distintas.

### Preparação de H1 · somente leitura, base `ee7f1fd`

- De `306247f`, adaptar os testes de opções e acessibilidade a `lib/product-page-data.ts`. Verificar opções ausentes ou vazias, ausência de seletores inventados e tamanho cadastrado Único. A primeira variante disponível serve à exibição e não comprova SKU.
- Na árvore de `7aba6d7`, aproveitar os cenários de compra suspensa, oferta estruturada, ausência de navegação e preservação do carrinho legado. Usar a prontidão atual. Não incorporar as alterações de termos nem recriar o módulo antigo de disponibilidade.
- Preservar os testes atuais de snapshots e adaptar os cenários de isolamento e mesclagem no login. Os testes antigos usam funções ausentes na base. Manter a recusa 409 por `sku_mapping_unavailable` antes da leitura do pedido e as recusas de variante inexistente ou sem estoque. Nenhum teste histórico incorporado nesta etapa.

## Histórico

- [Ciclo de agosto de 2026](archive/EXECUTION_TRACKING_HISTORY_2026-08-03.md). O retrato anterior foi preservado integralmente.
- Historico narrativo completo foi arquivado em `docs/archive/EXECUTION_TRACKING_HISTORY_2026-06-17.md`.
- Mencoes historicas a `/admin/support`, `/admin/production`, `/admin/finance/payouts` e `/finance/dashboard` sao apenas contexto e nao autorizam patch nem definem superficie viva.
