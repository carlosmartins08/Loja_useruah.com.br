# 08 · Jornadas e contratos

## Produto publicado → variante → carrinho → pedido

**Pergunta de retomada** — um produto aparece no detalhe. Qual evidência ainda falta para permitir a compra?

| Etapa | Entrada e saída observáveis na base inicial | Evidência |
|---|---|---|
| Publicar | O ID do item chega ao handler, que verifica permissão e pré-condições antes de publicar | [Handler](../../lib/catalog-item-publish-handler.ts) e [testes de publicação](../../tests/catalog-item-publish-handler.test.mjs) |
| Consultar | A loja filtra itens publicados e resolve a campanha. A consulta do detalhe distingue item ausente de contexto de campanha inválido | [Loja](../../lib/shop-products.ts) e [detalhe](../../lib/product-page-query.ts) |
| Exibir | `selectCatalogDisplayVariant` prefere a primeira variante em estoque e usa a primeira disponível na lista como alternativa. Uma lista vazia resulta em `null` | [Seleção](../../lib/catalog-presentation.ts) e [preço exibido](../../tests/catalog-presentation.test.mjs) |
| Escolher | Grupos sem cadastro exibem “sob consulta”. Cor e tamanho precisam determinar uma variante vendável única. A escolha para exibição não demonstra essa relação | [Interface do produto](../../components/product/ProductPageView.tsx) e [guarda da compra](../../lib/product-purchase-readiness.ts) |
| Resolver em memória (S1) | Uma grade por `catalogItemId`. O par exato `colorId` e `sizeId` identifica a variante interna e seu SKU. Tanto `available` quanto `sold_out` preservam a identidade. Nenhum autoriza compra. | [Contrato](../../lib/product-variant-resolution.ts) e [prova D2](../../tests/product-variant-resolution.test.mjs) |
| Transportar | O carrinho usa chaves por usuário. A [recuperação local](#recuperação-local) isola revisões visitantes. Com a compra bloqueada, o checkout mostra “Compra indisponível” nas etapas anteriores à confirmação. A serialização de `item.variantId` fica após essa interrupção | [Mesclagem](../../lib/cart-storage.ts) e [checkout](../../components/checkout/CheckoutPageView.tsx) |
| Criar | `POST /api/orders` verifica ator, papel e disponibilidade antes de interpretar o corpo | [Rota](../../app/api/orders/route.ts) e [contratos](../API_CONTRACTS.md) |

### Limites da resolução experimental

A projeção da vitrine depende da ordem da lista. As cores vêm das imagens e os tamanhos do merchandising. Por isso, inferir um SKU pelo rótulo, pela posição ou pelo `variantId` legado perderia a relação com a escolha. O ensaio usa uma função pura e dados sintéticos apenas nos testes, sem alterar o cadastro persistente.

A seleção exige IDs exatos, sem espaços externos. A grade inteira precisa ter linhas válidas e estoque booleano. Duplicidades de ID de variante, SKU ou par de dimensões invalidam a grade, nessa prioridade. Uma grade pode ter lacunas. Um par ausente resulta em `rejected` com `combination_not_found`, sem substituição. A unicidade vale dentro do produto. A relação com códigos externos e a validação da oferta exigem provas próprias. A loja e a API continuam sob a guarda de compra.

### Recuperação local

A hidratação distingue ausência, vazio válido, leitura indisponível e conteúdo inválido. Só uma revisão visitante nova e identificável pode entrar na conta. As chaves antigas ruah-cart e ruah-cart:guest:v1 permanecem isoladas. Os carrinhos de conta continuam em v1.

O [provider](../../context/CartContext.tsx) serializa operações com Web Locks. Sem exclusividade, permite somente leitura. Uma reserva vinculada à conta por token opaco retira a revisão da circulação antes da soma. O recibo na conta evita somá-la novamente. A limpeza só ocorre após confirmação. Uma sessão posterior da mesma conta retoma a reserva, inclusive quando há outro visitante ativo.

Se a gravação falha, a edição fica em memória apenas na sessão atual. Se a gravação termina e a releitura falha, a aba compara a nova revisão com o armazenamento tanto ao receber uma notificação quanto antes de editar sob a trava. Se essa revisão visitante desapareceu, a aba não reaproveita seus itens. Antes da notificação, uma nova adição pode iniciar um carrinho vazio, sem repetir a revisão anterior.

Quando a revisão visitante sem confirmação já foi consumida, a primeira operação sob a trava pode descobrir o consumo antes do evento entre abas. Nos dois caminhos, descartar remoção, mudança de quantidade e limpeza da revisão antiga. Preservar somente as adições já enfileiradas pelo mesmo visitante, mesmo quando uma edição obsoleta chegou primeiro. A troca de sessão invalida a fila anterior.

O isolamento vale para clientes cooperantes na mesma origem. Não protege contra leitura direta do armazenamento, limpeza pelo navegador ou escrita de abas antigas. Para 03B, repetir as duas ordens de edição e adição com notificações imediatas e atrasadas, usando as [regressões da fila](../../tests/cart-provider-recovery.test.mjs) e o [ensaio entre abas](../../tests/cart-provider-browser.mjs).

### Como interpretar uma recusa

Se uma chamada chegar diretamente à API, ausência de ator leva a `401` e papel diferente de cliente a `403`. Para um cliente, a guarda retorna `409` com `purchase_temporarily_unavailable` e detalhe `sku_mapping_unavailable`. Nesse caminho, a rota ainda não leu os itens. Investigar a gravação do pedido ou o provedor de pagamento seria prematuro.

O [teste da guarda](../../tests/product-purchase-readiness.test.mjs) verifica o retorno do helper e a posição da verificação no código. O [teste do POST](../../tests/order-purchase-guard.test.mjs) executa a rota com dependências isoladas e verifica as três recusas antes da leitura do corpo. Para demonstrar uma compra positiva, ainda é preciso rastrear combinações distintas até os IDs recebidos pelo servidor e comprovar a criação em ambiente autorizado. Cobrir também combinação inexistente, ambígua e esgotada. Consulte a [leitura de maturidade](09-MATRIZ-DE-MATURIDADE.md) antes de planejar essa execução.

[Índice](README.md) · [Próximo capítulo](09-MATRIZ-DE-MATURIDADE.md)
