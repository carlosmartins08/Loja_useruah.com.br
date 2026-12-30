# 07 · Recursos visuais

## Referência para a reconciliação visual

Os componentes de Home, Hero e navegação foram preservados entre 88804f9 e 3e12314. A composição alternativa em 3311 ignora parte deles. Ver [contrato](../DESIGN.md) e [evidências](../EXECUTION_TRACKING.md). Confirmar finalidade e direitos de cada recurso antes de exibir. Uma captura antiga sem contexto não estabelece aprovação da direção.

## Quando a imagem de um produto falha

1. Localize o caminho entregue pelo [catálogo da vitrine](../../lib/shop-products.ts). Verifique o valor antes e depois da transformação.
2. Siga `isProductMockupPlaceholder` e `toEditorialCatalogAssetPath` no [tratamento da arte](../../lib/product-artwork.ts). Compare a família, a cor e a vista com o [catálogo editorial](../../public/assets/editorial/catalog).
3. Confira o [cartão](../../components/commerce/ProductCard.tsx), a [galeria](../../components/commerce/ProductMediaGallery.tsx) e o [componente de contingência](../../components/shared/ProductArtworkFallback.tsx). Observe qual URL o navegador efetivamente carregou e qual texto alternativo ficou disponível.

No levantamento de 21/12/2026, 96 PNG de mockup eram idênticos e mediam 1 × 1 pixel. Os caminhos também identificavam combinações com SVG correspondente. Teste a resolução antes de propor remoção. Um hash igual prova igualdade de bytes, sem demonstrar que os usos são intercambiáveis.

## Quando a imagem é institucional

Compare dimensões reais, proporção e destino. O levantamento encontrou um JPG de 353 × 102 cujo nome indicava 1200 × 630. Confronte [metadados sociais](../../lib/seo/metadata.ts), [ícones do layout](../../app/layout.tsx) e [governança de imagem e texto](../CONTENT_IMAGE_TEXT_GOVERNANCE.md). Para fechar um achado, identifique o arquivo, a referência consumida e o resultado observado na superfície afetada.

[Índice](README.md) · [Próximo capítulo](08-JORNADAS-E-CONTRATOS.md)
