# Archive de Documentos

Este diretorio guarda documentos retirados da camada ativa de consulta.

## O que significa estar em `docs/archive/`
- nao e fonte viva de execucao
- nao e fonte normativa
- nao deve ser usado para autorizar patch, fase ou readiness atual

## Auditorias de design de 30/05/2026

A [avaliação de aderência](DESIGN_SYSTEM_ADHERENCE_AUDIT_2026-05-30.md) e a [avaliação de maturidade](DESIGN_SYSTEM_MATURITY_AUDIT_2026-05-30.md) preservam o diagnóstico daquela versão. Para uma nova tela, partir do [contrato de design](../DESIGN.md) e do [checklist de revisão](../FRONTEND_SCREEN_REVIEW_CHECKLIST.md).

## Evidências de execução

Os registros de [junho](EXECUTION_TRACKING_HISTORY_2026-06-17.md) e [agosto](EXECUTION_TRACKING_HISTORY_2026-08-03.md) documentam seus ciclos. Novas provas exigidas por controles ficam no [índice de evidências](../EXECUTION_TRACKING.md).

## Criterio de arquivamento
- historico datado que nao e fonte viva de execucao
- plano de transicao ja concluido ou superado
- template redundante sem uso no fluxo atual

## Diferenca importante
- `docs/archive/**`
  - arquivo morto de consulta eventual
- `docs/*.md` com aviso de redirecionamento
  - ainda vivem na camada ativa apenas para apontar a fonte correta
- `docs/*.md` referenciais
  - continuam em `docs/` porque ajudam entendimento atual, mesmo sem autoridade normativa

Se algum arquivo daqui voltar a ser referencia operacional, ele deve retornar para `docs/`, ter links atualizados e ter classificacao revista em `docs/DOCS_CLASSIFICATION.md`.
