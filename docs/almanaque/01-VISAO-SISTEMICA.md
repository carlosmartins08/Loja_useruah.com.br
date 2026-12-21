# 01 · Visão sistêmica

Para decidir qual problema resolver primeiro, consulte a [estratégia orientada ao resultado](../PLANO_MESTRE_CONTINUIDADE_TECNICA.md#estratégia-de-produto-orientada-ao-resultado). Use o [cartão operacional](../EXECUTION_OPERATING_TEMPLATE.md) para relacionar o trabalho de cada papel à prova de conclusão.

O caminho de uma peça passa por decisões diferentes. Use o objeto que mudou para localizar o primeiro ponto de verificação.

| Transição | Quem depende dela | Pergunta que evita uma conclusão prematura |
|---|---|---|
| Obra e base → item de catálogo | Artista e curadoria | A obra está aprovada e atende à base selecionada? |
| Item publicado → vitrine | Curadoria e cliente | O item é público e pertence à campanha solicitada? |
| Variante exibida → linha do carrinho | Cliente | O identificador representa exatamente a combinação escolhida? |
| Carrinho → pedido | Cliente e operação | O servidor aceitou a criação e devolveu um pedido identificável? |
| Pedido → produção e envio | Operador, fornecedor e suporte | O papel pode consultar aquele pedido e agir sobre aqueles itens? |

Exemplo de impacto cruzado. Um produto pode aparecer na loja geral e sumir em uma campanha por falta de vínculo. Antes de investigar publicação, compare os dois contextos no [serviço da loja](../../lib/shop-products.ts). Para uma falha após selecionar a peça, comece pelo [contrato da compra](08-JORNADAS-E-CONTRATOS.md).

Consulte a [jornada por papel](../JOURNEY_MATRIX_BY_ROLE.md) e a [matriz de permissões](../WORKFLOW_RBAC_ACCESS_MATRIX.md) para definir os atores do teste. Registre qual transição falhou e qual já foi demonstrada.

[Índice](README.md) · [Próximo capítulo](02-ARQUITETURA.md)
