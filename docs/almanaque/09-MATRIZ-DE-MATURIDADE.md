# 09 · Matriz de maturidade

A [matriz de implementação por fase e domínio](../PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md) mantém a classificação oficial. Procure a linha da capacidade examinada e leia as colunas de estado documental e de runtime separadamente. O quadro abaixo ajuda a escolher a prova adequada.

| Afirmação | O que conferir | O que continua em aberto |
|---|---|---|
| Há uma implementação | Símbolo, consumidor e caminho alcançável | Comportamento sob as condições reais |
| Um teste isolado passou | Casos, dependências simuladas, versão e resultado | Integração com serviços reais |
| A jornada foi exercitada | Atores, entradas, transições e efeito final observados | Outras combinações, ambientes e permissões |
| A entrega foi integrada | Histórico da branch de destino e SHA | Publicação e homologação |
| Houve homologação | Ambiente, versão, critérios de aceite e evidências registradas | Operação posterior àquela prova |

### Exemplo de leitura

Na [jornada de compra](08-JORNADAS-E-CONTRATOS.md), separe a linha de `CatalogItem` publicado da linha de `Order` e checkout. A prova HTTP da vitrine citada no [histórico](11-HISTORICO-DE-CONSOLIDACAO.md) termina antes da escolha do SKU. O POST isolado comprova as recusas 401, 403 e 409. A [interface isolada](../../tests/sku-purchase-suspension-ui.test.mjs) comprova controles desativados e ausência de links para checkout. O [ensaio do carrinho](../../tests/cart-provider-browser.mjs) cobre React e armazenamento em navegador isolado com sessão sintética. Nenhum desses resultados comprova criação de pedido.

Ao encontrar uma evidência mais recente, compare o recorte com os [critérios de QA](../QA_ACCEPTANCE_TESTS.md). Atualize apenas a capacidade demonstrada na matriz oficial. Registre a limitação quando faltar versão, ambiente ou cobertura da transição.

[Índice](README.md) · [Próximo capítulo](10-DIVERGENCIAS-E-PENDENCIAS.md)
