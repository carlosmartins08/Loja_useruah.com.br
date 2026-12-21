# 08 · Jornadas e contratos

## Produto publicado → variante → carrinho → pedido

**Pergunta de retomada** — um produto aparece no detalhe. Qual evidência ainda falta para permitir a compra?

| Etapa | Entrada e saída observáveis na base inicial | Evidência |
|---|---|---|
| Publicar | O ID do item chega ao handler, que verifica permissão e pré-condições antes de publicar | [Handler](../../lib/catalog-item-publish-handler.ts) e [testes de publicação](../../tests/catalog-item-publish-handler.test.mjs) |
| Consultar | A loja filtra itens publicados e resolve a campanha. A consulta do detalhe distingue item ausente de contexto de campanha inválido | [Loja](../../lib/shop-products.ts) e [detalhe](../../lib/product-page-query.ts) |
| Exibir | `selectCatalogDisplayVariant` prefere a primeira variante em estoque e usa a primeira disponível na lista como alternativa. Uma lista vazia resulta em `null` | [Seleção](../../lib/catalog-presentation.ts) e [preço exibido](../../tests/catalog-presentation.test.mjs) |
| Escolher | Cor e tamanho precisam determinar uma variante vendável única. A escolha para exibição não demonstra essa relação | [Interface do produto](../../components/product/ProductPageView.tsx) e [guarda da compra](../../lib/product-purchase-readiness.ts) |
| Transportar | O carrinho separa as linhas por usuário. Com a compra bloqueada, o checkout mostra “Compra indisponível” nas etapas anteriores à confirmação. A serialização de `item.variantId` fica após essa interrupção | [Mesclagem](../../lib/cart-storage.ts) e [checkout](../../components/checkout/CheckoutPageView.tsx) |
| Criar | `POST /api/orders` verifica ator, papel e disponibilidade antes de interpretar o corpo | [Rota](../../app/api/orders/route.ts) e [contratos](../API_CONTRACTS.md) |

### Como interpretar uma recusa

Se uma chamada chegar diretamente à API, ausência de ator leva a `401` e papel diferente de cliente a `403`. Para um cliente, a guarda retorna `409` com `purchase_temporarily_unavailable` e detalhe `sku_mapping_unavailable`. Nesse caminho, a rota ainda não leu os itens. Investigar a gravação do pedido ou o provedor de pagamento seria prematuro.

O [teste da guarda](../../tests/product-purchase-readiness.test.mjs) verifica o retorno do helper e a posição da verificação no código. Para demonstrar uma compra positiva, ainda é preciso rastrear combinações distintas até os IDs recebidos pelo servidor e comprovar a criação em ambiente autorizado. Cobrir também combinação inexistente, ambígua e esgotada. Consulte a [leitura de maturidade](09-MATRIZ-DE-MATURIDADE.md) antes de planejar essa execução.

[Índice](README.md) · [Próximo capítulo](09-MATRIZ-DE-MATURIDADE.md)
