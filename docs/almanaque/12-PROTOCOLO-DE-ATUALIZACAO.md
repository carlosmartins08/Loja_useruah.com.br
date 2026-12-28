# 12 · Protocolo de atualização

A [classificação documental](../DOCS_CLASSIFICATION.md) define o ciclo de vida. Use o [modelo operacional existente](../EXECUTION_OPERATING_TEMPLATE.md) para conduzir a missão. Este roteiro aplica essas regras ao almanaque.

## Antes de editar

Para uma decisão identificada por código, consulte primeiro as fontes de planejamento indicadas no [índice](README.md). Confira o ID, a versão, a prova e a etapa em que a decisão se aplica. Se a fonte estiver indisponível, registre “fonte não localizada” na pendência existente e preserve a última definição comprovada. Não crie uma definição substituta. Se houver divergência, encaminhe ao responsável e suspenda somente a ação afetada.

1. Identifique o resultado pretendido e o documento responsável pelo domínio. Consulte a última prova e o SHA associado.
2. Compare versões com `git diff --name-status -M <origem> <destino>`. Para trabalho local inclua `git status --short`, `git diff` e `git diff --cached`. Verifique arquivos novos separadamente.
3. Siga os símbolos afetados pelo [mapa de dependências](03-MAPA-DE-DEPENDENCIAS.md). Verifique se o contrato, a interpretação de um teste ou a orientação de algum capítulo mudou.

## Onde atualizar

| Mudança comprovada | Destino primário | Rever no almanaque se mudar a orientação |
|---|---|---|
| Rota, contrato ou permissão | [Rotas](../ROUTES.md), [API](../API_CONTRACTS.md) ou [escopo](../ROLE_SCOPE_POLICY.md) | 02, 03, 04 e 08 |
| Persistência, infraestrutura ou ativos | Fonte do domínio, runbook ou guia visual | 05, 06 ou 07 |
| Resultado de teste ou bloqueio | Registro do achado e, se cabível, matriz de maturidade | 08, 09 ou 10 |
| Integração que substitui uma referência | Histórico Git e decisão correspondente | 11 |
| Alteração da autoridade documental | [Classificação](../DOCS_CLASSIFICATION.md) e [hierarquia](../README_DOCS_HIERARCHY.md) | Índice e 12 |

## Encerramento verificável

O responsável pela mudança vincula a prova ao recorte, preserva tentativas úteis e identifica a próxima dependência. Atualize apenas os links ou exemplos que perderam validade. Se a orientação permaneceu correta, dispense a edição do capítulo.

Para uma revisão independente, peça a outra pessoa ou agente que parta do índice e localize a regra, o código, o teste e o limite da prova. No caso de SKU, a resposta deve distinguir produto público, variante de exibição e criação do pedido. Se o revisor precisar inferir uma autorização de um relato antigo, corrija o ponto de entrada antes de encerrar.

### Retomada após integração

Se a frente na main anteceder o aceite, confira os pais e a árvore do merge, a CI do SHA integrado e a célula de aceite no cronograma. Consulte o [registro de execução](../EXECUTION_TRACKING.md) da branch documental local quando disponível. Registre lacunas se faltar a prova. Evite uma PR apenas para narrar outra. Reutilize a revisão independente somente no recorte já coberto.

Da Missão I, preserve três distinções ao revisar mudanças. Cópia íntegra e restauração comprovada são evidências diferentes. No carrinho, testar falhas de leitura, troca de conta e concorrência entre abas antes de afirmar isolamento. Na [oferta](08-JORNADAS-E-CONTRATOS.md), resolver o SKU determinístico por escolha, validar as condições apresentadas e conferir a composição nas duas ordens. Linhas válidas isoladamente podem violar D2 em conjunto. Mantenha o caso que falhou como regressão.

[Índice](README.md) · [Voltar à visão sistêmica](01-VISAO-SISTEMICA.md)
