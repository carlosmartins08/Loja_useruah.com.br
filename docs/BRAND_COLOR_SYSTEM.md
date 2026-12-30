# Brand Color System (Contrato Tecnico)

Data de revisao: 2026-12-29
Owner: Produto + Design + Engenharia

## Objetivo
Padronizar variacoes de cor em quatro camadas independentes para evitar retrabalho entre UI, catalogo, mockup, SKU e fornecedor.

## Camadas obrigatorias
1. Cores da marca (`data/brand-colors.json`)
2. Cores de produto (`data/product-colors.json`)
3. Cores de estampa (`data/print-colors.json`)
4. Cores e arquivos de mockup (`public/assets/products/mockups`)

## Como ler os arquivos da versão 2

O [índice cromático](../data/color-system.json) identifica o esquema 2.0. Na base `88804f9`, o campo `files` ainda inclui o sufixo `.v2.json`. Os arquivos presentes no repositório são os três JSON listados acima, sem `.v2`. Confira os caminhos antes de usá-los em uma integração.

Use `displayName` para o nome exibido e preserve `name` onde já for usado como identificador técnico. `brandToken` relaciona a cor ao token da marca. Em produtos, consulte `allowedPrints` para as estampas permitidas, `supplierValidated` para a validação do fornecedor, `textColorSmall` para a legibilidade e `mockupPathTemplate` para localizar as vistas.

## Contraste na biblioteca visual · V2.14.5

Em `.ur-design`, branco e carvão (`#1A1A1A`) oferecem 17,40:1. Dourado (`#C5A059`) sobre carvão oferece 7,08:1 para rótulos curtos. Sobre branco, a relação cai para 2,46:1. Reservar esse par para decoração e evitar texto branco em botão dourado, inclusive ao passar o mouse. Usar foco perceptível em cada superfície conforme a [matriz de contraste](ACCESSIBILITY_CONTRAST_MATRIX.md). Esses valores consideram cores opacas e fundos uniformes.

## Regras de logo
- Logo oficial apenas em `dark` e `light`.
- Arquivos oficiais:
  - `/public/brand/SVG/logo-wordmark-dark.svg`
  - `/public/brand/SVG/logo-wordmark-light.svg`
  - `/public/brand/SVG/logo-mark-dark.svg`
  - `/public/brand/SVG/logo-mark-light.svg`
- Nao criar logos por cor de paleta.

## Regras de produto
- Cor comercial exige:
  - `colorSlug`
  - `displayHex`
  - `supplierColorName`
  - `supplierColorCode`
  - `textColor`
  - `logoVariant`
- `displayHex` (site) e `supplierColorCode` (producao) sao obrigatorios e independentes.

## Regras de estampa
- Estampa precisa seguir contraste minimo por tipo de peca.
- Bloquear publicacao quando nao houver leitura em miniatura/mobile.

## Estrutura de mockup (padrao)
`/public/assets/products/mockups/{produto}/{cor}/mockup-{produto}-{cor}-{vista}.png`

## Gate tecnico
- Comando: `npm run qa:brand:colors`
- Valida:
  - integridade dos manifests de cor
  - logo files obrigatorios
  - duplicidade e formato HEX
  - warning para mockup root ausente

## Roadmap de rollout
- Fase 1: `offwhite-oracao`, `preto-presenca`, `areia-serena`
- Fase 2: `terracota-humana`, `azul-silencio`, `verde-oliva`
