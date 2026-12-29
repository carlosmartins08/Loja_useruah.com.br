# 05 · Dados e persistência

Para descobrir onde uma informação deveria estar, identifique o produtor, o leitor e o adaptador selecionado naquela execução.

| Informação | Produtor ou leitor | Ponto de atenção |
|---|---|---|
| C1 · rascunho | [Store MySQL](../../lib/catalog-item-store.ts) e [prova](../../scripts/qa/qa-c1.mjs) | Grade e contexto experimental d2 versão 1 em variants_json. Unicidade na grade. Leitura estrita preserva JSON como texto até decodificar uma vez. Sem migração nova ou atualização de item existente. |
| Item publicado | [Catálogo](../../lib/catalog-item-store.ts) | Conferir `publication_status` e a projeção usada na loja |
| Participação em campanha | [Vínculos](../../lib/campaign-product-store.ts) e [campanha](../../lib/campaign-store.ts) | Um vínculo sozinho não prova que a campanha esteja disponível |
| Carrinho | [Contexto](../../context/CartContext.tsx) e [chaves locais](../../lib/cart-storage.ts) | Separar convidado, conta e carrinho legado do navegador |
| Pedido | [Store de pedidos](../../lib/order-store.ts) | Distinguir tentativa de criação, pedido persistido e repetição da solicitação |

## Reconstrução do esquema declarado

Consulte a [inicialização SQL](../../infra/mysql/init/001_payments.sql) e a sequência de [distribuição](../../infra/mysql/migrations/002_distribution_authority.sql), [idempotência](../../infra/mysql/migrations/003_order_creation_idempotency.sql) e [outbox](../../infra/mysql/migrations/004_payment_approved_outbox.sql). Procure também alterações posteriores ao `CREATE TABLE`, como a inclusão de `pricing_policy_json`.

Em D3, a conta da aplicação só lê. O migrador valida servidor, usuário, banco e versão antes de adquirir a trava na mesma conexão. Compare SHA-256 dos bytes dos SQLs com a árvore aprovada, pois o Git pode normalizar CRLF sem denunciar diferença no diff. Consulte o [procedimento D3](../LOCAL_DOCKER_DATABASE_RUNBOOK.md).

Confira a escolha do [runtime MySQL](../../lib/mysql-runtime.ts) e os caminhos de [armazenamento local](../../lib/dev-store.ts) no módulo em questão. A presença dos scripts demonstra a estrutura prevista. A versão aplicada e os dados reais exigem evidência do ambiente autorizado. Nunca incluir registros pessoais ou valores de configuração nas provas.

[Índice](README.md) · [Próximo capítulo](06-INFRAESTRUTURA.md)
