# 02 · Arquitetura

A [arquitetura técnica](../ARCHITECTURE.md) descreve as fronteiras. O [mapa do código](../CODEBASE_MAP.md) localiza módulos. Siga um dos dois caminhos conforme o sintoma.

## Leitura da vitrine

A [home](../../app/page.tsx) e a [loja](../../app/shop/page.tsx) chamam diretamente `getPublishedShopProducts` no servidor. A primeira seleciona destaques. A segunda recebe também o estado da campanha. A [página de detalhe](../../app/product/[id]/page.tsx) usa uma [consulta própria](../../lib/product-page-query.ts). Um teste de listagem cobre apenas parte dessa superfície.

## Escrita de um pedido

A [interface do checkout](../../components/checkout/CheckoutPageView.tsx) prepara a solicitação. A [rota de pedidos](../../app/api/orders/route.ts) identifica o ator e verifica a disponibilidade de compra antes de ler o corpo. O [armazenamento de pedidos](../../lib/order-store.ts) está depois dessas verificações. Para investigar um erro, localize primeiro o retorno que interrompeu a chamada.

Ao revisar permissões, confronte o acesso visual com a [política de acesso](../../lib/access-control.ts) e o handler efetivamente chamado. Considere separadamente o papel, a posse do recurso e os campos devolvidos ao cliente.

[Índice](README.md) · [Próximo capítulo](03-MAPA-DE-DEPENDENCIAS.md)
