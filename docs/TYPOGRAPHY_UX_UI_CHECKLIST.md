# Typography UX/UI Checklist

Data de revisao: 2026-12-29
Owner: Produto + Design + Engenharia

## Regra geral
- UX define legibilidade, tarefa e acessibilidade.
- UI define expressao, hierarquia e identidade.

## Regras obrigatorias
- Texto funcional com minimo de `16px`.
- `line-height` de corpo >= `1.5`.
- Contraste AA em texto funcional.
- No maximo 2 familias tipograficas por tela.
- Nada de paragrafo longo em caixa alta.

## Biblioteca local · V2.14.5

Em `/design-system`, usar Inter de 400 a 700 para leitura e controles e Instrument Serif 400, normal ou itálico, para títulos editoriais. Evitar negrito sintético. Reservar JetBrains Mono para a amostra técnica ao lado de Inter, sem serif nessa composição. Quando a página combinar serif e sans, manter os metadados em Inter. As faixas dos arquivos variáveis podem exceder os pesos de uso. Conferir [configuração local](../app/design-system/fonts.ts) e [origens, licenças e hashes](../app/design-system/fonts/README.md).

## Home
- Hero com impacto (display) e CTA claro.
- Beneficios e provas em sans funcional.
- Eyebrow curta em mono, sem bloco longo.

## PDP
- Nome de produto em sans bold.
- Descricao e especificacoes em sans legivel.
- Trecho contemplativo (quando existir) em serif editorial.
- SKU/metadados tecnicos em mono curto.

## Checkout
- Fluxo transacional em sans, sem excesso poetico.
- Mensagens de erro com proximo passo claro.
- CTA com contraste forte e foco visivel.

## Account/Orders
- Estado do pedido legivel e escaneavel.
- Titulos curtos, sem tracking excessivo.
- Alertas e status sem ambiguidade.

## Admin/Support/Production
- Priorizar clareza operacional.
- Evitar display/editorial como base.
- Hierarquia por peso e espacamento, nao por efeito visual.

## Acessibilidade e interacao
- `:focus-visible` evidente em links, botoes e inputs.
- Hover nao pode ser o unico indicador de interatividade.
- Links de texto com estado visual claro.
