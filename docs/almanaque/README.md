# Almanaque técnico do UseRuah

Guia de consulta para quem precisa localizar uma regra, estimar o impacto de uma mudança ou retomar uma investigação. A [classificação documental](../DOCS_CLASSIFICATION.md) define a autoridade das fontes. O almanaque é referencial.

**Retomada.** Leia a [frente ativa](../ACTIVE_FRONT.md) e o [gatilho de retomada](../NEXT_SESSION_TRIGGER.md). Confira a branch, o HEAD e o estado local. Escolha abaixo a pergunta da missão. Leia só os capítulos necessários.

**Decisões das missões.** No acervo local de 21/12/2026, consulte `outputs/useruah-20261221/UseRuah_Cronograma.xlsx` (aba **Decisões**, D1–D8, estado e prova) e `UseRuah_Missoes_Codex.md` (critérios por missão). Caminhos relativos a `Documents/Codex/2026-12-21/new-chat` do responsável. Para a Missão I, procure D1 e D2 nas linhas 6 e 7 da aba. Para a Missão II, consulte D3 na linha 8 antes do catálogo persistente e D4 na linha 9 antes do pedido isolado. Confira os IDs se a ordem mudar. O estado de uma decisão exige evidência atual de aprovação.

| Pergunta | Entrada |
|---|---|
| Como uma decisão de um papel afeta os demais? | [01 · Visão sistêmica](01-VISAO-SISTEMICA.md) |
| Onde uma regra é aplicada? | [02 · Arquitetura](02-ARQUITETURA.md) |
| Quais consumidores podem regredir? | [03 · Mapa de dependências](03-MAPA-DE-DEPENDENCIAS.md) |
| Qual documento governa cada área? | [04 · Domínios e funcionalidades](04-DOMINIOS-E-FUNCIONALIDADES.md) |
| Onde os dados são lidos e gravados? | [05 · Dados e persistência](05-DADOS-E-PERSISTENCIA.md) |
| Em qual ambiente uma prova é válida? | [06 · Infraestrutura](06-INFRAESTRUTURA.md) |
| De onde vem a imagem que aparece na tela? | [07 · Recursos visuais](07-RECURSOS-VISUAIS.md) |
| Por que um produto visível pode ter a compra bloqueada? | [08 · Jornadas e contratos](08-JORNADAS-E-CONTRATOS.md) |
| O que a evidência permite afirmar? | [09 · Matriz de maturidade](09-MATRIZ-DE-MATURIDADE.md) |
| Como tratar uma contradição ou pendência? | [10 · Divergências e pendências](10-DIVERGENCIAS-E-PENDENCIAS.md) |
| Em qual versão surgiu uma mudança? | [11 · Histórico de consolidação](11-HISTORICO-DE-CONSOLIDACAO.md) |
| O que atualizar ao concluir uma missão? | [12 · Protocolo de atualização](12-PROTOCOLO-DE-ATUALIZACAO.md) |

**Referência da edição inicial** — 21/12/2026, código-base `88804f9254673b04a658ca8970e0b48f630a890e`. A consolidação das PRs é tratada separadamente no capítulo 11. A data delimita a leitura inicial. Para conferir a última alteração de um capítulo, use `git log -1 --format="%cs %H" -- docs/almanaque/08-JORNADAS-E-CONTRATOS.md`, ajustando o caminho. Confira também o diff local e as dependências citadas.

**Manutenção.** A coordenação cuida deste índice. O responsável pelo domínio revisa o capítulo afetado na mesma missão, conforme a [matriz de agentes](../AI_AGENTS_ROUTING_MATRIX.md). Os inventários locais, caminhos pessoais e cópias de segurança ficam fora do repositório.
