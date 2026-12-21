# 04 · Domínios e funcionalidades

Escolha a área pelo efeito observado. Quando o problema atravessar dois domínios, identifique o dado entregue de um para o outro antes de dividir o trabalho.

| Área | Fonte de consulta | Onde confrontar a regra |
|---|---|---|
| Conta e cadastro | [Matriz de cadastro](../REGISTRATION_MATRIX_BY_ROLE.md) | [Requisitos por ação](../../lib/registration-action-requirements.ts) |
| Identidade e escopo | [Política de escopo](../ROLE_SCOPE_POLICY.md) | [Sessão](../../lib/auth-session.ts) e [autorização](../../lib/access-control.ts) |
| Arte e curadoria | [Critérios de catálogo](../CATALOG_CURATION_DEFINITION_OF_DONE.md) | [Publicação](../../lib/catalog-item-publish-handler.ts) |
| Campanhas e distribuição | [Fase 2](../FASE_2_MOVIMENTOS_CAMPANHAS_E_AFILIADOS.md) | [Janela pública](../../lib/campaign-availability.ts) e [vínculos](../../lib/campaign-product-store.ts) |
| Loja e compra | [Fase 1](../FASE_1_VENDA_DE_PRODUTO.md) | [Jornada rastreada](08-JORNADAS-E-CONTRATOS.md) |
| Produção e envio | [Critérios de logística](../ORDERS_LOGISTICS_DEFINITION_OF_DONE.md) | [Jobs](../../app/api/production-jobs/route.ts) e [envio](../../app/api/shipments/[orderId]/route.ts) |
| Suporte | [Critérios de atendimento](../SUPPORT_TICKETS_DEFINITION_OF_DONE.md) | [Resposta ao chamado](../../lib/ticket-reply-handler.ts) |
| Pagamentos | [Pré-condições externas](../PRECONDICAO_OPERACIONAL_PAGAMENTO_REAL_E_PERSISTENCIA_FINANCEIRA.md) | Verificar a autorização da fase antes de qualquer operação |

Para localizar uma superfície sem conhecer o módulo, comece por [rotas](../ROUTES.md) ou [classificação das APIs](../API_ROUTE_CLASSIFICATION.md). A [matriz oficial](../PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md) registra o grau de implementação.

[Índice](README.md) · [Próximo capítulo](05-DADOS-E-PERSISTENCIA.md)
