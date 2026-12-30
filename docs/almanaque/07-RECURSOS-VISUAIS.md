# 07 · Recursos visuais

## Referência para a reconciliação visual

Decisão da direção no encerramento da Onda 1 · um projeto oficial, um frontend compartilhado, uma identidade visual e uma biblioteca de componentes reais dentro do produto. Preservar a engenharia atual. Não criar outra aplicação para o Design System.

A referência visual determinada é `lumina-_-intelligent-light-systems.zip`, SHA-256 `8a937109441bbc525277450438fc256946befe072bcc1a03369ea23ff0bfd688`, conferido na cópia preservada em `%LOCALAPPDATA%\UseRuah\references\lumina-8a937109\lumina-_-intelligent-light-systems.zip`. Aplicar apenas a orientação visual, sem importar regras de negócio antigas. As 25 capturas de 3e12314 registram o estado anterior à recuperação estética e não representam aceite visual.

Na V2.14.5, comparar as proporções do Hero (retrato 3:4, paisagem e quadrado lateral) e do cartão 3:4 com a composição em `/design-system`. Usar imagens autorizadas do projeto. Descartar fotos Picsum, marcas de pagamento simuladas e ofertas fictícias do ZIP. As [fontes locais](../../app/design-system/fonts/README.md) têm procedência e licenças próprias.

Os componentes de Home, Hero e navegação foram preservados entre 88804f9 e 3e12314. A composição alternativa em 3311 ignora parte deles. Ver [contrato](../DESIGN.md) e [evidências](../EXECUTION_TRACKING.md). Confirmar finalidade e direitos de cada recurso antes de exibir. Uma captura antiga sem contexto não estabelece aprovação da direção.

## Mapa de reaproveitamento da referência

Conferência de 30/12/2026 em memória, sem executar o ZIP. Tanto em `824a012` quanto em `c7fdd70`, 22 de 23 arquivos `app/**/page.tsx` e 20 de 22 componentes TSX conservam o caminho. Os layouts e a tela 404 ficam fora da contagem. Caminhos iguais apenas localizam candidatos. Por exemplo, `app/page.tsx` usa uma composição simplificada no perfil visual, embora o [Hero](../../components/sections/Hero.tsx) preserve a grade 8/4. Conferir também o [layout](../../app/layout.tsx) e as condições de montagem da navegação.

| Destino | Páginas do ZIP | Dependência para recuperar |
| --- | --- | --- |
| Prioridade 2B, após autorização | `/`, `/shop`, `/category/[slug]`, `/product/[id]`, `/cart` | Home, cabeçalho e navegação, rodapé, vitrine, categorias, apresentação e galeria da peça, seletores, carrinho lateral e completo e identificação experimental. Preservar a sessão e os estados reais. A identificação experimental é parte da jornada, separada do login público. |
| Conteúdo e atendimento | `/quem-somos`, `/journal`, `/help-center`, `/policies` | Após composição compartilhada, validar conteúdo, destinos e textos vigentes com seus responsáveis. |
| Identidade e conta | `/login`, `/register`, `/account`, `/account/addresses`, `/account/wishlist` | Conforme a frente de identidade e conta, com acesso, privacidade e isolamento entre usuários. |
| Pedido e pós-venda | `/checkout`, `/success`, `/account/orders`, `/returns`, `/account/returns` | Seguir o cronograma de pedidos e atendimento. A prova experimental não autoriza venda, recibo comercial ou abertura de devoluções. |
| Financeiro | `/account/wallet` | Aguardar a frente financeira e suas autorizações. |
| Operação | `/admin`, `/admin/eliv`, `/admin/production` | Revisar por papel na frente operacional. O último caminho redireciona para `/production` conforme [rotas](../ROUTES.md). Preservar o destino canônico. |

## Matriz de recuperação da Onda 2B · diagnóstico de 30/12/2026

Base 591dca3. As diferenças com Lumina abaixo resultam da leitura do ZIP e dos consumidores ativos. O [ensaio no Edge](../EXECUTION_TRACKING.md) mediu apenas a versão integrada. O original e a recuperação ainda precisam de comparação renderizada. Manter os grupos e dependências das 23 páginas do mapa acima.

| Ordem e rota | Diferença observada e reuso | Recursos e dependências | Risco e prova de aceite |
| --- | --- | --- | --- |
| 1 · Todas, app/layout.tsx | O perfil visual monta a marca com link, três links de navegação e SHA. Lumina usa navegação editorial. Compor Header, BottomNav e Footer uma vez, por perfil. | Marca autorizada, mapa de destinos permitidos e contador do KProvider. | Evitar menu duplicado e contador legado vazio. Conferir teclado, toque, foco, aviso e SHA em todas as rotas. |
| 1 · / | app/page.tsx reduz a abertura a texto e ProductCard. Recuperar a grade 8/4 do Hero existente. | Retrato 3:4, paisagem 16:10 ou 16:9 e detalhe quadrado distintos. | Evitar CTA sem destino e promessas comerciais. Peça e ação legíveis no celular, movimento reduzível. |
| 2 · /shop e /category/[slug] | ShopPageView limita a coluna a max-w-sm. Lumina distribui destaques e grade 1/2/3. Compor ProductCard e DesignCommerce.Card com a grade da categoria. | Capa editorial e cartão 3:4. Uma peça sintética no ensaio. Categoria fora da lista de 3311, manter 403. | Não multiplicar o item para preencher espaço. Conferir filtros vindos da URL, vazio e rascunho oculto. Categoria requer perfil autorizado para aceite. |
| 3 · /product/fixture-shirt | ProductPageView limita a imagem móvel a 190 px na grade experimental. Recuperar peça quadrada e detalhe 4:5 com ProductMediaGallery, ExperimentalSelector e VariantControls. | Frente, costas, textura e estampa por cor, mapeadas à variante correta. | Não repetir a mesma foto como nova vista. Comparar distância até a escolha no celular. Conferir seleção, preço único, motivo de indisponibilidade, SKU secundário e bloqueio de compra. |
| 4 · CartDrawer e /cart | KCart em painel e coluna única. Adaptar o resumo fixo de Lumina com QuantityControls e CartSummary. | Miniatura da variante, cotação K e sessão vigente. | Totais idênticos nos dois contextos, quantidade preservada e foco devolvido ao fechar. Não criar outro provider. |
| 5 · Identificação em /cart | KIdentity pertence ao ensaio. O login público do ZIP tem outro contrato. | Mensagens de teste, sessão e estados de erro. | Preservar visitante, isolar contas e explicar expiração. Não expor códigos. |
| 6 · /checkout e /success | A grade de 12 colunas tem equivalente em CheckoutPageView. Preparar hierarquia de FormControls e resumo para 04B. | Decisões sobre recuperação e isolamento, autorização própria de F1–F3. | Preservar 403 no perfil visual e suspensão pública. Validar contraste fora da galeria e distinguir simulação de recibo comercial. |

Antes da implementação, confirmar autorização da direção e selecionar material com origem, titular, licença, finalidade de exibição e recortes documentados. Separar permissão de impressão. Reutilizar primeiro o acervo autorizado. Se faltar fotografia, identificar a ilustração provisória e manter o aceite fotográfico pendente. Evitar repetição entre Hero, vitrine e detalhe.

Para cada superfície acessível, comparar original, base e proposta lado a lado a 360, 390, 768, 1280 e 1440 px, com altura, zoom, estado e conteúdo comparáveis. Registrar diferenças intencionais e limites de acesso. Conferir cortes, dobra, rolagem, fontes, contraste, foco, movimento reduzido e continuidade entre rotas. Comparar peso de imagens e fontes, LCP e CLS nas mesmas condições. Reservar dimensões e adiar mídia fora da dobra. Aplicar o [checklist](../FRONTEND_SCREEN_REVIEW_CHECKLIST.md) antes do aceite da direção.

Os dois componentes sem caminho correspondente, `SmartSearch` e `VirtualAssistant`, permanecem fora do produto público conforme [regras de IA](../AI_RULES.md). Não restaurar integrações por semelhança visual.

Para avaliar a composição completa, confirmar autoria, licença e cortes de um retrato 3:4 com a peça, uma cena horizontal de uso em 16:10 e 16:9, um detalhe quadrado e vistas de produto por cor para cartão 3:4, galeria e miniatura. Reutilizar o mesmo original quando o recorte preservar a informação. O ZIP não contém as fotos remotas. Não importar imagens provisórias nem adquirir ou gerar material antes de conferir o acervo autorizado. Consultar [DESIGN §14](../DESIGN.md) para o critério de aceite.

## Quando a imagem de um produto falha

1. Localize o caminho entregue pelo [catálogo da vitrine](../../lib/shop-products.ts). Verifique o valor antes e depois da transformação.
2. Siga `isProductMockupPlaceholder` e `toEditorialCatalogAssetPath` no [tratamento da arte](../../lib/product-artwork.ts). Compare a família, a cor e a vista com o [catálogo editorial](../../public/assets/editorial/catalog).
3. Confira o [cartão](../../components/commerce/ProductCard.tsx), a [galeria](../../components/commerce/ProductMediaGallery.tsx) e o [componente de contingência](../../components/shared/ProductArtworkFallback.tsx). Observe qual URL o navegador efetivamente carregou e qual texto alternativo ficou disponível.

No levantamento de 21/12/2026, 96 PNG de mockup eram idênticos e mediam 1 × 1 pixel. Os caminhos também identificavam combinações com SVG correspondente. Teste a resolução antes de propor remoção. Um hash igual prova igualdade de bytes, sem demonstrar que os usos são intercambiáveis.

## Quando a imagem é institucional

Compare dimensões reais, proporção e destino. O levantamento encontrou um JPG de 353 × 102 cujo nome indicava 1200 × 630. Confronte [metadados sociais](../../lib/seo/metadata.ts), [ícones do layout](../../app/layout.tsx) e [governança de imagem e texto](../CONTENT_IMAGE_TEXT_GOVERNANCE.md). Para fechar um achado, identifique o arquivo, a referência consumida e o resultado observado na superfície afetada.

[Índice](README.md) · [Próximo capítulo](08-JORNADAS-E-CONTRATOS.md)
