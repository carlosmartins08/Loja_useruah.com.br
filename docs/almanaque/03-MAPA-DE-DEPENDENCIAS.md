# 03 · Mapa de dependências

Parta do símbolo alterado. Procure importadores e consumidores, inclusive URLs montadas e identificadores usados entre módulos. Cada linha abaixo é um caminho de investigação.

| Origem | Dependentes a conferir | Prova localizada |
|---|---|---|
| [Apresentação de variante](../../lib/catalog-presentation.ts) | [Projeção da loja](../../lib/shop-products.ts), cartão e detalhe | [Seleção e preço](../../tests/catalog-presentation.test.mjs) |
| [Disponibilidade de campanha](../../lib/campaign-availability.ts) | Consulta pública e filtro da vitrine | [Janela](../../tests/campaign-availability.test.mjs) e [resposta pública](../../tests/public-campaign-handler.test.mjs) |
| [Armazenamento do carrinho](../../lib/cart-storage.ts) | [Contexto do carrinho](../../context/CartContext.tsx), troca de conta e checkout | [Mesclagem](../../tests/cart-storage.test.mjs) |
| [Disponibilidade de compra](../../lib/product-purchase-readiness.ts) | Controles da vitrine e criação de pedido | [Bloqueio e ordem das verificações](../../tests/product-purchase-readiness.test.mjs) |

## Consulta reproduzível

Na raiz do projeto, troque os nomes pelo símbolo e pelo caminho da missão.

```sh
git grep -n -E 'getPublishedShopProducts|shop-products' -- app components lib tests
git grep -n -F '/api/orders' -- app components context lib scripts tests
```

Essas consultas cobrem texto rastreado. Verifique também alterações locais, aliases, imports dinâmicos e chamadas indiretas. Um resultado em teste indica um candidato à validação. Um resultado vazio exige conferir caminhos montados antes de concluir que um módulo pode ser removido.

[Índice](README.md) · [Próximo capítulo](04-DOMINIOS-E-FUNCIONALIDADES.md)
