# Operação local do UseRuah

## Admissão de armazenamento V2.15.3.1

Antes de propor uma janela de provisionamento, executar no checkout autorizado com Node 24 e Docker Desktop local já disponível. Nunca iniciar o daemon para diagnosticar. O perfil diário e a prévia editorial continuam independentes.

| Consulta | Uso |
| --- | --- |
| `npm run storage:status` | Inventário passivo e orçamento atual do Docker, sem consultar bancos. |
| `npm run storage:inventory` | Acrescenta as áreas Git e suas métricas. Para evidência privada em JSON v1 usar `node scripts/ops/storage.mjs inventory --json` sem redirecionar por padrão. |
| `npm run storage:check -- 04b` | Simula a admissão de uma nova execução. Usar também `c1` ou `d3` para verificar criação ou crescimento. |
| `npm run test:storage-governance` | Regressões com dados sintéticos. Não provisiona Docker. |

As consultas de armazenamento só emitem saída padrão. Código 0 indica estado normal ou alerta, 2 indica bloqueio e 3 indica leitura incompleta. Verificar também o campo status. Uma consulta bem-sucedida não autoriza a operação. `dev:status`, verificações de saúde e `p04b audit` têm contratos operacionais próprios e podem consultar serviços. Não os usar para inventário. A saída detalhada inclui caminhos locais e IDs. Restringir ao operador autorizado, fora do Git.

1. Confirmar primeiro autorização, branch, imagem fixada, capacidade, ausência de dependências ativas e plano de retorno. Não parar 3311 ou 33317 para descobrir se 04B cabe. Em caso de bloqueio ou incerteza preservar o estado e encerrar a solicitação. Não usar uma versão antiga do provisionador para contornar a verificação.
2. O daemon informa consumo. A capacidade livre do disco virtual requer medição independente do operador antes de alocar. No diretório retornado por `git rev-parse --path-format=absolute --git-common-dir`, a evidência local `useruah-capacity.json` deve conter `engineId` do diagnóstico, `drive` do disco que hospeda os dados Docker (letra maiúscula e dois pontos), `availableBytes` inteiros livres no disco virtual e `measuredAt` em UTC ISO 8601. Usar medição real da mesma instalação e usuário, sem credenciais. Não inferir espaço virtual pelo espaço de C. Se indisponível, manter bloqueio. A medição vale no máximo 15 minutos. Usar o menor valor entre host e disco virtual. O marcador `useruah-capacity.used` invalida a observação já usada. Recolher nova evidência após a operação ou alteração externa. Nenhuma prova foi criada nesta entrega.
3. A admissão usa uma única reserva exclusiva `useruah-storage.lock` no diretório Git comum. Sob trava, conferir novamente engine, inventário, vagas e projeção. Para um volume novo reservar 500 MB. Para esquemas em C1 reservar apenas a diferença para o teto. C1/C2/K/04A e o leitor visual não multiplicam o volume. Respeitar a identidade privada conferida pelo controlador mesmo quando o inventário legado indicar D3 parcial. Novos D3 também preservam o ID público local. Não registrar chaves ou conteúdo de banco.
4. A reserva inclui responsável pelo processo, run, finalidade, horário, bytes e última fase. Antes do primeiro efeito uma recusa libera a reserva própria. Em falha posterior a reserva permanece para recuperação. Não repetir o comando, apagar travas, substituir IDs ou elevar o teto de oito. A operação bem-sucedida libera a reserva própria somente após reconciliação.
5. Para interrupção, comparar PID, início do processo, diretório Git comum, engine, run, labels e montagens. Conferir o último efeito comprovado e consumidores. Não concluir abandono pelo tempo. Se houver divergência, manter quarentena. Exigir revisão independente, autorização nominal e procedimento de retomada ou baixa específico antes de alterar uma reserva residual. Não há desbloqueio automático. Paradas explícitas de segurança continuam disponíveis. A retomada da aplicação diária com leitor já preparado não exige novo provisionamento.

A trava coordena os lançadores atualizados do mesmo repositório. Não impõe cotas no daemon, em comandos Docker diretos, em outros clones ou nas versões antigas. Não usar Compose direto para criar infraestrutura. A exceção de orçamento requer decisão registrada, evidência de capacidade e revisão da configuração, sem chave de bypass.

## Manutenção seletiva

Antes de planejar qualquer intervenção, aplicar a [política por finalidade](almanaque/06-INFRAESTRUTURA.md#política-de-armazenamento-por-finalidade). Respeitar a versão da aplicação e os registros do piloto. Não consultar tabelas, ler segredos, parar serviços ou criar cópias durante a triagem.

1. Conferir contexto, checkout, estado Git, commits exclusivos e consumidores. Confrontar lockfile, perfis, portas, Compose e scripts com a última medição. Verificar somente diferenças. Registrar referência remota como local se não houver consulta atual ao GitHub.
2. Usar metadados de `docker context show`, `docker system df -v`, contêineres inclusive parados, volumes e redes. Comparar IDs, labels, imagem, montagem e vínculos com o registro privado. Não imprimir variáveis de ambiente. Separar recursos de terceiros e desconhecidos. Verificar tamanho local e espaço livre no destino. Mudança de identidade suspende a ação afetada.
3. Classificar o candidato. Para cache ou build, provar reconstrução e ausência de uso. Para dados, identificar a última recuperação válida, versão compatível, dependências de chaves e ponto de retorno. Verificar manifesto e integridade. Se houver lacuna, preservar somente o delta recuperável ou justificar cópia consistente independente, cifrada e com acesso restrito. Nunca copiar diretamente arquivos de um banco ativo. Exigir autorização para nova cópia ou ensaio de restauração. Restaurar em destino separado e validar conteúdo e consistência antes de considerar o original substituível.
4. Em V2.15.3 avaliar somente E05 primeiro. Vincular o par contêiner e volume ao run, ao registro local e à prova parcial. E07 cobre o ensaio corrigido, sem substituir automaticamente o estado de E05. E08 permanece referência independente. Não manipular o contador de execuções. Nenhum outro recurso entra por associação.
5. Antes de baixa, apresentar nome, ID, ambiente, tamanho, dependências, risco, prova preservada, recuperação e economia estimada por objeto. Exigir parecer independente e autorização expressa nominal. Revalidar identidade e uso imediatamente antes. Proibir limpeza global, seleção por padrão ou exclusão em cascata. Na divergência, parar e preservar.
6. Após intervenção autorizada, comparar inventário, espaço efetivamente recuperado, referências e saúde dos consumidores com o estado inicial. Distinguir tamanho lógico de espaço devolvido ao host. Em falha interromper a sequência, recuperar pelo procedimento aprovado e registrar o resultado em [evidências](EXECUTION_TRACKING.md).

## Visual da direção · V2.14.4

1. Abra o Docker Desktop local (desktop-linux). Na Área de Trabalho, **Iniciar UseRuah** abre o navegador depois da validação. Mantenha a janela ativa. Alternativa em `useruah-c1` no Windows com Node 24 e dependências já instaladas, `npm run dev:local` ou `npm run dev`.
2. Use somente http://127.0.0.1:3311. Confira branch e SHA no terminal e SHA no cabeçalho. **Estado UseRuah** ou `npm run dev:status` diagnostica sem iniciar. A referência é o último `origin/main` local, sem sincronização. Exige main local igual à referência e checkout limpo na main ou em `fix/local-development-bootstrap` descendente (prévia operacional). Pare antes de editar ou trocar de versão. O supervisor verifica branch, SHA e alterações detectáveis pelo Git a cada 5 segundos. Divergência ou falha de leitura aciona a parada controlada. Uma aba antiga pode continuar mostrando conteúdo em memória.
3. Abra a vitrine, escolha cor e tamanho do produto sintético e veja o carrinho. **Codigo UseRuah** ou `npm run dev:code` em outro terminal emite um código de uso único por cinco minutos para Consumidor A. Não compartilhe. Saia ao terminar. A sessão, o carrinho e os códigos usam identificadores próprios. A oferta expira em 24 horas. Se vencida, solicite autorização para uma nova revisão sintética com `node scripts/db/k-offer.mjs base`. Nunca altere a anterior.
4. **Parar UseRuah** ou `npm run dev:stop` encerra o Next gerenciado e só para o MySQL que iniciou se identidade, instante de partida e ausência de clientes conferirem. Se houver recusa, confira o motivo antes de repetir. Não mate processos por porta. Um banco já ativo permanece ativo.

### Versão e transição
- `npm run dev:remote` consulta somente o SHA da main em origin. Saída 0 indica igualdade com a main local, 1 indica diferença e 2 indica consulta inconclusiva. A consulta é opcional e independente da partida offline.
- A partir do fechamento da PR 14, a entrada diária oficial é http://127.0.0.1:3311 na main de `useruah-c1`. A branch `fix/local-development-bootstrap` fica preservada como referência. Não iniciar a aplicação histórica em 3000.
- Após integração autorizada por D1, verificar árvore, ancestrais e CI da main. Parar o visual, conferir checkout limpo e disponibilidade da main nas worktrees. Atualizar as referências sob autorização, trocar manualmente para main e avançar somente por fast-forward até o SHA validado. Preservar a branch anterior. Conferir os quatro atalhos, versão no terminal, status e navegador. Se houver divergência, interromper e preservar referências e dados. A prévia da reconciliação visual exigirá uma janela própria após D1.
- Em VISUAL_DB_START_UNCERTAIN, o banco pode estar ativo. Conferir identidade, instante de partida e clientes antes de qualquer ação. Não iniciar o contêiner por outro processo durante a partida ou parada. O bloqueio local coordena apenas processos participantes, e a inspeção Docker não é atômica com a operação.

### Fronteiras e recuperação
- Reutiliza o contêiner C1 existente em 33317, MySQL 8.4.9, UUID e quatro migrações conferidos. O leitor visual só tem SELECT em schema_migrations e catalog_items de useruah_journey_disposable. Sem aceite, pedido, fabricação ou pagamento. D3 em 33316 tem catálogo vazio. Não usar 3306 ou a antiga aplicação em 3000 como alternativa.
- Sem .env, DATABASE_URL herdada ou parâmetros 04A. Em conflito de versão, porta ou diretório, identifique o processo e o checkout antes de agir. Não há pull, troca de branch, instalação, migração ou provisionamento automático. Para build e outras jornadas exclusivas, pare primeiro o visual.
- Leitor ausente ou preparação incompleta exige revisão e autorização específica. Apenas `node scripts/ops/dev-local.mjs setup` prepara ou retoma .c1/visual.pending.json. Não substitui uma conta finalizada. Preserve .c1 privada, inclusive credenciais. Investigue eventual .c1-control.lock órfão antes de qualquer intervenção.
- Em indisponibilidade, confirme Docker e contêiner pelo diagnóstico. Após restabelecer a mesma instância, aguarde a recuperação do runtime e tente novamente. Reinício externo invalida a autoridade de parada do banco. Se necessário, reinicie só o perfil. Não remova volumes nem use dados de demonstração como substituto da leitura.
- `npm run test:visual` usa simulações. `npm run qa:visual` usa Chromium com oferta base ativa e identificação sintética na instância gerenciada. Execute apenas em janela autorizada. Não gera pedidos.

## Prévia do Design System · V2.14.5

A galeria usa o mesmo projeto Next da loja. Durante a revisão, mantenha a main diária em `useruah-c1` na porta 3311. O nome da worktree `useruah-d3` identifica a pasta de trabalho. A prévia em 3312 dispensa Docker, MySQL, credenciais e preparação de D3 ou C1.

1. No Windows com Node 24 e dependências instaladas, abra a raiz de `useruah-d3`. Confira a branch `feat/living-design-system` com `git status --short --branch`. O inicializador recusa arquivos `.env` e variantes, exceto `.env.example`.
2. Para revisar um commit com a árvore limpa, execute `npm run dev:design-system`. Para editar com alterações locais, escolha `npm run dev:design-system:work`. Mantenha o terminal aberto.
3. Abra [a galeria local](http://127.0.0.1:3312/design-system) pelo IP literal. Confira **Prévia** ou **Trabalho local** e compare os oito caracteres do SHA com o início do SHA no terminal. Em trabalho local, o SHA identifica a base e não inclui as edições pendentes.
4. Para encerrar, execute `npm run dev:design-system:stop` em outro terminal na mesma pasta. O comando usa o canal de controle da worktree. Se a porta estiver ocupada e não houver prévia gerenciada, identifique o processo antes de agir. Preserve o serviço diário.

O [inicializador](../scripts/ops/dev-design-system.mjs) usa o cache `.next-ds`. A cada cinco segundos verifica branch e SHA nos dois modos e exige árvore limpa no modo de revisão. Em caso de parada, confira `git status --short --branch` e o terminal antes de reiniciar. Uma aba aberta pode conservar a imagem anterior. Pare a prévia antes de trocar de commit ou executar o build na mesma pasta.

Desde a PR 15, o perfil visual de `npm run dev:local` também habilita `/design-system` em 3311. A prévia separada não atualiza a main. Consulte os [limites da simulação](almanaque/08-JORNADAS-E-CONTRATOS.md).

## Histórico técnico de D3

## Operação D3 · 29/12/2026

Plano Mestre § 62. Somente desenvolvimento técnico local autorizado. Nenhum produto cadastrado, pedido, pagamento, migração histórica ou liberação pública. O ambiente normal desta prova é um catálogo vazio. As instruções anteriores de Compose na porta 3306 não são um caminho de recuperação para D3.

### Limite para C1

D3 exige catálogo vazio e conta de aplicação somente para leitura. A exceção do Plano Mestre § 63 autoriza somente o ambiente independente descrito abaixo. Preserve a prova original de D3. A autorização de catálogo não se estende a pedidos, pagamentos, fabricação, idempotência ou eventos financeiros.

### C1 · Catálogo sintético isolado

Na worktree temporária `useruah-c1`, branch `feat/c1-isolated-synthetic-catalog`, usar Node 24, dependências próprias do lockfile e Docker Desktop local. Não copiar .env ou .d3. O [controlador](../scripts/db/c1.mjs) exige a imagem D3 já disponível pelo mesmo digest. MySQL 8.4.9 em 127.0.0.1:33317, banco useruah_c1_disposable, contêiner useruah_c1_mysql, volume useruah_c1_mysql_data e rede exclusiva 10.211.17.0/29. Recusar colisão, sem limpar redes ou volumes existentes.

- Para retomar, `npm run c1:status` verifica identidade, grants, esquema, cinco tabelas vazias e zero ou um rascunho. `npm run c1:verify` exige o rascunho e verifica a leitura real com S1/S2 e ocultação pública. Não inicia Next.
- Somente em preparação autorizada, `npm run c1:up` reserva recursos próprios, aplica 001–004 pelo migrador e separa leitor e carregador. Preservar .c1 privada e o volume juntos. Se o Compose falhar antes de criar o contêiner, corrigir a causa antes de retomar a reserva identificada. Parar em caso de divergência.
- `npm run c1:seed` insere uma vez ou confirma equivalência. `npm run c1:stress` testa concorrência e, se vazio, rollback inicial. O carregador só lê e insere em catalog_items. Colisão divergente interrompe a carga. Commit ambíguo exige reconciliação por outra conexão. Nunca repetir escrita às cegas.
- Desde C2 o MySQL de C1 hospeda também a vitrine. Não executar `npm run c1:restart` durante seu uso. Comparar a assinatura de `c1:verify` antes e depois. Sem fallback local. A aplicação D3 continua separada e o bootstrap genérico recusa o destino C1.
- Não usar referências fictícias para publicação ou produção. Preservar os volumes históricos `loja_useruahcombr_mysql_data` e `useruah_db2_history_20261222`. Não usar comandos de remoção ou limpeza global.

### C2 · Vitrine experimental

Plano Mestre § 64. Na mesma worktree, branch `feat/c2-experimental-storefront`. O [launcher](../scripts/db/c2.mjs) exige Docker local, identidade C1 verificada, nenhuma configuração herdada de banco e estado privado correspondente. O serviço 33317 contém dois bancos. C1 fica em draft. C2 usa `useruah_journey_disposable`, contas segregadas, migrações 001–004 sem alteração e nenhum acesso comercial pela conta da aplicação.

1. `npm run c2:status` valida esquema, grants e cardinalidades. O destino já foi provisionado. `npm run c2:provision` é exclusivo da primeira preparação autorizada, recusa recursos existentes. Divergência exige parar e reconciliar a identidade, sem recriar, apagar ou trocar credenciais.
2. Confirmar a porta livre antes de `npm run c2:app`. Se estiver ativa, usar o processo verificado. Inspecionar [vitrine](http://127.0.0.1:3311/shop) e [peça](http://127.0.0.1:3311/product/fixture-shirt) em perfil isolado. Usar o IP literal. Reiniciar apenas o Next C2 em caso de interrupção. A aplicação não autoriza compra.
3. `npm run test:c2` cobre contratos locais. `npm run c2:qa` exige Chromium local e autorização de curadoria. Em destino vazio prepara a peça e a revisão em transação, comprova invisibilidade, aprova com administrador sintético e publica por curadoria. Em destino publicado não republica. A oferta vence em 24 h a partir da criação. Expirada, a tela retira o preço e o teste de disponibilidade deve falhar. Não alterar o relógio do servidor, prorrogar ou reinserir automaticamente.
4. Manter .c1 privada junto ao volume compartilhado. .c2-store contém auditoria sintética, .c2-evidence guarda capturas locais. Não comitar esses diretórios, .next-c2 ou alterações geradas por Next em next-env.d.ts e tsconfig.json. Verificar cada diferença antes de restaurar apenas a geração automática. Encerrar uso experimental no aceite ou diante de incompatibilidade material.

### 03B · Inspeção local

**Exceção encerrada no aceite de 03B.** Preservar o ambiente e as evidências de `.c2-evidence/k132`. O procedimento abaixo depende de nova autorização.

Em `useruah-c1`, referência `feat/k1-k2-experimental-cart`, executar `npm run k:status` antes e depois da prova. Reutilizar a instância 33317 e o serviço 3311. Somente com a porta livre iniciar `npm run k:app`. Abrir `http://127.0.0.1:3311/shop`, selecionar as peças e acessar `/cart`. Gerar um código local com `node scripts/db/k-code.mjs A` ou `node scripts/db/k-code.mjs B`. Inserir no campo Código de acesso. Uso único em cinco minutos, sessão de trinta minutos. Não copiar códigos para registros. Sair antes da troca.

Para nova oferta, escolher explicitamente `node scripts/db/k-offer.mjs base` ou substituir o cenário por `price`, `shipping`, `days`, `unavailable`, `capacity` ou `expired`. Cada chamada cria uma versão sintética em `.c2-store/k-offers` por 24 horas ou já vencida. A anterior permanece registrada. Recarregar a vitrine e reconfirmar mudanças. Nunca ajustar o relógio. As provas `npm run qa:k1` e `npm run qa:k2` exigem oferta base vigente. K2 inclui K1. Capturas locais em `.c2-evidence/k`. Reverter o perfil antes de usar o launcher original de C2. Sem reprovisionamento.

### Preparação e uso no Windows

Use a worktree isolada `useruah-d3` na branch `fix/d3-mysql-runtime-recovery` ou na base técnica `infra/d3-isolated-mysql` para a preparação do banco. O runtime corrigido está na branch de recuperação. Exija Node 24, dependências do lockfile, Docker Desktop com contêineres Linux, Compose e imagem local MySQL 8.4.9 pelo digest de `docker-compose.dev.yml`. Não copie .env, .tmp-store, node_modules ou caches da outra aplicação. Em cópia nova instale com `npm ci --ignore-scripts --no-audit --no-fund`. Mantenha LF e o BOM original dos SQLs. Se a verificação de bytes falhar, compare com os blobs oficiais antes de corrigir apenas a cópia descartável. Não substitua checksums já aplicados.

| Comando | Resultado esperado |
|---|---|
| `npm run d3:up` | Cria os recursos exclusivos na primeira execução. Aguarda saúde, prepara o esquema com a aplicação parada e confere a prontidão. |
| `npm run d3:app` | Confere o banco e inicia o Next.js separado em [127.0.0.1:3310](http://127.0.0.1:3310). |
| `npm run d3:status` | Mostra identidade, versões, estrutura, privilégios, contagens e PID do controlador se ativo. |
| `npm run d3:restart` | Reinicia somente os dois serviços D3 já preparados e revalida a base. |
| `npm run d3:stop` | Encerra o Next D3 e para o contêiner sem remover o volume. |

A primeira execução reserva `useruah_d3`, contêiner `useruah_d3_mysql`, volume novo `useruah_d3_mysql_data` e banco `useruah_d3_disposable` em 127.0.0.1:33316. O diretório privado .d3 contém segredos aleatórios, UUID e estado da cópia. Nunca o publique, copie para outra instalação ou descarte com o volume ativo. A conta `useruah_d3_migrator` aplica 001–004 pelo migrador oficial sob trava na conexão. A conta `useruah_d3_app` só lê. A inicialização da aplicação não executa DDL em D3. A CI conserva o próprio destino e as próprias permissões.

### Falha e recuperação

- Docker ausente, porta ocupada, identidade divergente, credencial rejeitada ou migração inválida exigem correção do destino. Interrompa e preserve o estado. Não eleve permissões ou use o Compose histórico. Se restar uma trava local após interrupção, comprove que não há controlador de operação em execução antes de autorizar sua remoção.
- Para o ensaio restrito, `npm run d3:db-stop` e `npm run d3:db-start` controlam apenas o MySQL. `npm run d3:app-stop` para apenas o Next D3. Após falha transitória, aguarde até 30 s após o último ciclo e recarregue. O processo não repete escritas com desfecho incerto.
- No PowerShell da worktree, valide o PID e a porta, defina `$env:USERUAH_D3='1'` e use `node scripts/qa/qa-d3-browser.mjs healthy` ou `node scripts/qa/qa-d3-suspension.mjs`. O navegador efêmero bloqueia APIs e saídas comerciais. A prova de recuperação usa `initial-down` antes da primeira consulta, `healthy` após a volta, `down` após interromper durante o uso e `recovered` após a segunda volta, com o mesmo PID. Provas em `%LOCALAPPDATA%\UseRuah-D3\evidence`.
- Descarte somente com autorização específica, após parar D3, verificar volume, proprietário e UUID. Não usar limpeza global. A porta 3000 e os dois volumes históricos ficam fora desse procedimento.

## Outros ambientes · referência histórica, fora de D3

Os comandos abaixo pertencem a procedimentos separados e não autorizam outros serviços ou verificações financeiras em D3.


## MySQL descartavel no CI de qualidade

O workflow `.github/workflows/quality-and-smoke.yml` reaproveita a versao `mysql:8.4` do ambiente local, mas usa **servico Docker descartavel por execucao**, banco `useruah_ci`, usuario especifico de QA e senhas efemeras derivadas da identificacao da execucao. Nao ha volumes persistentes, credenciais de pagamentos reais ou compartilhamento com homologacao e producao.

Antes de executar migracoes, o workflow recusa `DATABASE_URL` que nao seja `mysql://...` apontando para `127.0.0.1:3306/useruah_ci`. Executa o migrador ja existente (`npm run db:migrate:mysql`), define `PAYMENT_PERSISTENCE=mysql` para `next build` e `next start` e proibe fallback silencioso. Essa prova nao substitui homologacao com dados e integracoes reais.

A pagina inicial consulta o catalogo publicado, portanto deve ser renderizada dinamicamente no Next 15 em vez de congelar na compilacao um banco de QA sem produtos. O smoke de `/product/1` no banco vazio deve retornar `404` (produto nao publicado), nao um `200` ficticio. A apresentacao HTTP de item publicado e a atualizacao da home foram comprovadas em MySQL descartavel pela execucao GitHub Actions 46177184835 (commit `5b42bc5`); isso nao constitui homologacao de curadoria ou de publicacao administrativa com dados reais.

Para testar a vitrine com item realmente publicado sem criar um fluxo administrativo paralelo, o CI executa `qa-storefront-live-published.mjs` **depois** dos smokes da base vazia. O teste insere um registro de apresentacao temporario, comprova `draft` oculto, `published` visivel e home atualizada apos nova consulta, e apaga somente seu registro em `finally`. Nao equivale a homologacao de publicacao pela curadoria, nem prova de pagamento ou estoque.

**Nao usar esse banco para simular pronta-operacao financeira.** Os alertas financeiros continuam bloqueantes na verificacao operacional manual e no runbook de cutover.

## Check operacional minimo
1. `npm run check`
2. `npm run qa:payments21`
3. `npm run qa:coreops`
4. Confirmar que webhook continua idempotente e timeline de eventos retorna no status.

## Politica temporaria de execucao (EPERM)

Enquanto o ambiente local estiver com bloqueio `spawn EPERM`, padronizar:
- Executar `build` e `QA` com permissao elevada.
- Registrar no PR/evidencia quando a elevacao foi necessaria.
- Nao bloquear entrega de dominio por esse ponto, mas manter item de infraestrutura aberto para correcao definitiva.

## Politica de persistencia
1. Manter contrato API congelado.
2. Usar MySQL como fonte oficial do runtime local integrado.
3. Usar SQLite ou `dev-store` somente quando uma suite de QA declarar explicitamente esse modo.
4. Nao aceitar fallback silencioso de MySQL para arquivo local.
5. Reexecutar QA automatica antes de levar a mesma stack para homologacao ou producao.

## Migração e backfill

```bash
npm run db:migrate:mysql:plan
npm run db:migrate:mysql
npm run db:readiness:mysql
npm run db:backfill:authority
npm run db:backfill:authority:audit
npm run db:backfill:promotion:preflight -- --manifest=path/to/manifest.json
```

- O comando de migração é idempotente e registra checksum em `schema_migrations`.
- O backfill executa somente com escopo explícito, por exemplo: `npm run db:backfill:authority:execute -- --allow-prefix=ORG-APROVADO-`.
- Nunca executar backfill de todo `.tmp-store` sem classificar seeds, QA, histórico e ambiente de origem.
- Depois de qualquer backfill, repetir readiness, contagens, restart e os fluxos críticos do domínio.
- O auditor de backfill é somente leitura e deve passar antes de qualquer aprovação de prefixo.
- O preflight externo exige snapshot com SHA-256, URL HTTPS externa, escopo sem curingas, backup, rollback e segredo de banco presente; nunca imprime o segredo.

### 04A · Janela encerrada

Ao fechar 04A, o perfil K foi restaurado em 3311. A V2.14.3 passou a reservar essa porta ao visual durante seu uso. Preservar o MySQL descartável 33317. Para inspeção autorizada, `node scripts/db/p04.mjs status` confere servidor, permissões, estrutura e contadores. O esquema useruah_04a_disposable reutiliza as definições existentes sem migração comercial. Esperados um aceite, um pedido e uma chave. Não reprovisionar nem repetir a demonstração.

Uma nova janela exige autorização. Nunca sobrepor os processos de 3311. Após identificar e encerrar somente o processo exclusivo, o modo `restore` de scripts/db/p04.mjs recupera K. Conferir sessão e bloqueio das rotas 04A. Se houver trava de oferta residual, investigar o titular antes de qualquer intervenção. Preservar a cópia sintética da tentativa em .c1 sob acesso restrito, fora do Git. Sem armazenamento local não há recuperação automática entre dispositivos.

### 04B · Piloto isolado

**04B aceita em V2.15.2. Janela fechada. Não interromper o ambiente diário.** Após a PR 16, C1 voltou com o supervisor em 3311 e o mesmo MySQL visual em 33317. Verificar origin/main antes da transição, pois um fetch prévio pode adiantar a referência e fazer status recusar a versão antiga. Usar apenas a parada gerenciada após confirmar a identidade. Oferta vencida ou ausente não deve ser renovada automaticamente. A proposta V2.15.3 limita a primeira avaliação a E05, cerca de 207,1 MB, mediante autorização específica e recuperação verificável. Referência local em D3, `.tmp-browser-shots/pilot04b/manutencao-152.md`. O procedimento abaixo é histórico. Oito entradas em `.c1/04b` esgotam o limite de `new` em `scripts/db/p04b.mjs`. Parar contêineres mantém os registros. A trava da branch também impede reprodução direta na main após integração. Não apagar registros, elevar o teto ou reutilizar instâncias. E08 é a referência independente de F3. Preservar também E07 para perda de resposta.

Proposta para futura janela, ainda sem implementação ou autorização, conforme [retenção](almanaque/06-INFRAESTRUTURA.md#retenção-docker) e [execuções nominais](EXECUTION_TRACKING.md).

1. Antes de qualquer parada, exigir revisão autorizada da guarda de branch com SHA aprovado e ancestralidade verificada, além das verificações atuais de plataforma, imagem, portas e perfil. Usar contexto novo de navegador por execução, pois as chaves são compatíveis com 04A.
2. Sob trava exclusiva, cruzar registros, label `useruah.04b`, IDs, montagens, volumes, execução e UUID previamente comprovado. Bloquear em caso de lacuna, duplicidade, recurso ativo, tentativa interrompida sem reconciliação ou orçamento desconhecido. Não abrir bases históricas.
3. Separar histórico preservado de recursos residentes, incluindo os parados e reservas em andamento. Manter máximo de oito residentes e exigir orçamento aprovado em bytes para consumo atual, crescimento e reserva livre. Reservar antes de criar e verificar a identidade nova antes de usar. Na falha, reter a reserva até reconciliação e restaurar o perfil diário conforme o procedimento autorizado.
4. Só após aceite e resguardo verificável, avaliar E05 parcial e E01 com reprodução E08, depois E02–E04 e E06 mediante preservação de cada prova específica. E07 somente com prova substituta. Exigir autorização nominal, reconferir dependências e medir antes e depois. Guardar histórico de baixa. Nenhuma dessas condições autoriza excluir recursos.

Somente Windows com Node 24, Docker Desktop linux local e mysql:8.4.9 já instalada. Autorização específica para cada janela e orçamento. Usar somente useruah-d3 dedicada, sem prévia ativa, em revisão já integrada e autorizada. Conferir SHA, diff, portas, espaço e ausência de .env real. Preservar a worktree diária useruah-c1. Não usar provisionamento, restauração ou credenciais de 04A. O ID de pedido fixo não identifica a execução. Registrar também run e UUID do servidor.

#### Autorização local 04B

Com oito ensaios residentes, a criação permanece bloqueada. A PR não autoriza ensaios. Em janela futura, conferir D1 e a referência remota antes de usar a cópia local de origin/main. Enquanto D3 servir a V2.16, preservar a prévia e não iniciar o piloto.

O operador autorizado mantém useruah-04b-approval.json no diretório Git comum, privado, fora do versionamento e sem credenciais. Usar arquivo regular, sem links, até 4096 bytes. É um atestado operacional local sem assinatura digital. Quem possui escrita nesse diretório faz parte da fronteira de confiança.

- decision identifica a autorização específica da direção. expiresAt informa o fim da janela em UTC ISO 8601. checkout é o caminho físico absoluto da D3 no Windows. head e tree são os hashes completos da revisão limpa e da árvore. engineId e image correspondem ao Docker Desktop Linux local e ao ID imutável da imagem homologada.
- Para criar, operations contém apenas new e run é nulo. A reserva exclusiva e a prova de capacidade continuam obrigatórias. Para operar, substituir pelo atestado nominal com run igual ao UUID emitido e operations restrita aos atos autorizados. Contêiner e volume precisam da mesma etiqueta useruah.04b.revision. E01–E08 permanecem fora desse fluxo.
- Para QA, scenario identifica exatamente o modo do roteiro. Exigir launch e audit, mais offer exceto em recover. Para rollback e commit incluir a permissão de mesmo nome. A aplicação temporária aceita escritas experimentais. A leitura isolada usa somente audit.
- Conferir as alterações de tipos do Next antes de executar o CLI separado. Durante o cenário e na parada nominal, apenas a alteração exata de rotas e inclusão dos tipos de .next-c2 é reconhecida. Para stop, manter a revisão de origem sem outras mudanças e a autorização nominal válida. Se a main avançou, a revisão deve continuar ancestral dela. Se houver divergência ou expiração, preservar os recursos e reconciliar a autorização com a direção.

#### Procedimento de janela autorizada

1. Antes de qualquer parada, conferir a [admissão de armazenamento](#admissão-de-armazenamento-v21531) em D3 e todas as autorizações. Com oito ensaios a janela fica bloqueada. Apenas em janela futura validada, conferir a main e `npm run dev:status` em C1. Após autorização interromper via `npm run dev:stop`. O supervisor pode parar o MySQL visual que iniciou. Preservar o volume. Confirmar 3311 livre. Não usar navegador diário, cookies e armazenamento compartilham origem.
2. Em D3 confirmar 33318 livre e nenhum contêiner 04B ativo. `node scripts/db/p04b.mjs new` cria um único cenário vazio, volume e credenciais exclusivos, emite run e UUID e confere as tabelas. A preparação direta de catálogo, arte e revisão sintéticas inclui a transição para publicado. Não é uma demonstração de publicação pela interface de administração. Nunca copiar .c1 entre ambientes. Interromper se a identidade ou contagem divergir.
3. `node scripts/qa/qa-p04b.mjs <run> journey` inicia a aplicação em 127.0.0.1:3311, abre contexto Chromium novo, percorre /shop → camiseta → Preta M e Areia M → carrinho → identificação A → aceite v1.0 → confirmação e recibo. Confere repetição, troca de conta, reinício e recuperação em outro contexto, encerrando a aplicação temporária. Para ler novamente o comprovante do mesmo cenário usar `recover` em vez de `journey`. Nenhum modo aceita perfil persistente do navegador.
4. `node scripts/db/p04b.mjs audit <run>` confere a instância. Esperar um aceite, um pedido e uma chave após journey. `node scripts/db/p04b.mjs stop <run>` para somente o contêiner identificado e mantém o volume. Para rollback, equal, distinct, loss e commit começar sempre no passo 2 com nova execução. Nunca recriar para recuperar uma resposta incerta. Na falha, confirmar o estado da execução e os processos próprios antes de retomar.
5. Após encerrar a janela, confirmar 3311 livre. Em C1 usar `npm run dev:local`, conferir `npm run dev:status`, SHA da main e /design-system 200. Em D3 verificar os dois arquivos gerados por Next (next-env.d.ts e tsconfig.json), retirando exclusivamente as diferenças automáticas da pasta .next-c2 após conferir a base. Não descartar outras mudanças. Sem limpeza de recursos ou nova demonstração sem autorização.
