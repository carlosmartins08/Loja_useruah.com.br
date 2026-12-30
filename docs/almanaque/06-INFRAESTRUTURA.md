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

## Política de armazenamento por finalidade

Aplica-se a todas as missões, inclusive as que não usam Docker. O [manual de execução](../EXECUTION_OPERATING_TEMPLATE.md#armazenamento) define responsáveis e registro. O [procedimento local](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#manutenção-seletiva) orienta a manutenção. Esta seção é a fonte única de nomes, orçamentos e prazos.

**Regra permanente.** Medir antes de criar. Reutilizar somente com origem, versão, isolamento e titularidade compatíveis. Preservar as provas e os dados únicos. Não duplicar uma árvore recuperável pelo Git. Fim de prazo, falta de espaço ou indicação de espaço recuperável pelo Docker apenas iniciam revisão. Nunca autorizam exclusão.

### Nomes e identificação

Para recursos novos usar `useruah-{ambiente}-{servico}-{identificador}` em minúsculas. Ambientes sugeridos `dev`, `qa`, `fin-test`, `hml`, `prod` e `restore`. Usar identificador estável para recurso reutilizável, SHA para build e UUID exclusivo para ensaio com escrita. Exemplo de prévia `useruah-dev-web-editorial`. Para arquivos de evidência novos usar `{missao}/{sha-ou-run}/{finalidade}-{dataUTC}.{ext}` no diretório privado já convencionado. Nunca incluir identidade de cliente, credencial ou conteúdo de pedido no nome.

Preservar nomes, diretórios, labels e limites exigidos pelos scripts atuais. Não renomear recursos legados. Em novos recursos Docker registrar `useruah.project`, `useruah.environment`, `useruah.stage`, `useruah.purpose`, `useruah.run`, `useruah.owner` (papel), `useruah.created` (UTC), `useruah.retention` e `useruah.disposal-condition`. Se o recurso não aceitar labels, registrar o vínculo na evidência existente.

### Orçamentos iniciais aprovados em V2.15.3.1

A direção aprovou os limites iniciais. Recalibrar somente com consumo comprovado e decisão registrada. Os controles de admissão locais seguem a [configuração executável](../../scripts/lib/storage-policy.mjs) e o [manual de operação](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#admissão-de-armazenamento-v21531). MB e GB decimais. Prazos contam do aceite ou fim do uso, o que ocorrer por último. Limite menor já vigente prevalece. Os valores de desenvolvimento partem da [medição de V2.16](../EXECUTION_TRACKING.md#armazenamento-após-v216). Financeiro e homologação usam estimativas iniciais a recalibrar na primeira execução autorizada.

| Finalidade | Limite aprovado | Reutilização e retenção | Para propor retirada |
| --- | --- | --- | --- |
| Docker local UseRuah | 6 GB agregados, alerta em 4,8 GB | Incluir histórico, volumes parados, imagens compartilhadas uma vez, camadas graváveis e reservas. Excluir cache global sem atribuição. | Bloquear novas alocações acima do limite ou com capacidade incerta. Manter serviços ativos |
| Código e branches | Zero cópias integrais de rotina. Uma área de escrita por frente independente | Reusar checkout limpo e compatível. Guardar SHA, base, árvore, diff e testes vinculados | Após integração conferir equivalência, commits locais, índice, alterações, ignorados e não rastreados. Preservar trabalho exclusivo mesmo em branch antiga |
| Desenvolvimento e prévia | 1 GB de dependências por checkout e 1,5 GB por build de perfil. Uma prévia ativa | Reusar instalação local validada com mesmo lockfile, runtime, plataforma e perfil. Manter builds ativos e revisar inativos após 7 dias | Somente após confirmar fontes acessíveis e reconstrução. Sem compartilhar diretórios graváveis entre worktrees |
| Evidência de QA e design | 100 MB por missão, incluindo capturas, vídeos e traces | Reusar a prova do mesmo SHA, seleção, ambiente e cenário. Revisar material bruto após 30 dias | Conservar prova mínima, comparação visual, falhas únicas e aceites enquanto sustentarem decisões. Remover só excedentes comprovados |
| Exportações temporárias | 250 MB agregados por missão, revisão em 24 h | Uma exportação privada por origem e versão, acesso restrito | Destino validado, integridade conferida e nenhum consumidor. Dados únicos seguem recuperação própria |
| MySQL de desenvolvimento | 500 MB por volume sintético, uma instância por perfil autorizado | Preservar C1/C2/K, primeiro pedido 04A e D3. Reusar apenas para a função prevista | Exigir substituto validado, recuperação e fim de dependências. Não converter C1 em banco de teste |
| Ensaios isolados e CI | 500 MB por volume local novo, uma execução local ativa por finalidade. CI segue o limite do executor | Reusar imagem por digest e preparação. Estado de escrita exclusivo por execução. Revisão em 7 dias | Encerramento e prova independente preservada. O limite de oito execuções de 04B permanece. Manter o ciclo autorizado dos executores efêmeros |
| Testes financeiros | 1 GB por ensaio completo, incluídos dados sintéticos e logs saneados. Um ensaio por meio de cada vez | Separar simulador e sandbox do provedor. Reusar contratos e fixtures, nunca IDs, eventos ou credenciais entre meios. Revisão em 30 dias | Após conciliação e prova de repetição, reversão e recuperação. Divergência impede baixa. D5 e autorização específica continuam necessárias |
| Homologação | 5 GB por release isolada, uma candidata e uma referência de retorno | Reusar infraestrutura compatível com dados isolados. Revisar após 14 dias e fim da janela de retorno | Aceite, retorno testado e nenhuma ocorrência aberta. Não importar base real como atalho |
| Histórico e recuperação | Zero nova cópia integral sem lacuna comprovada. Reservar espaço para o conjunto de recuperação e uma restauração isolada | Proteger original, DB1, DB2 e cadeia incremental necessária. Revisar trimestralmente, sem expiração automática | Somente após decisão de custódia e restauração independente de substituto com integridade comprovada |
| Produção futura | Dimensionar por serviço antes da ativação. Dados atuais + crescimento projetado por 90 dias + logs e cópias retidos + espaço de restauração, com 30% de margem | Definir dono, perda máxima de dados (RPO), tempo de retorno (RTO), retenção por classe e ensaios de restauração. Revisão mensal | Respeitar obrigações aplicáveis, bloqueios de auditoria, incidentes e janela de retorno. Exigir mudança aprovada e restauração comprovada. Nenhum prazo local se aplica |

Contabilizar cada artefato uma vez. Tetos agregados incluem suas parcelas. Contar imagens compartilhadas uma vez por identidade e não atribuir cache global ao projeto. Alerta em 80% do orçamento. Reconciliar registros e recursos pelo identificador da execução. Preservar os nomes legados e acrescentar labels de finalidade e retenção na criação. Oito ensaios 04B ocupam as oito vagas mesmo parados. Ambientes financeiros, homologação e produção não são habilitados pelo orçamento. Se a projeção ultrapassar o limite, replanejar somente a nova alocação ou justificar exceção com tamanho, prazo e responsável. Conferir capacidade do destino real, inclusive disco virtual e espaço de recuperação. Nunca interromper operação ativa ou truncar dados para cumprir meta.

## Ambientes existentes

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
