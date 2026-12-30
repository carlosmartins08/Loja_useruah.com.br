# 06 · Infraestrutura

## Retenção Docker

Antes de provisionar ou interromper um serviço, o responsável pela infraestrutura confere projeto, ambiente, dependências, identidade, espaço e recuperação no [procedimento operacional](../LOCAL_DOCKER_DATABASE_RUNBOOK.md). Registrar a medição datada e a decisão em [evidências](../EXECUTION_TRACKING.md), sem segredos. Contar camadas compartilhadas uma vez, volumes e camada gravável separadamente. Não atribuir cache sem prova de origem. Recurso parado, sem vínculo ou reconstruível continua protegido até decisão específica.

| Classe | Retenção e condição para propor retirada |
| --- | --- |
| Desenvolvimento oficial | Preservar C1/C2/K e primeiro pedido 04A até substituição validada e recuperação comprovada. |
| Infraestrutura técnica | Manter D3 e dependências enquanto houver consumidores ou procedimentos vinculados. |
| Homologação | Até aceite e fim da janela de recuperação. |
| Experimento isolado | Uma instância por execução. Até aceite, preservação das provas e escolha de referência independente. |
| Recuperação histórica | Proteger original e DB2, inclusive sem contêiner, até decisão de custódia com restauração independente. |
| Backup validado | Manter até expirar retenção e comprovar recuperação de substituto. |
| Produção futura | Exigir plano próprio de continuidade, retenção e mudança antes de operar. |
| Temporário reconstruível | Exigir origem reproduzível, ausência de uso e confirmação de que não contém prova exclusiva. |
| Recurso pendente de identificação | Congelar até reconciliar proprietário e finalidade. |

Para novos recursos usar preferencialmente `useruah-{ambiente}-{servico}-{identificador}` e labels `useruah.project`, `useruah.environment`, `useruah.stage`, `useruah.purpose`, `useruah.run`, `useruah.owner` (papel), `useruah.created` (UTC), `useruah.retention` e `useruah.disposal-condition`. Preservar nomes e labels legadas usados pelos scripts. Descarte exige lista nominal, responsável, autorização expressa e conferência posterior. Sem limpeza automática ou global.

O [perfil visual local](../LOCAL_DOCKER_DATABASE_RUNBOOK.md) em `useruah-c1` lê o catálogo sintético de C2 em 33317. A versão exibida em 3311 identifica o checkout iniciado. A referência oficial continua sendo a main integrada. A operação visual não reabre 04A.

| Pergunta | Evidência útil | Limite |
|---|---|---|
| Como conferir C2? | [Runbook C2](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#c2--vitrine-experimental) | Vitrine local 3311, banco separado na instância 33317. Não reiniciar C1 durante a prova. |
| Como conferir C1? | [Runbook C1](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#c1--catálogo-sintético-isolado) | Destino próprio na porta 33317. D3 permanece vazio. |
| Quais serviços o projeto espera? | [Compose](../../docker-compose.yml) e [runbook local](../LOCAL_DOCKER_DATABASE_RUNBOOK.md) | Declarações não atestam serviços ativos |
| O que o projeto sabe executar? | [Scripts do pacote](../../package.json) | Verificar dependências e efeitos antes de executar |
| O que o CI verificou? | [Workflow da versão local](../../.github/workflows/quality-and-smoke.yml) e resultado do job no SHA examinado | Uma execução aprovada pode conter etapas ignoradas |
| A entrega está homologada? | [Prova de ponta a ponta](../GO_LIVE_E2E_PROOF_RUNBOOK.md) e ambiente registrado | Build e testes locais têm alcance menor |

Use o [Compose D3](../../docker-compose.dev.yml) pelo [runbook](../LOCAL_DOCKER_DATABASE_RUNBOOK.md) em cópia isolada. A porta 3310 é da aplicação D3 e 33316 é do MySQL D3. O Compose histórico declara MySQL e Adminer. O volume lógico `mysql_data` pode receber prefixos diferentes conforme o projeto. Antes de atribuir um volume à loja, confira o projeto, a montagem e o contêiner associado. Um volume sem vínculo continua potencialmente valioso.

Para reproduzir um teste de escrita, confirme primeiro que a missão autoriza a operação e que a base é descartável e isolada. Consulte o [histórico da composição](11-HISTORICO-DE-CONSOLIDACAO.md) para separar as provas existentes nas PRs das presentes na base local.

[Índice](README.md) · [Próximo capítulo](07-RECURSOS-VISUAIS.md)
