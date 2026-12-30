# Execution Operating Template (Anti-retrabalho)

Em tarefas Docker, infraestrutura confere identidade, retenção, capacidade e recuperação antes de interromper ou criar recursos. A revisão independente confere a lista nominal e a autorização antes de qualquer descarte. Aplicar a [política de armazenamento](almanaque/06-INFRAESTRUTURA.md#retenção-docker).

Data de revisao: 2026-12-30

## Objetivo
Executar com foco, sem tarefa incompleta, sem conflito entre documentacao e codigo, e sem patch iniciado por impulso.

## Armazenamento

Em toda missão, inclusive sem Docker, aplicar a [política por finalidade](almanaque/06-INFRAESTRUTURA.md#política-de-armazenamento-por-finalidade). Aplicar os limites iniciais aprovados em V2.15.3.1. Para novas alocações Docker conferir a [admissão](LOCAL_DOCKER_DATABASE_RUNBOOK.md#admissão-de-armazenamento-v21531) antes de interromper qualquer serviço. Restrições vigentes continuam válidas.

1. **Entrada.** Coordenação confere a última medição e reconcilia mudanças de branch, dependências, serviços, dados e capacidade. Identifica o recurso reutilizável e estima o crescimento líquido, sem criar cópia de rotina.
2. **Delegação.** Informar a cada agente e subagente ambiente, finalidade, identificador, responsável, limite compartilhado, retenção e ação permitida. Uma pessoa consolida o consumo. O orçamento não se multiplica pelo número de agentes. Leituras compartilham checkout. Escrita paralela exige contratos estáveis e arquivos distintos. Verificar primeiro as áreas existentes. Para propor outra worktree registrar incompatibilidade técnica, responsável, base, orçamento e condição de encerramento. Exigir autorização própria. Não compartilhar diretórios graváveis de ambientes incompatíveis. Na conclusão conferir alterações locais, dependências e recuperação, sem retirada automática.
3. **Preservação.** Se o commit for recuperável e a evidência válida, referenciar SHA, árvore e prova. Não gerar ZIP, clone, bundle ou backup integral por missão. Verificar separadamente trabalho não publicado, arquivos fora do Git e alterações locais. Se faltar cobertura, justificar a preservação mínima necessária e verificar integridade. Git não recupera volumes, uploads, estado privado ou chaves. Seguir o [procedimento de recuperação](LOCAL_DOCKER_DATABASE_RUNBOOK.md#manutenção-seletiva) para dados persistentes.
4. **Saída.** Cada participante devolve “sem artefatos novos” ou informa finalidade, ambiente, nome ou ID, papel responsável, tamanho anterior e atual ou motivo da incerteza, origem reutilizada, retenção, prova de recuperação e condição de descarte. Consolidar diferenças na entrega. Atualizar [evidências](EXECUTION_TRACKING.md) apenas para mudança relevante. Não duplicar inventários ou expor segredos.
5. **Manutenção.** Separar economia potencial de economia medida. Encaminhar candidatos para revisão independente e autorização nominal. Não excluir, interromper ambientes ou reduzir retenção por iniciativa própria.


## Como usar
1. Escolher 1 dominio ativo da semana (WIP 1), conforme `docs/PLANO_MESTRE_CONTINUIDADE_TECNICA.md`, `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md` e `docs/DOCS_CLASSIFICATION.md`.
2. Classificar a mudanca antes de qualquer patch usando a trava pre-patch abaixo.
3. Planejar ate 10 itens pequenos (cada item com entrega verificavel em 1-2 dias).
4. Executar um item por vez usando o cartao operacional abaixo.
5. Fechar a semana atualizando snapshot, documento de dominio e changelog.

## Escolha do modo e retomada

- Usar planejamento para decisões abertas, modo normal para intervenção pontual definida e Meta para um resultado autorizado com prova e condição de parada. Uma Meta não amplia permissões.
- Reutilizar a última prova do mesmo escopo e versão. Consultar diferenças em paralelo apenas quando independentes. Usar ambientes isolados para simulações e separar autoria de revisão.
- Após duas tentativas equivalentes sem êxito, interromper a estratégia e rever a hipótese. Registrar causa, reprodução, mudança, resultado e prevenção na fonte do domínio. Para falhas de estado, combinar interrupção, repetição, ordem das operações, troca de sessão e concorrência quando pertinentes.
- Atualizar o contrato afetado junto com a mudança e apontar a evidência no registro de execução. Antes de compactar, preservar decisão, versão, limites, risco e próximo passo. Registrar consumo somente quando medido.
- No encerramento de um marco, verificar se um agente sem histórico identifica o último aceite e os bloqueios pelas fontes vigentes. Corrigir a referência divergente na origem.

## Regra de Classificacao Pre-Patch
Antes de qualquer patch, o agente deve responder objetivamente.

### 1) Tipo da mudanca
Escolher apenas uma categoria:
- `Fase 1 funcional`
- `Readiness transversal`
- `Fase 2 funcional`
- `Incidente-Correcao`
- `Divida tecnica explicita`
- `Documentacao`
- `Ruido`

### 2) Fonte que autoriza
Indicar a fonte real de autorizacao:
- `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md`
- documento de fase
- readiness/precondicao operacional
- handoff entre fases
- tracking como evidencia + bug real
- incidente real de producao/homologacao

Observacao:
- `docs/EXECUTION_TRACKING.md` aponta para o histórico e recebe referências datadas quando um controle exigir esse caminho.

### 3) Regra para divida tecnica
So classificar como `Divida tecnica explicita` se houver pelo menos um destes fatores:
- bloqueio real
- regressao real
- simplificacao comprovada com impacto direto
- risco objetivo para producao
- evidencia em teste, log, incidente ou matriz

Caso contrario, classificar como `Ruido`.

### 4) Incidente-Correcao
Usar `Incidente-Correcao` quando a mudanca responder a falha real em homologacao ou producao.

Exigir:
- causa observada
- impacto
- rollback
- teste de contencao
- RCA curto depois da correcao, se aplicavel

### 5) O que NAO sera tocado
Declarar explicitamente os limites do patch.

Exemplos:
- nao alterar checkout
- nao alterar pagamento
- nao alterar auth
- nao abrir Fase 2
- nao mexer em documentacao sem conflito novo

### 6) Criterio de aceite
Definir evidencia objetiva:
- teste
- gate
- log
- veredito
- validacao manual controlada
- ausencia de regressao

### 7) Estado atual da Fase 1
Registrar a ordem correta atual:
1. Execucao da janela real de homologacao final da Fase 1.
2. Correcao objetiva de causa bloqueante encontrada nessa janela.
3. Aceite final de producao somente depois da homologacao final aprovada.
4. Preparacao formal do primeiro recorte pos-Fase 1 somente depois disso.

### 8) Trava
Se o agente nao conseguir preencher tipo, fonte autorizadora, escopo proibido e criterio de aceite, o patch nao deve comecar.

Escopo proibido desta regra:
- nao reescrever matriz
- nao reabrir Fase 1 funcional
- nao alterar readiness ja consolidado
- nao abrir Fase 2
- nao criar nova camada documental longa
- nao transformar essa regra em plano de produto

## Cartao operacional unico (copiar e preencher)

### 1) Classificacao pre-patch
- Tipo da mudanca:
- Fonte que autoriza:
- O que NAO sera tocado:
- Criterio de aceite:

### 2) Escopo
Para mudanças de produto ou operação, aplicar a [estratégia orientada ao resultado](PLANO_MESTRE_CONTINUIDADE_TECNICA.md#estratégia-de-produto-orientada-ao-resultado) nos campos abaixo. Reutilizar as evidências da missão.

- Titulo:
- Dominio:
- Owner:
- Prazo:
- Problema real e quem executa o trabalho hoje:
- Resultado esperado, para quem e como será percebido:
- Se houver delegação, qual regra permite executar e quem resolve a exceção:
- Fora de escopo (obrigatorio):

### 3) Fonte unica (obrigatorio)
- Documento fonte do dominio:
- Trecho/secao usada:
- Estado canonico aplicado:
- Contrato/API afetado:

### 4) Definicao de pronto (obrigatorio)
- [ ] Codigo implementado
- [ ] Criterio de aceite do dominio atendido
- [ ] Teste funcional do fluxo principal passou
- [ ] Teste de erro/edge-case passou
- [ ] Evidencia registrada (print/log)
- [ ] Documentacao sincronizada

### 5) 6 gates de execucao (bloqueia avanco se falhar)
- Gate 1 - Dominio unico: item nao mistura dominios.
- Gate 2 - Estado: transicao respeita a maquina de estados ou a classificacao vigente da matriz.
- Gate 3 - Contrato: entrada/saida e compatibilidade claros.
- Gate 4 - Seguranca: RBAC e AuditLog quando aplicavel.
- Gate 5 - Qualidade: P0 aplicavel do criterio oficial do dominio.
- Gate 6 - Documentacao: docs de fonte + status atualizados.

### 6) Evidencias minimas
- Arquivos alterados:
- Endpoints testados:
- Resultado dos testes:
- Para mudanças de interface, componentes, jornadas ou apresentação, registrar o impacto e os aceites visual e funcional em separado conforme [DESIGN §14](DESIGN.md).
- Risco residual:
- Plano de rollback:

### 7) Fechamento
- Resultado observado frente ao esperado, evidência e limite da prova:
- Se houver mudança operacional, comparar conclusão correta, retrabalho e erros com a situação anterior. Indicar o que permanece sem medição.
- Status final: `IMPLEMENTADO | PARCIAL | PLANEJADO | AUSENTE | NAO PRESUMIR | BLOQUEADO`
- Atualizacoes obrigatorias feitas:
  - [ ] Evidência da frente e registros adicionais quando exigidos pela [seção 9 do modelo de PR](PR_TEMPLATE_EXECUTION_GOVERNANCE.md)
  - [ ] documento de dominio
  - [ ] `docs/CHANGELOG_GOVERNANCE.md` (se decisao)

## Ritual semanal fixo
- Segunda: escolher dominio + top 10 itens + classificar `IMPLEMENTADO/PARCIAL/PLANEJADO/AUSENTE/NAO PRESUMIR/BLOQUEADO`.
- Terca a quinta: executar blocos pequenos, 1 PR por bloco, sem PR misto.
- Sexta: reconciliar docs x codigo + atualizar matriz + registrar decisoes.

## Ritual diario (operacao de impacto)
- Rodar `npm run ops:impact:daily`.
- Anexar/consultar `docs/ops/IMPACT_REVIEW_DAILY_SUMMARY.md`.
- Se `Overdue pending (SLA 2h) > 0`, abrir escalacao operacional no mesmo ciclo.
- Horario configuravel pelo responsavel:
  - arquivo: `config/ops-impact-schedule.json`
  - comando de janela: `npm run ops:impact:window`
  - o responsavel pode alterar `runTimes` (ex: `["09:00","14:00","18:00"]`) sem mudar codigo
  - para janelas por papel, definir `ownerRunTimes` no arquivo e executar com `OPS_IMPACT_OWNER` (ex: `OPS_IMPACT_OWNER=finance_admin npm run ops:impact:window`)

## Bloco obrigatorio de reconciliacao (docs x codigo)
Rodar antes de fechar semana:

```powershell
rg --files app/api
rg -n "IMPLEMENTADO|PARCIAL|PLANEJADO|AUSENTE|NAO PRESUMIR|BLOQUEADO" docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md
rg -n "getMockProduct|readStoreFile|writeStoreFile|idempotency|webhook|AuditLog" app lib components
```

Se houver conflito entre o que a matriz diz e o que o codigo mostra:
- registrar a prova na fonte indicada em `docs/DOCS_CLASSIFICATION.md` e reconciliar a matriz da capacidade afetada
- atualizar o documento normativo do dominio no mesmo ciclo
- registrar decisao em `docs/CHANGELOG_GOVERNANCE.md` se houver mudanca de interpretacao

## Regra de ouro
Se a decisao nao cabe claramente em um dominio, nao tem fonte autorizadora clara ou nao tem criterio de aceite escrito, nao executar.
