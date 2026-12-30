# 10 · Divergências e pendências

Use este capítulo para encaminhar o achado ao lugar certo. As pendências da auditoria permanecem no [registro de achados](../SYSTEM_AUDIT_REGISTER.md), com síntese em [estado da frente](../NONFINANCIAL_AUDIT_STATUS.md).

| Sinal encontrado | Próxima verificação | Onde resolver |
|---|---|---|
| C2 · Oportunidades visuais, sem bloqueio de integração | Usar melhor o espaço da vitrine no computador, dar mais destaque à peça no celular, tornar preço e disponibilidade mais fáceis de comparar e reduzir o destaque de dados técnicos como o SKU. Na futura apresentação comercial, substituir a ilustração experimental por representação fiel com direitos verificados. | [Evidências locais](../EXECUTION_TRACKING.md) |
| 04B · Reprodução futura | A consulta pelo titular foi aceita em F1–F3. Oito ambientes retidos e a guarda por branch impedem repetir diretamente na main. Preservar E07 e E08. | [Manual](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado) |
| K1 e K2 · Ofertas vencidas | Preparar nova versão sintética somente mediante autorização. Preservar a anterior e rejeitar seu uso após o vencimento. Sem renovação automática ou ajuste do relógio. | [Operação 03B](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#03b--inspeção-local) |
| A API geral de cadastro não aceita a grade D2 | C2 usa preparação local controlada e publicação pela API existente. A entrada administrativa de grade comercial e a homologação dos direitos permanecem fora da exceção. Preservar o rascunho C1. | [Jornadas](08-JORNADAS-E-CONTRATOS.md) |
| Um prompt antigo manda abrir outra frente | Confrontar data, autorização e escopo do pedido vigente | [Frente ativa](../ACTIVE_FRONT.md) e [retomada](../NEXT_SESSION_TRIGGER.md) |
| Revisão visitante não incorporada | Verificar procedência, Web Locks, reserva e recibo da própria conta. Preservar dados de origem incerta | [Regressões do provider](../../tests/cart-provider-recovery.test.mjs) e [evidências](../EXECUTION_TRACKING.md) |
| 03B · Navegador sem Web Locks | Modo de leitura anunciado e edição e entrada bloqueadas no perfil experimental. Preservar a consulta e o isolamento | [Recuperação local](08-JORNADAS-E-CONTRATOS.md#recuperação-local) e [regressão experimental](../../tests/k-provider.test.mjs) |
| Um roteiro espera sucesso e o servidor recusa | Comparar as pré-condições e a primeira saída antecipada do handler | [Contratos](../API_CONTRACTS.md) e [provas da jornada](08-JORNADAS-E-CONTRATOS.md) |
| Duas versões alteram o mesmo arquivo | Comparar cada lado com o ancestral comum e testar a intenção de cada mudança | [Histórico](11-HISTORICO-DE-CONSOLIDACAO.md) e revisão do recorte |
| Um documento declara a capacidade pronta | Localizar a prova na mesma versão e ambiente ou delimitar a diferença | [Matriz oficial](../PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md) |
| A mesma estratégia falha novamente | Verificar o aprendizado já registrado e trocar a hipótese ou o método | [Ciclo de vida documental](../DOCS_CLASSIFICATION.md) |

**Exemplo.** O [roteiro de idempotência](../../scripts/qa/qa-order-checkout-authorization-idempotency.mjs) contempla criação bem-sucedida. Confira primeiro a guarda de SKU. O roteiro pode servir à futura prova positiva. Executá-lo repetidamente enquanto a guarda está fechada não esclarece a idempotência.

Uma pendência útil identifica o comportamento afetado, a evidência, a dependência para desbloqueio e o critério de encerramento. Antes de abrir outra entrada, procure a existente pelo símbolo, rota ou identificador do achado.

[Índice](README.md) · [Próximo capítulo](11-HISTORICO-DE-CONSOLIDACAO.md)
