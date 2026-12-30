# Registro de evidências e ponte para o histórico

## V2.15.3.2 · Separação da governança de armazenamento

A branch local `fix/storage-governance-21532` conserva o fechamento de 04B em `c759496`, base comum com `feat/editorial-storefront` em `c78c776`. A prévia `e66f2ee` e sua documentação `5a605dc` ficam em D3. Preservar essa referência e a Onda 2B em `0807f8f`.

| Origem em D3 | Reaplicação local | Escopo |
| --- | --- | --- |
| `5f8ab78` | `8aaeb33` | Política e continuidade |
| `5124458` | `0990239` | Recursos residentes e capacidade |
| `c22ce91` | `94cb180` | Admissão e interrupções |
| `47b5e93` | `05d9582` | Inventário e regressão |
| `c78c776` | `9ab2857` | Registro de governança |

**Conferência da reaplicação.** Os intervalos `5a605dc..c78c776` e `c759496..9ab2857` apresentam os mesmos 32 caminhos e as mesmas linhas adicionadas e removidas, na mesma ordem. O contexto em `package.json` e neste registro difere por causa da base editorial. Essa comparação termina em `9ab2857`. Conferir separadamente os ajustes posteriores, os testes e a revisão do SHA candidato.

**Correções.** Sete consumidores reconhecem os códigos de armazenamento com dígitos e rejeitam conteúdo desconhecido. A validação de Compose normaliza CRLF como os provisionadores. A [autorização 04B](LOCAL_DOCKER_DATABASE_RUNBOOK.md#autorização-local-04b) exige revisão, árvore, operação e ambiente dedicados. As provas locais desta mudança são sintéticas. Uma aprovação da CI não libera ensaios reais ou integração.

**Limite da evidência.** As seções V2.15.3.1 e “Armazenamento após V2.16” abaixo retratam a execução original em D3. Os tamanhos, as 70 áreas, as portas e os resultados dos testes pertencem àquela medição. Preservar o inventário privado e os trabalhos locais de campanha e suporte. A separação não autoriza baixa, novo provisionamento, publicação ou avanço do cronograma.

**Retomada da vitrine.** Se a governança for integrada, partir da main então validada. Comparar os dois commits editoriais com essa base e portar apenas as diferenças necessárias após autorização. Reconciliar scripts, documentação e controles de capacidade sem duplicar os cinco commits da tabela. Manter D3 intacta até conferir a recuperação da prévia e obter aceite visual separado.

## V2.15.3.1 · Governança efetiva de armazenamento · 30/12/2026

A direção aprovou os [limites iniciais](almanaque/06-INFRAESTRUTURA.md#orçamentos-iniciais-aprovados-em-v21531) e teto agregado local de 6 GB. Preservada a cadeia 5f8ab78 → 5124458 (controle) → c22ce91 (lançadores) → 47b5e93 (inventário e regressão). Sem integração remota. V2.16 aguarda aceite visual. Onda 2B em 0807f8f. Piloto 17/17, geral 17/26, sem alteração de cronograma ou autorização financeira.

**Evidência privada.** Em useruah-d3, `.tmp-browser-shots/pilot04b/inventario-21531.json`, 548.296 bytes, SHA-256 `e65f383280e59564453f90b3ab826db52b635f61c283dee53727d8d0ea729b11`. Foto em 47b5e93 antes do commit documental. Preservar até substituição validada. Leitura das 70 áreas sem alteração das originais. 2 operacionais, 2 pendentes e 66 históricas. Zero candidatas a retirada integral. Nas 67 auditorias há 65 árvores distintas e 221 commits exclusivos distintos em relação à main, sem equivalência integral identificada por git cherry. Isso não exclui aproveitamento seletivo de código. Os pares 269818b e 917f619 compartilham HEAD dentro de cada par, sem comprovar equivalência de dados locais.

Campanha em 269818b com 11 modificados e dois não rastreados, suporte em 7aba6d7 com nove e dois. Manifesto privado UseRuah-preservacao-20261128-155956-392491 conferido com o acompanhante, 24 fontes e dez artefatos conferidos por SHA-256. Sem prova de restauração ou cobertura integral de ignorados. Sem nova cópia. O vínculo de node_modules de audit/nonfinancial-integration depende da raiz histórica, contado uma vez. Sem autorização para compartilhar ou retirar essa instalação.

**Consumo.** 8.129.545.458 bytes lógicos incluindo 2.050.611.487 nas auditorias, dos quais 1.032.835.692 em builds e 600.509.342 em evidências. Não somar subconjuntos. Sem medição física global. Docker com 27 recursos, 3.432.600.006 bytes estimados, 57,21% do teto. Oito ensaios parados e zero vagas. Sem divergências detectadas no inventário, D3 legado parcial sem ID local de contêiner. Diagnóstico de criação 04B recusado por limite e capacidade virtual desconhecida. Não iniciar janela. As duas provas abaixo de cache foram medidas por atributos de alocação NTFS, sem hardlinks identificados.

### Proposta nominal de manutenção sem autorização de baixa

| Recurso e proprietário funcional | Finalidade, dependências e uso | Tamanho e economia potencial | Recuperação, risco e condição |
| --- | --- | --- | --- |
| E05 · QA 04B · contêiner e volume `useruah-04b-a2d4c17a-afc8-47cd-9fa3-0ac991785e38`, contêiner `55066333b9abcf64a3c52fb31976c4f69dc31119396c26586bfef2beb81ccd73` | Prova parcial de recuperação. Registro privado, MySQL 8.4.9 e evidências E07/E08. Encerramento confirmado 30/12/2026 12h55 UTC | Volume estimado em 207,1 MB. Camada gravável 0 B. Retorno físico ao host indeterminado | Alto. E07 cobre o cenário corrigido, sem restaurar E05. Exigir recuperação independente comprovada, conferência do run e consumidores, revisão e autorização nominal. Preservar demais volumes |
| `useruah-d3/.next-ds` · Design System | Build temporário. Depende de fontes, perfil e lockfile. Uso exato desconhecido, última modificação 30/12/2026 10h08 UTC | 113.496.718 B lógicos, 113.646.832 B alocados | Moderado. Identificar SHA produtor e provar reconstrução. Preservar evidências e confirmar inatividade por sete dias antes de revisão |
| `useruah-d3/.next-c2` · Engenharia do piloto | Build experimental usado por mais de um fluxo. Uso exato desconhecido, última modificação 30/12/2026 13h00 UTC | 123.994.752 B lógicos, 124.207.176 B alocados | Moderado. Confirmar consumidores C2/K/04A/04B encerrados, versão e reconstrução segura sem tocar no pedido. Mesmas condições de retenção |

Todos dependem de autorização nominal posterior. Até 444,6 MB lógicos sob avaliação. Zero bytes liberados. A alocação medida não garante espaço devolvido. Excluídos os builds ativos, recursos de terceiros, demais volumes e as áreas Git completas.

**Validação local.** 31 testes de armazenamento, concorrência real entre dois processos sintéticos, recusa de permissões, falhas intermediárias, travas residuais, reconciliação e inventário. Compose validado por config com parâmetros fictícios. Passaram pré-integração local com impacto 04B, contratos 04A/B, C1/C2, perfil visual, MySQL runtime, agentes, fronteira financeira e editorial. Revisão independente levou ao cruzamento de labels, proteção de caminhos, consumo único da medição e recuperação do leitor visual se a reconciliação falhar. Sem criar infraestrutura, restaurar bancos, exercer DDL, interromper o diário, recompilar a prévia ou executar CI remota. Ver [procedimento](LOCAL_DOCKER_DATABASE_RUNBOOK.md#admissão-de-armazenamento-v21531).

## Armazenamento após V2.16

30/12/2026 · Reconciliação por metadados antes da manutenção. Sem baixa, backup, acesso a tabelas ou intervenção nos serviços.

- GitHub e C1 em main bba2685. D3 em feat/editorial-storefront 5a605dc com três commits além da main, incluindo c759496 e e66f2ee. Onda 2B em 0807f8f com seis exclusivos e cinco da main ausentes. As duas referências de trabalho não foram resolvidas no GitHub. Preservar ambas localmente. 70 worktrees registradas, sem inferir o estado das demais.
- Entre main e 5a605dc, cinco novos scripts npm, sem mudança de dependências, lockfile, Compose, Dockerfile ou workflows. Mesmo blob de lockfile em C1 e D3 (1c0e33d). D3 com Next 15.5.19, React 19.2.7 e sharp 0.34.5 transitivo. Validar disponibilidade de sharp antes de reconstruir a prévia.
- Desktop Linux local, 11 contêineres, 12 volumes e três redes do projeto compatíveis com a medição privada de 04B. Nenhum recurso Docker novo identificado para V2.16. Imagem mysql:8.4.9 1487abffa4fa compartilhada, cerca de 812 MB. C1 saudável em 33317, aplicação em 3311 e prévia local em 3312. D3, DB2 e oito ensaios parados. Preservar a porta 3000 alheia à prévia.
- Volumes em MB decimais aproximados. Original sem contêiner 269,7, DB2 256,3, D3 209,8, C1 228,5 e oito de 207,1 cada. Total de 2.621,1 MB. E05 (55066333b9ab) permanece candidato condicional. E07 e E08 protegidos. Referência privada em D3 `.tmp-browser-shots/pilot04b/manutencao-152.md`. Cache global de 48,55 GB sem atribuição ao projeto.
- Tamanho lógico em MB. D3 com .next 1.086,3, .next-editorial 606,9, .next-ds 113,5, .next-c2 124,0 e node_modules 690,3. Capturas 42,6 incluindo 8,4 editoriais. C1 com .next 798,5 e node_modules 690,3. Disco C com cerca de 1,47 TB livres, sem inferir capacidade interna do Docker. Não somar caches e volumes como economia.
- [Política](almanaque/06-INFRAESTRUTURA.md#política-de-armazenamento-por-finalidade) transversal. Limites e prazos propostos aguardam deliberação. [Manutenção](LOCAL_DOCKER_DATABASE_RUNBOOK.md#manutenção-seletiva) condicionada à autorização nominal. V2.16 segue em avaliação visual.

## V2.15.2 — Encerramento experimental de 04B em 30/12/2026

A [PR 16](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/16) integrou os cinco commits sob D1 na main `bba2685f6220619d67cc66882225ff31043c52b0`. Pais `591dca34e1e27d17927c6705f1402c9eb1fd223f` e `41c108499afacb747d90fb47ffe12ac325348a52`. A árvore `e48531ff6044e9d4e9f54367ccfb57e11cfb3069` coincide com a candidata e a simulação 7a7c557. Rulesets 30169264 e 30286240 preservados.

[CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52762168359) e [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52766781126/job/163321078394) com 559/559 cada. A PR validou papéis e impacto, o push executou check diretamente. Ambos cobriram os 11 testes 04B, os dois casos MySQL de 04A, compilação, inicialização, rotas e atualização da vitrine. Nenhum desses jobs repete F3. As referências E01–E08 correspondem ao quadro experimental de V2.15 abaixo. Nenhum novo pedido, aceite ou acesso ao esquema histórico.

### Aceite sequencial da Missão III A

| Entrega e critério original | Implementação e testes | Evidência, limite e resultado |
| --- | --- | --- |
| F1 após P2. Do cadastro à consulta, conferir variantes, quantidades e total antes de pagar | `scripts/db/p04b.mjs`, KIdentity, KProvider, Simulation e `lib/p04-orders.ts`. Testes p04-terms, p04-contract e 04b-orders | E01 e E08. Preparação sintética por código conforme escopo V2.15, autenticação e jornada no navegador. Sem prova de cadastro administrativo por tela. Aceite D4 v1.0, pedido persistido e recibo congelado consultado pelo titular, sem etapa financeira. Concluída e aceita. |
| F2 após F1. Simular perda de resposta, reenvio e mudança de estoque. Reabrir, consultar e excluir duplicidade e produção | `lib/k-quote.ts`, `lib/p04-attempt.ts`, `lib/p04-store.ts`. Testes p04-store, p04-mysql, 04b-cart e 04b-orders | E01 duplo clique. E02 muda o estoque booleano de v3 para falso, sem alterar quantidade física. Preço, indisponibilidade e expiração recusados. Rollback real. E03–E04 comprovam sobreposição HTTP. E06 simula confirmação perdida após commit real. E07 substitui a prova parcial E05 e preserva adições. Sem segunda gravação ou fabricação. Concluída e aceita. |
| F3 após F2. Versão, roteiro, pedido, duas linhas e uma gravação sem cobrança nem envio | [Roteiro](LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado), `scripts/qa/qa-p04b.mjs`, 04b-runtime e 04b-orders | E08 independente em 295ae4b e E07 complementar. Usar execução e UUID da tabela abaixo, pois o ID do pedido é fixo. Preta M e Areia M, uma por SKU, R$ 20,00 mais R$ 1,00 de frete, R$ 21,00 em cinco dias simulados. Um aceite, um pedido e uma chave em E08. Sem efeito comercial observado. Nova reprodução bloqueada pelo teto e pela branch. Concluída e aceita. |

### Aprendizados e limites

- E01, E07 e 04b-orders. Reautenticar pelo titular sem depender de armazenamento local. Preservar os dados congelados e recusar outra conta sem revelar existência. Uma falha do servidor não comprova ausência do pedido.
- E02–E06, p04-mysql e p04-attempt. Distinguir rollback de resultado incerto, reconciliar pela chave e pelo titular antes de repetir. Separar disputa HTTP da concorrência SQL e perda simulada de uma queda real.
- E07 e 04b-cart. Uma baixa exige revisão comprovada sob trava. Preservar a intenção posterior e não baixar com base apenas na consulta pela conta.
- E08 e 04b-runtime. Contexto de navegador novo, execução e servidor identificados. Aplicar a [retenção Docker](almanaque/06-INFRAESTRUTURA.md#retenção-docker) para evitar duplicação. A [operação](LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado) mantém o bloqueio da nona execução.

Coordenação D1 e validação dos logs pelo agente principal. arquitetura151 confirmou preparação e estoque, qa152 reconciliou critérios, seg152 verificou isolamento, infra152 reconfirmou recursos, cron152 reconciliou os arquivos externos e revisor152 emitiu parecer favorável. retoma152 recuperou a base, os aceites, as decisões e os limites pelas fontes locais sem histórico da conversa. Aceite restrito ao piloto. Próxima decisão em [frente ativa](ACTIVE_FRONT.md).

## V2.15.1 · 04B em revisão · 30/12/2026

Base 591dca3, ancestral e9555d7, implementação 295ae4b e registro aaeb0cb preservados. A autorização desta etapa cobre o workflow. O mapeamento anterior só exigia a base estática. Agora `experimental_orders_04b` exige também `test:04b`. A pré-integração local executa a suíte se afetada e a PR exige o resultado efetivo do passo obrigatório após 04A. Nove contratos originais e duas regressões de impacto passaram localmente. Os 343 anteriores são referência histórica. Os ensaios E01–E08 abaixo permanecem locais. A CI testa contratos e provas MySQL próprias, sem abrir a janela F3.

Infraestrutura em leitura · 12 volumes atribuídos ao projeto somam cerca de 2.621 MB. Oito execuções paradas ocupam cerca de 1.657 MB. Manter E08 como referência independente e E07 como prova complementar. A contagem de diretórios bloqueia novo ensaio. Ver [condições de recuperação](LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado). Nenhuma baixa autorizada.

Conferir [PR da candidata](https://github.com/carlosmartins08/Loja_useruah.com.br/pulls?q=is%3Apr+head%3Afeat%2F04b-pilot-recovery) e checks no SHA vigente. Exigir parecer independente, árvore e pais conferidos, CI aprovada e autorização D1 específica antes da integração. Manter F1–F3 em revisão e 14/17 e 14/26 até validar a main integrada e registrar aceite definitivo. Só então atualizar para 17/17 e 17/26. A prioridade de backend preserva o patrimônio Lumina e a 2B suspensa.

## V2.15 · Missão III · 04B local · 30/12/2026

Base oficial 591dca3 → fechamento documental e9555d7 → implementação 295ae4b9c66b9aaf9c31f128340a4fefd1e5117a, árvore 5897cbe22e634df236b6e2576577e523dfed8ffc em feat/04b-pilot-recovery. E01–E07 acompanharam o desenvolvimento local. E08 reproduziu o código registrado. Os commits seguintes de continuidade não liberam operação comercial. Sem publicação, integração, CI da candidata ou aceite oficial. Preservar 14/17 e 14/26.

Decisão da direção posterior ao Plano Mestre § 66.2 · priorizar backend. V2.14.6.1 suspensa. A referência feat/wave2b-storefront conserva seis commits até 0807f8ffa73b4f2a71c8851497c4bb59930d0bd3, árvore 197e2977ba42e0ed69546210cbdd962f3a7dc28f. Comparativo preservado em useruah-d3/.tmp-browser-shots/wave2b/index.html. Na retomada conferir referências e preservar as alterações comuns de contratos, controles e continuidade antes de compor. Sem aceite visual ou fotográfico.

### F1–F3 · Evidência local

Ver [contrato](API_CONTRACTS.md#04b--recuperação-pelo-titular), [jornada](almanaque/08-JORNADAS-E-CONTRATOS.md#04b--condições-de-entrada) e [reprodução](LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado). Chromium em contexto descartável, 3311 exclusiva e MySQL 8.4.9 dedicado em 33318. O catálogo foi preparado por código com arte e revisão sintéticas, sem publicação administrativa via interface. Pedido fixo 8aa65fb0-101a-47e6-9fdf-9345e395b089 em instâncias diferentes. O primeiro pedido histórico e suas credenciais não foram consultados. Cada prova exige a dupla execução e UUID abaixo. Contagens finais em ordem aceite/pedido/chave, observadas fora da transação pela conta de auditoria. Os POSTs incluem negativas e repetições, sem relação direta com o total persistido.

| Cenário | Execução | UUID MySQL | POSTs de pedido | Contagens | Observado |
| --- | --- | --- | ---: | --- | --- |
| E01 | f70388e2-a613-4cc9-8c33-601c68d54340 | 31541daa-044e-11f2-935d-3efe29fa28b1 | 12 | 1/1/1 | Dois cliques, um POST de confirmação 201. Recibo preservado após expiração, reinício e novo contexto. |
| E02 | e970c81b-5a43-4528-ace5-aa17326cb6e9 | 6dd06fef-044f-11f2-a691-eab2f0035ef2 | 11 | 1/0/0 | Falha injetada após INSERTs e rollback real. Preço alterado, indisponibilidade e expiração recusados com 409, seleção preservada. |
| E03 | f473470f-1987-453b-812e-cc1d3df347e2 | 95a42169-044f-11f2-8dc6-96287d0e10fd | 13 | 1/1/1 | Mesma chave, intervalos no cliente 0–197 e 0–235 ms, 201/200 com recibos idênticos. |
| E04 | 791c00ab-36d5-4692-8fae-b4648ce43189 | b8bba475-044f-11f2-a515-52747a7ba786 | 13 | 1/1/1 | Chaves distintas, 1–188 e 1–254 ms, 201/409. Vencedor consultado pelo titular sem baixa. |
| E05 | a2d4c17a-afc8-47cd-9fa3-0ac991785e38 | e0eef85d-044f-11f2-a326-9a6ab0d7c3c2 | 9 | 1/1/1 | Prova parcial. A segunda aba fechou antes de confirmar a proposta. Recuperação independente posterior passou com zero POSTs. Correção do ensaio verificada em E07. |
| E06 | 5786ee44-ac40-4f8c-946d-11aef6b6deb8 | 42545326-0450-11f2-9e97-3e814ccb2c53 | 11 | 1/1/1 | Criação pela camada transacional. Commit real, perda de confirmação simulada no adaptador, reconciliação em nova conexão. Sem alegar queda física do servidor. |
| E07 | 9497653b-56dd-42f5-8eda-976cb92754f3 | 6682410e-0450-11f2-b1ac-b211bff3e49c | 12 | 1/1/1 | Resposta 201 descartada, reinício, reautenticação, baixa única, adição confirmada em outra aba preservada após duas consultas. |
| E08 | 17204e66-7103-4ff2-bc16-d75aa49ec32e | c6b8f813-0450-11f2-81c4-66252dd2d415 | 12 | 1/1/1 | Reprodução independente do roteiro F3. |

Condições conferidas em centavos · UR-TEST-PT-M e UR-TEST-AR-M, uma de cada a 1000, frete único 100, total 2100 em cinco dias. D4 v1.0 explícito com repetição 200 e instante original preservado. Recusas de termo ausente, identidade enviada pelo cliente, valor adulterado, terceira peça e Areia G. Repetição idêntica 200, divergente 409. Visitante 401 e consulta de A por B 404. A reautenticação recuperou o recibo sem chave ou ID local. Sessão vencida coberta em testes controlados. Os intervalos medem sobreposição dos envios pelo cliente. Travas de sessão e oferta preservadas, sem inferência de concorrência SQL a partir do HTTP.

Salvaguardas · Em E01 a preparação inicial parou antes do pedido. O BOM e a coluna já presente no SQL exigiram reutilizar o executor de migrações. A verificação do catálogo também exigiu arte e revisão. Os cenários seguintes usaram o provisionamento completo. O auditor conferiu 28 tabelas vazias além de catálogo, arte, revisão e migrações. Sem pagamentos, fabricação ou outbox financeiro. O navegador não solicitou destinos proibidos. O bloqueio de saída do processo registrou tentativas negadas na partida, sem identificação do destino ou evidência de envio comercial. Sem captura de rede do sistema.

Coordenação · contrato04b cobriu API e validação de recibos, mysql04b runtime e sessão, carrinho04b interface e baixa, sql04b falhas transacionais. A coordenação implementou ambiente, integração e automação. revisao04b identificou risco de compartilhar um navegador antigo e lacuna na perda de resposta. Uso obrigatório de contextos novos por execução e repetição de E07. prova04b reproduziu E08. O isolamento entre execuções depende desse procedimento, pois as chaves do navegador permanecem compatíveis com 04A.

Validação local · 343 testes distintos (04A 16, 04B 9, design 12, visual 18, C2 10, K1 13, K2 42, armazenamento 40, prontidão 124, acesso 16, fronteira financeira 7, roteamento 9, inventário 2, runtime MySQL e isolamento C1 25). Tipografia, lint, tipos, UTF-8 e build 94/94 aprovados. A revisão automática recusou editar o workflow. A suíte npm run test:04b está disponível localmente, sem inclusão automática na CI. Os testes MySQL exclusivos de Actions não foram invocados. Pré-integração local e seção 2.1 aprovadas. O mapa de impacto aplicou somente a base estática aos 41 arquivos contra main, sem classificar a 04B em domínio próprio. O revisor retoma04b confirmou a retomada pelas fontes locais sem histórico da conversa.

Recursos locais · limite de oito execuções esgotado, sete pedidos sintéticos em oito volumes. Contêineres useruah-04b-<run> encerrados, volumes próprios com cerca de 1,65 GiB medidos antes da parada. Diretórios privados .c1/04b (cerca de 5 kB de arquivos), cache .next-c2 (~124 MB) e entradas locais do gate em .tmp-browser-shots/pilot04b. Responsável pela guarda local: direção do projeto. Preservar volumes e evidências até decisão sobre a prova e fim da necessidade de auditoria. Reavaliar caches após encerrar o uso. Descarte só em manutenção autorizada, sem remover o material de 2B. A direção autorizou a parada e o retorno gerenciados do MySQL visual durante a janela. C1 restaurada em 591dca3, 3311, MySQL visual 33317, /design-system 200 e rota experimental de pedidos 403. Sem nova execução, publicação ou início de M1.

## V2.14.5.2 · Onda 2A encerrada em 30/12/2026

D1 · [PR 15](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/15), nove commits. Main 591dca34e1e27d17927c6705f1402c9eb1fd223f, pais 824a012 e 47c363a, árvore c439704ab33447e5814d5a5ffba8b0c663498355 idêntica à composição e1e143e. Proteções mantidas. [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52730734078/job/163199330330) e CI 52729244158 da PR com 548/548. Na main, 47 resultados Node, incluindo 18 visuais, 12 de design e 2 de 04A em MySQL descartável. Check, build 94/94 e navegação aprovados. Produção recusa a galeria por contrato testado e prova HTTP anterior da mesma árvore. A CI não navega pela galeria.

C1 em 3311 após fast-forward. Edge em 360, 390, 768, 1280 e 1440 px por 844, sem excesso horizontal no documento em /, /design-system, /shop, /product/fixture-shirt e /cart, todas com SHA 591dca34. Primeiro fieldset ou botão de main na peça perto de 568 px a 390. GET de /checkout, /category/test e /api/orders recusados com 403. Prévia 3312 encerrada pelo launcher. Sem renovação de oferta ou novo pedido local.

Plano Mestre § 66.2 e roteiros reconciliados. Cronograma inalterado. Fundamentos aceitos, comparação renderizada com Lumina e aceite das páginas e fotos pendentes. Aguardar autorização para [2B](almanaque/07-RECURSOS-VISUAIS.md). Preservar este fechamento no histórico da próxima branch. Não iniciar F1–F3.

Armazenamento · manter registro e matriz como continuidade. Acréscimo aproximado de 6,4 kB de texto no Git e 280 bytes nos roteiros. O adendo § 66.2 acompanha a retenção do Plano Mestre. Conservar até substituição validada. Preservar manifestos e 13 imagens verificadas até aceite e substituição conferida. Builds e caches .next são regeneráveis apenas em manutenção autorizada com serviços parados. Manter backups, ZIP e dados históricos protegidos. Sem limpeza local.

## V2.14.5 · Complemento de qualidade visual · 30/12/2026

Diretriz da direção registrada em [DESIGN §14](DESIGN.md), com [inventário](almanaque/07-RECURSOS-VISUAIS.md) e [critério comparativo](FRONTEND_SCREEN_REVIEW_CHECKLIST.md). As cinco capturas de `c7fdd7018cf7a5edac16010f5c7855362953d108` conferem com o manifesto. São da prova integrada, com a seção 15 ativa. A comparação renderizada com o original e a recuperação das páginas continuam pendentes.

Ensaio isolado no Edge com CSS compilado, Inter local e os rótulos do índice. Alternar a seção ativa e medir os fragmentos de texto dos números mostrou quebra em 05 e 12 a 1280 e 1440 px. A simulação em memória com largura mínima de dois caracteres, sem compressão ou quebra do número, passou nas cinco larguras. A regressão na aplicação passou a conferir cada número com cada seção ativa, inclusive com o índice móvel aberto.

Refinamentos autorizados e implementados sobre `a6b3c06`. A1 impede a compressão dos dígitos no índice flexível. A2–A4 substituem o aviso agregado e o preço geral concorrente na prova pelo estado da seleção e por motivos junto aos demais tamanhos. O SKU mantém o vínculo técnico com destaque secundário. A5–A6 reutilizam os detalhes da peça no diálogo antes apenas textual e reforçam a hierarquia do resumo sem recalcular os valores recebidos. Ver [contrato](DESIGN_SYSTEM_ECOMMERCE_FLOWS.md) e [roteiro](almanaque/08-JORNADAS-E-CONTRATOS.md).

Validação local da revisão · 12 testes de design, 18 visuais operacionais, 10 C2, 13 K1 e 42 K2. Tipografia, ESLint e TypeScript passaram. O [QA de navegador](../scripts/qa/qa-design-system.mjs) verificou as cinco larguras, fontes reais, teclado, estados, troca de miniatura, preços, fechamento e foco, sem acessar serviços comerciais. A revisão independente identificou uma divergência entre o SKU no carrinho e na galeria. O ajuste na origem foi revisto sem ressalvas. Verificar sempre o estilo do consumidor fora do escopo CSS da biblioteca.

Para comparar, usar os manifestos locais da prova de `c7fdd70` e do HEAD refinado em `.tmp-browser-shots/v2145-<SHA>/`. O conjunto refinado inclui as cinco larguras e três recortes de estado (índice, esgotamento, carrinho). Preservar as imagens durante a avaliação. As ilustrações permanecem provisórias. Aceites estético e fotográfico pendentes, publicação condicionada à autorização específica. Progresso mantido em 14/17 e 14/26.

A [operação local](LOCAL_DOCKER_DATABASE_RUNBOOK.md) mantém 3312 temporária e 3311 oficial após integração. Nenhuma autorização de 2B ou 04B decorre deste registro.

## V2.14.5 · Onda 2A local · 29/12/2026

- Base oficial 824a012, fechamento documental 878039b preservado. `feat/living-design-system` na D3, sem banco. [Operação da prévia](LOCAL_DOCKER_DATABASE_RUNBOOK.md) e [referência preservada](almanaque/07-RECURSOS-VISUAIS.md). Compra suspensa. Sem execução de 04B.
- [Galeria](../app/design-system/Gallery.tsx) · 15 seções, dados de demonstração e relógio fixo. A prova de composição usa ilustração. Aceites estético e fotográfico pendentes. A direção precisa avaliar a primeira composição antes da publicação. Só aplicar a linguagem às demais telas em 2B autorizada. Navegação da loja, galeria de mídia completa, sessão e reconfirmação continuam sob os fluxos de origem.
- Validação local · `npm run check`, `qa:typography`, `test:visual` (18), `test:design`, C2, K1, K2, 04A simulada, prontidão de compra e fronteira financeira. O teste de Home mantém a ligação com ProductCard e os estados vazio e erro. O renderer C2 passou a executar também os filhos extraídos e verifica o SKU enviado. Build de 94 páginas e HTTP 404 em produção local. O verificador UTF-8 encontrou um status operacional ignorado em D3. Agora preserva as pastas locais de D3 e do cache da prévia quando não há conteúdo rastreado nelas.
- [QA no navegador](../scripts/qa/qa-design-system.mjs) · 360, 390, 768, 1280 e 1440 px. Inspeção das fontes por glifos, seleção, expiração, indisponibilidade, quantidade, resumo, diálogos, foco e isolamento. A redução de duas peças para uma desabilitava o botão com foco. O foco passa à quantidade. Revisão independente corrigiu links por fragmento, acesso direto à peça e identificação do perfil visual.
- Em prévia limpa, `npm run qa:design-system -- --capture` identifica cinco imagens e manifesto em `.tmp-browser-shots/v2145-<SHA>/`. Comparar somente com referência aceita no mesmo navegador, dimensões e escala. Preservar as 25 capturas anteriores. Estimativa adicional local de 1,22 MB para fontes e licenças, 0,99 MB para o ZIP privado e cerca de 140 MB de cache regenerável, variável. Após a parada e o aceite, somente cache e diagnósticos transitórios podem ser dispensados conforme a política de armazenamento.

## V2.14.4 · Encerramento da Onda 1 · 29/12/2026

- Direção · informou conferência independente dos identificadores, proteções, atalhos, aplicação ativa, 25 capturas e 18 testes automatizados. É confirmação adicional do mesmo conjunto de evidências, sem somar novamente os casos.
- Agentes · [PR 14](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/14), [CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52647783165), merge de teste b1644642d27f1a8d0d262c59014fb4268611ee78. D1 autorizado com regras 30169264 e 30286240 ativas. Merge definitivo `824a012637dd510b341c3ab108dcd3295d09b6ca` com pais `f5e67ecd81347127ab399727b1cc08cc1bea5e94` e `ca5156db0aaf2fd2ecb9dc9c7140af45878896cb`. Árvore `ae17c138af558fcf802a97b8bf28f3fb293d7717`. Cinco commits preservados.
- [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52650394483) · 535 testes aprovados incluindo 18 visuais e 7 de fronteira financeira. MySQL descartável, isolamento, rollback, build (93 páginas), inicialização, rotas e vitrine aprovados. Nenhuma autorização comercial derivada dessa prova.
- Revisão local · 25 PNG conferidos contra o manifesto, hash do ZIP conferido sem extração. Ver [decisão visual](almanaque/07-RECURSOS-VISUAIS.md). Manter os originais, o primeiro pedido experimental e as exceções encerradas. Sem avanço no cronograma ou nova publicação documental.

## V2.14.4 · Onda operacional · 29/12/2026

Em 3e12314, 25 PNG locais (3.007.506 bytes) com SHA-256 verificado em `.c2-evidence/v2144-reference/manifest.json`. Chromium pt-BR, escala 1, movimento reduzido. Início, vitrine, produto, lateral e carrinho de visitante em 360×800, 390×844, 768×1024, 1280×800 e 1440×960. Peça preta M na lateral e no carrinho, oferta sintética ativa. Manter até aceite e substituição comprovada. Capturas anteriores de C2 têm outro cabeçalho. A Home histórica requer reprodução identificada. Aceite estético pendente.

Recusa real de checkout modificado com VERSION e comparação remota opcional alinhada em f5e67ec. Regressões locais de versão, leitura remota e partida incerta incluídas em test:visual. Conferir CI e D1 pelo HEAD da PR. Ver [runbook](LOCAL_DOCKER_DATABASE_RUNBOOK.md) para a transição.

## V2.14.3 · Operação local · 29/12/2026

Base documental 7a44028 após main f5e67ec. A aplicação em 3000 executava 113dfcc, 40 commits atrás, com destino 3306 sem servidor. A correção do runtime já estava na base atual. Em D3, home e loja responderam 200, 500 durante a interrupção controlada e 200 após restauração sem reiniciar o Next. O perfil visual em useruah-c1 usa [operação própria](LOCAL_DOCKER_DATABASE_RUNBOOK.md) com leitor restrito. A parada recusada na preparação motivou rechecagem dos clientes antes de encerrar e manutenção do canal para nova tentativa.

Validação local em desenvolvimento · 293 verificações incluindo 15 visuais, ESLint, TypeScript e build de 93 páginas. Chromium em 390 px percorreu início, vitrine, camiseta preta M, carrinho, Consumidor A e saída. Total preservado em 1100 centavos. Sem pedido ou aceite. Reutilização e parada verificadas. Revisão independente apontou retomada da preparação e parada, tratadas no supervisor e no leitor. A retomada documental independente distinguiu os ambientes. Sem CI remota desta alteração, avanço do cronograma ou reabertura das exceções.

Para retomar uma missão, consultar a [frente ativa](ACTIVE_FRONT.md) e o [gatilho de retomada](NEXT_SESSION_TRIGGER.md). Este índice não define a próxima tarefa nem autoriza liberação.

## Evidências posteriores exigidas por controles

Quando um controle exigir este caminho, incluir aqui somente data, PR ou versão, ambiente, resultado, limite e referência à prova. A seção serve à rastreabilidade. Para escopo e autorização, consultar a [classificação](DOCS_CLASSIFICATION.md).

Em PR crítica, seguir a seção 9 do [modelo de governança](PR_TEMPLATE_EXECUTION_GOVERNANCE.md). Uma exigência de prova P0, KPI ou homologação continua válida. Um registro de outra versão não atende ao controle atual.

### 23/12/2026 · Missão I · B2 e continuidade

- GitHub · [PR nº 2](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/2) com a nº 3 incorporada. B2 aceita em `ee7f1fd` (pais `88804f9` e `ed97c13`). [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/51297271653) aprovada em ambiente descartável. Plano Mestre v0.40 § 57. Sem homologação comercial.
- [PR nº 4](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/4) · A [falha de catálogo](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/50927768246) de `2ca96ef` não se reproduziu após incorporar a main em `2ae126b`. Passaram 17 testes locais de roteamento, inventário e fronteira financeira. Consultar a PR para a CI e a revisão do HEAD final.
- DB4 · Matriz local `db4.tsv` atualizada sem acessar bancos. Persistem as diferenças históricas em `order_creation_idempotency`, `payment_approved_outbox` e `payments.provider`. Investigar `mysql_runtime_initialization_failed` e `mysql_runtime_unavailable` apenas na fase descartável sob D3. MySQL, JSON e SQLite representam fontes distintas.

### Preparação de H1 · somente leitura, base `ee7f1fd`

- De `306247f`, adaptar os testes de opções e acessibilidade a `lib/product-page-data.ts`. Verificar opções ausentes ou vazias, ausência de seletores inventados e tamanho cadastrado Único. A primeira variante disponível serve à exibição e não comprova SKU.
- Na árvore de `7aba6d7`, aproveitar os cenários de compra suspensa, oferta estruturada, ausência de navegação e preservação do carrinho legado. Usar a prontidão atual. Não incorporar as alterações de termos nem recriar o módulo antigo de disponibilidade.
- Preservar os testes atuais de snapshots e adaptar os cenários de isolamento e mesclagem no login. Os testes antigos usam funções ausentes na base. Manter a recusa 409 por `sku_mapping_unavailable` antes da leitura do pedido e as recusas de variante inexistente ou sem estoque. Nenhum teste histórico incorporado nesta etapa.

### 23/12/2026 · H1 · validação local sobre ed282f5

- PR nº 4 integrada em ed282f5 (pais ee7f1fd e 7cab811). H1 ainda sem aceite. Provas abaixo com dados sintéticos, sem banco, pedido ou pagamento.
- 306247f · Adaptados os cenários de opções e acessibilidade. O mapeador e o componente preenchiam lacunas com tamanhos, estampa e embalagem sem cadastro. Seis dos sete novos cenários falharam antes da correção. Listas vazias e mensagens sob consulta preservam opções reais, inclusive Único. `npm run test:catalog-presentation` passou 10/10. Chromium offline com ProductInteractive isolado confirmou Tab, Enter e Espaço nos quatro grupos. O Guia de Medidas preexistente segue sem conteúdo.
- Árvore de 7aba6d7 · Reutilizados os cenários de suspensão e ausência de oferta, descartados módulo obsoleto e mudanças de termos. `npm run test:product-purchase-readiness` passou 12/12. Renderização isolada com filhos e efeitos simulados, sem prova de navegação ponta a ponta. [POST e resolvedor](../tests/order-purchase-guard.test.mjs) exercitados separadamente. Combinações vendáveis dependem de S1/S2.
- Carrinho · Substituídas as chamadas históricas incompatíveis por provas com snapshots atuais, releitura e [provider com armazenamento simulado](../tests/cart-provider-recovery.test.mjs). `npm run test:cart-storage` passou 10/12. Falha de leitura interpretada como ausência permite sobrescrever a conta com lista vazia. Falha de remoção deixa a revisão visitante acessível a outra conta porque o recibo só existe no destino.

#### Complemento V2.6.1 · 23/12/2026

- A direção incluiu ambos os P1 e determinou isolamento do visitante sem procedência. O [contrato da jornada](almanaque/08-JORNADAS-E-CONTRATOS.md) delimita a recuperação. A prova antiga de ordem exata das chamadas passou a exigir a reserva antes da conta e o recibo antes da limpeza. O visitante v1 antigo continua coberto separadamente.
- Validação local de test:cart-storage passou de 10/12 para 29/29. Inclui leitura inconclusiva, registro parcialmente inválido, falhas de gravação e limpeza, retomada com nova revisão, concorrência e soma fora do intervalo seguro. O [ensaio de Chromium](../tests/cart-provider-browser.mjs) passou 6/6 via node tests/cart-provider-browser.mjs com React StrictMode, sessões sintéticas e duas abas offline. Reproduziu e corrigiu a reexibição de A em A → B → A sob trava ocupada. Revisão independente do recorte sem P0–P2 aberto.
- Para 03B, repetir os cenários de troca e reenvio com identidade real de teste quando autorizada. Esta prova local não comprova autenticação integrada, persistência entre dispositivos ou homologação. A CI e a integração devem ser conferidas pelo SHA da PR.

#### Complemento V2.6.2 · 23/12/2026 · PR nº 5

- A revisão externa acrescentou dois casos ao [ensaio Chromium](../tests/cart-provider-browser.mjs). Sobre 0d52720, reproduzimos 7/8. A gravação de X funcionava, mas a falha na releitura mantinha a referência anterior de carrinho vazio. Após A consumir X, a aba ignorava a notificação de vazio e recriava X junto com Y para B.
- O [contrato de recuperação](almanaque/08-JORNADAS-E-CONTRATOS.md#recuperação-local) distingue falha de escrita e confirmação inconclusiva. A reserva continua exigindo confirmação para avançar. Os [testes do provider](../tests/cart-provider-recovery.test.mjs) verificam também a edição antes do evento, a revisão ainda válida e a falha real de escrita. Para 03B, repetir a combinação de falhas com identidade de teste e tratar a [limitação sem Web Locks](almanaque/10-DIVERGENCIAS-E-PENDENCIAS.md).
- Resultado local de test:cart-storage com 30/33 antes da correção inicial e 34/34 ao final. A revisão independente reproduziu ainda a perda de Y quando a notificação chegava com a adição já na fila da trava. A nova regressão exige preservar essa adição e descartar edições da revisão anterior. Chromium offline 8/8 com A mantendo X, visitante sem X e B recebendo apenas Y dos novos itens. Evidência limitada ao provider com sessão sintética. Conferir a CI do novo HEAD antes de qualquer decisão D1.

#### Complemento V2.6.3 · 23/12/2026 · PR nº 5

- Incorporados os dez casos da revisão externa (fila-Y) sem substituir os anteriores. Em d027901, armazenamento e recuperação passaram 37/40 e Chromium 9/12. Com a notificação atrasada, remover X, alterar sua quantidade ou limpar antes de adicionar Y invalidava a fila inteira. A ordem inversa já preservava Y.
- A [regra de recuperação para 03B](almanaque/08-JORNADAS-E-CONTRATOS.md#recuperação-local) agora vale também quando a trava revela o consumo antes do evento. A mantém X e B recebe apenas uma unidade de Y do visitante. Revisão independente sem P0–P2 no recorte.
- Após a correção, 40/40 no carrinho e 12/12 em três rodadas de Chromium offline. Em memória, sem ampliar a suíte permanente, passaram também 12 variações de navegador (ordem inversa com atraso e ambas as ordens com entrega dos eventos retidos antes de liberar a fila) e sete provas do provider (seis com notificação imediata e uma com troca de conta antes da trava). Sessões sintéticas.

#### Aceite de H1 e encerramento de 01B · 23/12/2026

- [PR nº 5](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/5) integrada sob D1 após revisão independente e [CI obrigatória](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/51322327517). A [main 29d03d8](https://github.com/carlosmartins08/Loja_useruah.com.br/commit/29d03d8c948f8af50a4dad032155c88bafbc8dcd) preservou ed282f5 e 889c985 como pais, nessa ordem. A árvore e9d9f127bb74d4924d6de4e9d7c6f5f261ac8bc7 coincide com a autorizada. QA independente confirmou a ancestralidade e as proteções.
- [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/51327375716) aprovada, incluindo carrinho, produto, compilação, rotas e vitrine. A prova local de Chromium está registrada acima. O aceite não libera compras. Para 03B, retomar a [recuperação local](almanaque/08-JORNADAS-E-CONTRATOS.md#recuperação-local) e as [limitações](almanaque/10-DIVERGENCIAS-E-PENDENCIAS.md).
- [Plano Mestre v0.42 § 59](https://docs.google.com/document/d/1k37cB12LRz_FMrZv2GDHK-IjpzOIX_SN9HHY1Z6XWbs/edit#heading=h.gt8qqll5x5vw) e cronograma, Entregas K11, registram H1 aceita. A linha conjunta 01B e 02 permanece em andamento até S1 e S2. Próximas condições na [frente ativa](ACTIVE_FRONT.md).

### 28/12/2026 · V2.7 · Decisão de Produto

A direção adotou as dez recomendações do Plano Mestre v0.43 § 60. D2 aceita na aba Decisões. Cronograma local conferido com 167 fórmulas preservadas e S1 bloqueada por autorização própria. Os 18 blocos do roteiro Markdown coincidem com a versão HTML. A validação foi conceitual e documental. S1 e S2 não executadas.

### 28/12/2026 · V2.7.1 · Encerramento documental da V2.7

Após revisão independente e [CI da PR nº 6](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52385644075), a administração integrou a [PR nº 6](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/6) sob D1. A main `541a43d0d3766c3a441fd902fba3509adb483c7d` preservou os pais `29d03d8` e `f579824`, nessa ordem, e a árvore autorizada `d57287d9c82bb454902bea7241ad24b37b1dbb5f`. A [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52387142880) passou. As regras 30169264 e 30286240 permaneceram ativas e inalteradas. A revisão independente pós-integração confirmou a integridade e a retomada documental. S1 e S2 seguem sem autorização de execução.

### 28/12/2026 · V2.8 · S1 em revisão local

- Base `541a43d`. A direção autorizou o ensaio em memória do Plano Mestre v0.43 §§ 60.1–60.2. O registro da V2.7.1 foi preservado em `98b950a`. Em `7d79132`, inverter a ordem de duas variantes disponíveis mudou o ID exibido mantendo as opções. A projeção não determina o SKU da escolha.
- Em `338b91f`, a [resolução isolada](almanaque/08-JORNADAS-E-CONTRATOS.md) identificou os quatro SKUs de D2 nas 24 ordens. Areia G manteve o SKU esgotado. Dados incompletos, conflitos e pares inexistentes geraram recusas explícitas. A revisão independente confirmou isolamento e determinismo. Nenhuma integração com consumidores públicos.
- Testes locais de apresentação 11/11, proteção e resolução 26/26, carrinho 40/40. A rota simulada preservou 401/403/409 antes da leitura do corpo. ESLint e TypeScript passaram na extração isolada do commit técnico. Cronograma em revisão. Sem publicação, CI remota ou aceite integrado. S2 depende de aceite e autorização específica.

### 28/12/2026 · V2.8.2 · Aceite de S1 na etapa 02

- A direção autorizou a [PR nº 7](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/7) sob D1 após a [CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52398555805) e a revisão independente. Merge `52512b550bd4775f793b9cd205bcbf4751ab4376`, pais `541a43d0d3766c3a441fd902fba3509adb483c7d` e `ebb083255e349b4293af7e7955511d9930cd73af`, nessa ordem. A árvore `4420ada3f4e800f977c0b297af6d361c3ade5e4b` corresponde à autorizada. Integridade e isolamento confirmados por revisão independente.
- A [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52399616124) passou em catálogo, proteção de compra, carrinho, qualidade, MySQL efêmero, build, rotas e vitrine publicada. O [contrato de S1](almanaque/08-JORNADAS-E-CONTRATOS.md) separa identidade de disponibilidade. A resolução não autoriza compra. Apenas os testes usam o módulo. Permanecem `canPurchase: false` e a recusa 409.
- Evidência complementar externa informada pela direção, sem atribuição à execução local do Codex: revisão independente de 14 testes do módulo e 4.336 verificações adicionais em memória. Não somar esses números aos resultados locais ou da CI.
- P3 aceitos para cobertura futura. Na próxima alteração pertinente das suítes, automatizar a inversão com tamanhos cadastrados e os conflitos no próprio par ou em conjunto com uma escolha ausente. A V2.8.1 verificou esses casos pontualmente em memória, sem alterar a suíte publicada.
- A main integrada contém o código e os registros até a validação local da V2.8. O encerramento posterior fica em `docs/s1-closure-52512b5` sem publicação. S2 exige nova missão e autorização específica. Preservar os limites de D2, sem persistência ou compra.

### 28/12/2026 · V2.9 · S2 em memória, validação local

- Base `52512b5` e encerramento de S1 `b4be5c8` preservados por ancestralidade. A direção autorizou a implementação local sob o Plano Mestre §§ 60.1–60.3. Em `4b67545`, grade D2 compartilhada e P3 de duplicidade no par solicitado ou ausente. Permanece P3 de tamanhos cadastrados na inversão de apresentação.
- Em `4a0a245`, [contrato e rastreabilidade](almanaque/08-JORNADAS-E-CONTRATOS.md) com S1 real e controles positivos independentes da guarda HTTP. A revisão identificou que uma medida alterada poderia passar com a mesma versão. Três casos falharam antes da correção e passaram após comparar a medida com a apresentada. Em `a95314e`, duas unidades e frete único passaram de 2.100 para 2.500 centavos sintéticos com reconfirmação.
- Apresentação 11/11, proteção e resolução 116/116 (89 de S2), carrinho 40/40. ESLint e TypeScript passaram na árvore técnica isolada. A rota simulada preservou 401/403/409 sem ler o corpo nem chamar os armazenamentos. O ensaio não criou pedidos nem usou serviços. A revisão independente não identificou bloqueantes.
- Este marco comprova a implementação local. Para determinar publicação e aceite, conferir PR, CI, ancestralidade da main e cronograma conforme o [gatilho de retomada](NEXT_SESSION_TRIGGER.md). GATE-11 permanece aberto. Não avançar automaticamente para a Missão II.

### 28/12/2026 · V2.9.2 · Coerência de S2 na PR nº 8

- A [CI anterior](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52404877620) de `3f5e415` passou, mas a composição só exigia vendedor único. Identificadores de linha diferentes permitiam repetir um SKU. A direção delimitou a [regra experimental](almanaque/08-JORNADAS-E-CONTRATOS.md) no Plano Mestre § 60.4.
- Antes da correção, 91/97 casos da oferta passaram. Falharam cinco recusas e o caso de conflitos simultâneos. Em `84b133d`, 97/97 passaram. As linhas são válidas isoladamente e a recusa conjunta é estável nas duas ordens. Incluídas as provas P3 de preços compensatórios e de medida adulterada igual à atual. Permanece P3 sobre tamanhos cadastrados na apresentação.
- Validação local de catálogo 11/11, proteção e resolução 124/124, carrinho 40/40. A [PR nº 8](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/8) concentra a prova remota por HEAD. Este registro não concede aceite integrado, autorização de compra nem fechamento de GATE-11.

### 28/12/2026 · V2.9.3 · Encerramento técnico da Missão I

- D1 · Revisão independente de agentes sem bloqueio. [CI da PR nº 8](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52409615109) aprovada. Integração administrativa autorizada em [ed46f5c](https://github.com/carlosmartins08/Loja_useruah.com.br/commit/ed46f5cabcad2d288e27b833fec66d70a14f3a49), pais `52512b5` e `7f03e76`, árvore `78bf7c1955aa848c0c115f70efa474dbd9a140d8` idêntica à da PR. Regras 30169264 e 30286240 ativas.
- [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52411928532/job/162125836866) aprovada. Prontidão 124/124, incluindo 97 casos de oferta, as seis regressões do P2 corrigido em `84b133d` e recusas 401/403/409 antes de acesso aos dados. P3 residual de apresentação conforme V2.9.2.
- Cronograma, Entregas K6:K13 · A1–A3, B1–B2, H1, S1 e S2 aceitas. Preservação e ensaio conforme `integrity.json`, `restoration.json` e `worktrees-after.json`. No acervo privado UseRuah-DB1-20261222, DB1 documentada em `manifest.json`, DB2 em `restore-check.json` (520 entradas), DB3 em `db4.tsv` (173 relações sem órfãos detectados). DB4 estática conforme B2 acima. Nenhuma dessas provas habilita D3.
- Plano Mestre § 60.5 · Fim da exceção do § 60.2. Regras dos §§ 60.1, 60.3 e 60.4 preservadas. Sem aprovação conceitual ou comercial. Aguardar a direção conforme [frente ativa](ACTIVE_FRONT.md). O registro de encerramento fica na branch documental local.

### 29/12/2026 · V2.10.2 · D3 aceita tecnicamente em ambiente local

- Plano Mestre § 62. Base ed46f5c e continuidade 113dfcc preservadas. Infraestrutura 3dd8268 e recuperação 2d8cc2b na worktree useruah-d3. Sem publicação. A exceção termina com este aceite. D1 exige revisão do HEAD e autorização própria. G1, GATE-10 e GATE-11 abertos. D4, C1 e Missão II não autorizadas. Compra pública suspensa.
- A falta de serviço no destino anterior explicava a indisponibilidade observada. A exceção original histórica não foi recuperada. Em D3 reproduzimos ECONNREFUSED. O antigo bloqueio permanente e a publicação prematura do pool foram substituídos por inicialização compartilhada, falhas sanitizadas, espera limitada e descarte do pool. Fora de D3 uma falha ambígua durante DDL exige revisão antes de reiniciar.
- [Operação](LOCAL_DOCKER_DATABASE_RUNBOOK.md) em MySQL 8.4.9. Quatro SQLs da cópia conferidos byte a byte com a main. 001–004 aplicadas e segunda passagem sem nova versão. Prontidão, dez índices, coluna provider, idempotência e outbox verificadas. Seis tabelas monitoradas vazias. Usuário da aplicação com SELECT e sem DDL.
- Edge em 127.0.0.1:3310, PID 7516 constante nas quatro fases. GET / e /shop mostraram indisponibilidade nas quedas e catálogo vazio nas voltas. Prova inicial inconclusiva na loja repetida em ciclo completo sem edição simultânea. A proteção de 30 s pode manter a falha visível após o banco retornar. Checkout bloqueado com carrinho efêmero de visitante, sem tentativa de operação comercial. Provas locais JSON e PNG em %LOCALAPPDATA%\UseRuah-D3\evidence. Testes de runtime e regressões 31/31, ESLint e TypeScript aprovados. Revisão independente favorável após mover a trava, limitar a verificação de porta e provar a suspensão no checkout.

### 29/12/2026 · V2.10.3 · Cobertura de D3 e continuidade

A direção aceitou a prova local da V2.10.2 e autorizou uma única PR. O job obrigatório quality-and-smoke inclui `npm run test:mysql-runtime` antes da pré-integração. Os 16 testes usam driver simulado. Em f135fcc, os quatro casos novos reproduziram o fechamento do pool durante outra transação. A correção distingue espera local de falha da conexão. Uma aquisição tardia só é liberada. Em falha transitória durante a operação, o runtime descarta a conexão afetada e só fecha o pool retirado após a última liberação, sem repetir a escrita. A regressão local passou com commit e rollback. Para o resultado remoto, consultar a execução do HEAD da PR. A prova local de recuperação permanece distinta do MySQL descartável da CI.

C1 aguarda autorização específica conforme o [limite de persistência](LOCAL_DOCKER_DATABASE_RUNBOOK.md#limite-para-c1). Preservar P3 da V2.9.2 sobre a apresentação dos tamanhos cadastrados. Integração sujeita a D1.

### 29/12/2026 · V2.10.4 · Infraestrutura D3 encerrada

- [PR nº 9](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/9) integrada sob D1. Main `0e34327fc083bb1654e824c407492d07096876e4`, pais ed46f5c e 56dca59, árvore `085230f167720d90300e41df1a0f3aaa8fc22b83`. Sete commits preservados, incluindo o encerramento da Missão I. Revisão técnica independente favorável.
- [CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52511895144) e [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52513085969) aprovadas. Nos dois jobs, 16/16 testes de runtime simulados. O MySQL do runner é independente da prova local de recuperação da V2.10.2. A direção informou reprodução própria dos 16 casos nas duas versões, 12 aprovados e 4 falhas antes da correção, 16 aprovados sem falhas depois.
- Mantido o aceite local do § 62, catálogo vazio na prova e aplicação D3 somente leitura. C1 requer autorização específica. Sem liberação comercial. Registro posterior ao merge mantido localmente.
- Manutenção futura poderá avaliar caches, exportações e worktrees encerradas após verificar exclusividade e recuperação. Preservar provas locais, backups, volumes históricos e D3 operacional. Nenhuma exclusão nesta missão.

### 29/12/2026 · V2.11.1 · C1 em revisão local

Plano Mestre § 63. Partida em afed99f sobre 0e34327. Contrato 5a7d1d2, store f9d78f4, isolamento 5a674f5 e CI proposta 23a09fd. A API administrativa rejeita identificadores de grade e inicia revisão. O caminho de criação existente pode atualizar política de preço. A operação interna compartilha INSERT e leitura MySQL do catálogo, sem acionar autorização editorial, publicação ou atualização. Modelo D conforme Comercial 01 § 32.

- Prova MySQL C1 no [runbook](LOCAL_DOCKER_DATABASE_RUNBOOK.md). Quatro migrações oficiais, rollback verificado em vazio e duas cargas concorrentes com um INSERT confirmado e uma equivalência. Repetição sem alteração. Um fixture-shirt em draft, v1–v4 recuperadas, UR-TEST-AR-G esgotada, leitura pública vazia pelo handler e cinco contagens comerciais zeradas. Assinatura antes e depois do reinício `74d91230be3fdc6b2cd657f009017895e9312e3bbeb959c36e834905622d5b88`. D3 manteve as seis contagens zeradas.
- Revisão independente reproduziu a dupla decodificação de JSON e a ambiguidade de null. Driver com jsonStrings e regressões corrigiram ambas. Parecer favorável. Perda de confirmação simulada, sem repetição. Os testes locais cobrem contrato, isolamento, runtime, prontidão de compra, carrinho, catálogo, fronteira financeira e roteamento. Prova transacional do runner preparada com rollback, ainda sem CI remota.
- Trabalho temporário sob responsabilidade da coordenação. A worktree evita interferência no Next da porta 3000 e no D3 da 3310. Sem clone ou backup paralelo. Cerca de 15 MB de arquivos, 690 MB de dependências, 170 MB de cache npm, 0,2 MB de cache TypeScript e 213 MiB no volume C1. Imagem compartilhada. Sem exportações. Registros de controle transitórios do launcher liberados ao sair. O Docker esgotou as redes automáticas, por isso foi reservada uma faixa livre exclusiva. Nenhuma rede preexistente removida.
- Preservar evidências em Git e estado privado .c1 junto ao volume. Após integração e aceite, avaliar reaproveitamento em C2 mediante autorização e nova verificação de escopo, branch e permissões. Se dispensáveis, propor descarte específico após preservar dados exclusivos, comprovar recuperação e encerrar uso. Não remover automaticamente recursos. Próxima decisão limitada à publicação e CI.

## Histórico

- [Ciclo de agosto de 2026](archive/EXECUTION_TRACKING_HISTORY_2026-08-03.md). O retrato anterior foi preservado integralmente.
- Historico narrativo completo foi arquivado em `docs/archive/EXECUTION_TRACKING_HISTORY_2026-06-17.md`.
- Mencoes historicas a `/admin/support`, `/admin/production`, `/admin/finance/payouts` e `/finance/dashboard` sao apenas contexto e nao autorizam patch nem definem superficie viva.

### 29/12/2026 · V2.11.3 · Aceite de C1

[PR 10](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/10) integrada sob D1 em 87cd4b1, pais 0e34327 e 45706c5. Seis commits preservados e árvore 04eae41 idêntica. CI da PR 52519483679 e [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52523476077) aprovadas, inclusive contrato sintético e gravação, releitura e rollback MySQL. Revisão independente pós-integração sem bloqueantes. Assinatura local inalterada, cinco contagens comerciais zeradas e D3 vazio. Encerra-se a exceção do § 63. O § 64 mantém a compra suspensa e delimita a próxima exceção a C2 local.

### 29/12/2026 · V2.12 · 03A C2 em revisão local

Base 87cd4b1, fechamento d23571b. Ambiente 4b3f738, curadoria 960f47a, vitrine 4cd605f e prova e87b6b0. [Operação local](LOCAL_DOCKER_DATABASE_RUNBOOK.md#c2--vitrine-experimental) conforme Plano Mestre § 64, sem push, PR, CI de C2 ou aceite. Modelo D e piloto D2 preservados.

- A criação geral não admite a grade. A CLI prepara em transação a arte própria, a peça e a revisão sem criar endpoint privilegiado. O rascunho permaneceu invisível no GET e no navegador. Publicação prematura 409. Aprovação administrativa sintética e preparação 200. Consumidor 403 forbidden, anônimo 401, origem divergente 403, curador 200. Uma revisão, uma peça, um registro interno de notificação e cinco contagens comerciais zeradas.
- Next normaliza o IP para localhost. Host e Origin literais são validados antes da normalização. O cabeçalho comum ocultava o título e oferecia rotas bloqueadas. O recorte experimental preserva marca e retorno à vitrine. A prova aguarda a decodificação real da imagem após a troca de cor. A revisão independente levou à restrição adicional da revisão vinculada e à filtragem do ambiente do Chromium. Reavaliação sem bloqueantes.
- 285 testes passaram, zero ignorados. ESLint, TypeScript, build padrão com UTF-8 e guardrails, diff verificado. Chromium 1440×960 e 390×844 com Tab, Enter, espaço e toque, quatro SKUs, três ofertas disponíveis de R$ 10,00, Areia G esgotada, expiração simulada, sem erros de console, hidratação ou requisição externa observada. Reinício do Next sem republicação. SHA-256 da projeção JSON antes e depois 36792a876c074578a61028cb757bd79f0bef0acc00da693a3fe868cb13dc040d. Primeiro vencimento em 30/12/2026 às 09h55 de Brasília.
- Armazenamento incremental observado em C2, cerca de 106 MB de cache Next em uso, 0,94 MB de evidências e logs, 4,61 MiB no diretório do schema e menos de 2 KB de auditoria e estado privado. Build temporário de 483 MB removido. Sem worktree, volume ou rede adicional. Conservar capturas até revisão, cache até parada, dados e controle até decisão autorizada de descarte conjunto. Exclui sobrecarga compartilhada do Docker e Git. Próxima decisão de publicação por SHA sob D1. K1, K2 e D4 operacional fora da autorização.

### 29/12/2026 · V2.12.1 · Cobertura institucional de C2

A autorização complementar permite publicar a branch e abrir uma PR sobre 87cd4b1. Mantém o escopo comercial do § 64 e exige decisão D1 separada para integrar. A base de evidências locais é 8acb8a5, com 285 testes e seis capturas preservadas em .c2-evidence. O [workflow](../.github/workflows/quality-and-smoke.yml) não chamava test:c2. O commit b7070f4 inclui a suíte após C1 e antes da pré-integração. Revalidação local de nove contratos e 13 controles de isolamento e fronteira financeira. O ensaio c2:qa continua local. Conferir o resultado remoto pelo SHA e pelos logs da PR antes de D1. [Oportunidades visuais e validade para K1 e K2](almanaque/10-DIVERGENCIAS-E-PENDENCIAS.md).

[PR 11](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/11) aberta sobre 87cd4b1. A [primeira CI](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52527916329) passou nos nove testes C2 e parou em `missing_section_2_1`. O diff inclui API e sessão. A descrição inicial omitiu a reconciliação dos papéis. Seção 2.1 preenchida conforme o modelo e a matriz. Validar sempre o corpo real com a lista completa de arquivos antes da publicação. O workflow usa o corpo capturado no evento da PR. Para D1 vale o resultado do HEAD atualizado, sem dispensar nenhum controle.

### 29/12/2026 · V2.13 · 03A encerrada

PR 11 integrada sob D1 em c34fa757e15a6c96c0b105037f757aa3893d9629. Pais 87cd4b1 e 68484d6, nove commits preservados. Árvore 681c58d31dd63ae7525b8268400e6aa70ac7e8dd idêntica à do candidato 915ba1c. [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52533813678) aprovada, incluindo nove testes C2, regressões, build e smoke. Revisão independente confirmou ancestralidade, cobertura C2 e suspensão da compra. Diagnóstico local C1 e C2 com zero pedidos, pagamentos e ordens de produção. C2 aceita no escopo experimental. Plano Mestre §§ 64.2 e 65. Sem homologação comercial.

### 29/12/2026 · 03B em revisão local · V2.13

- Em useruah-c1 sobre c34fa75, b665cd2 preserva 03A. K1 em 6f0c350 e 50007be. K2 e regressões em e18ba7a e f0e5302. Ver [contrato](almanaque/08-JORNADAS-E-CONTRATOS.md) e [inspeção](LOCAL_DOCKER_DATABASE_RUNBOOK.md). Sem publicação, CI remota ou aceite de 03B.
- K1 e K2 passaram em Chromium com teclado e emulação de toque a 1366×900 e 390×844. Preta M e Areia M, SKUs UR-TEST-PT-M e UR-TEST-AR-M, 2 × R$ 10,00 e frete de R$ 1,00, R$ 21,00 em cinco dias. Areia G esgotada e terceira unidade recusada. Repetição, remoção, reinclusão e recarga preservaram as quantidades.
- Duas abas, visitante incorporado uma vez, A recuperada e B vazia. A revisão independente mostrou que a saída dependia da leitura local, a validade era conferida após gravar, a redução parcial acima do limite era rejeitada e a própria aba apagava a mensagem de erro. A saída agora independe da recuperação. Reserva antes da sessão, validade dentro do lock e notificações filtradas. Chromium confirmou código inválido, saída sob falha de leitura, falha de escrita e redução de quatro para três e duas unidades. Sem Web Locks, Chromium confirmou aviso de consulta e bloqueio de login e adição. Segunda revisão sem bloqueios nos achados.
- Cenários controlados k1 preço, k2 indisponibilidade, k3 vencimento e k4 base em 29/12. Cotação anterior preservada até confirmação, recusa sem totais. Quatro hashes SHA-256 preservados ao separar as revisões dos arquivos privados de C1. Base k4 expira em 30/12/2026 às 14:03:52 UTC. Dez capturas locais em .c2-evidence/k. C1 e jornada sem pedidos, pagamentos, fabricação, idempotência ou eventos de pagamento.
- 287 verificações locais aprovadas incluindo contratos, armazenamento, oferta, acesso, regressões comerciais e inventário documental. ESLint, TypeScript e build padrão aprovados. Testes K1/K2 incluídos no workflow. Na futura PR preencher seção 2.1 para visitante e consumidores fictícios, sem atribuir papel comum. Aguardar autorização de publicação. D4 operacional e 04A fora da exceção.

## 2026-12-29 · V2.13.2 · Correções de 03B em revisão

- [PR 12](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/12) publicada até 41d624d. A [CI anterior](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52539698451) passou com 473 testes. A revisão posterior reproduziu três lacunas que os testes separados de reserva, cotação e armazenamento não exerciam em sequência.
- Antes do resgate, uma nova reserva recuperava a anterior na conta A, que passava de zero a duas linhas. Agora apenas a fila visitante muda nessa fase. Consulta autenticada, trava, validade e recibo protegem a incorporação. O 401 após reserva relê a revisão sem gravar na conta.
- O retorno do foco substituía a proposta pela seleção salva. O [provider](../tests/k-provider.test.mjs) agora exige compatibilidade de sessão e revisão. Cobre foco, páginas restauradas, visibilidade, notificações, respostas tardias, duas abas e retomada com GET indisponível. Ao voltar de suspensão, a expiração não pode revelar a conta anterior antes da consulta.
- O total de 1100 centavos permanecia visível durante a revalidação vencida. A identidade de catálogo agora independe do preço. [Cotação e renderização](../tests/k-quote.test.mjs) e relógios controlados cobrem fronteiras e atraso. Isolar o relógio do navegador por contexto, pois outras abas do mesmo contexto compartilham o avanço.
- K1 13/13 e K2 42/42 locais, incluindo [recuperação interrompida](../tests/k-recovery.test.mjs). Chromium em 1366×900 e 390×844 repetiu a composição e o isolamento registrados acima, incluindo redução 4 → 3 → 2 no desktop. A espera e a falha de rede após vencimento mantiveram ambos os SKUs, imagens e quantidades sem valores no desktop. Capturas privadas em .c2-evidence/k132.
- K1 e K2 seguem em revisão. Consultar a CI vinculada ao HEAD corretivo na PR antes de decidir D1. Limitações e dependências de 04A no [contrato 03B](almanaque/08-JORNADAS-E-CONTRATOS.md).

## 2026-12-29 · V2.13.3 · Encerramento de 03B

- [PR 12](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/12) integrada sob D1 em `61dd8d514b07596b0d58c8cbb7be654d9eb65c81`. Pais `c34fa757e15a6c96c0b105037f757aa3893d9629` e `6cd14af76c86d46c2e5cebe92768c2b349ceb5d1`. Oito commits preservados. Árvore `548e411887d46ab2dd944c725d9d06478d0fce2c` idêntica à do [candidato temporário 7b5894e](https://github.com/carlosmartins08/Loja_useruah.com.br/commit/7b5894e9a8ec4f845678499a3e11a0999cb1bdbf) conferido pela API antes do merge. O objeto temporário pode não existir localmente. Conferir a árvore definitiva com `git rev-parse '61dd8d5^{tree}'`. Controles mantidos.
- [CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52543368013) e [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52587677736/job/162720691979) aprovadas. Na main, 499 testes, incluindo K1 13/13, K2 42/42 e as 26 regressões conferidas pelo nome. Passaram lint, tipos, MySQL descartável com rollback, build, inicialização, rotas e vitrine. Chromium conforme evidência local de V2.13.2.
- Evidência separada da direção sobre 6cd14af, K1 13/13 e K2 42/42. São os mesmos 55 casos. Revisão independente de Git e qualidade confirmou ancestralidade e suspensão comercial.
- Aceite no escopo sintético conforme Plano Mestre § 65.1. C2 satisfez a dependência de K1. K1 concluída e aceita, depois K2 concluída e aceita. Cronograma Entregas 16–17, etapa 03B encerrada, 12 de 17 entregas do piloto aceitas. [Condições de 04A](almanaque/08-JORNADAS-E-CONTRATOS.md) preservadas, sem autorização para D4 operacional, P1 ou P2.
- Retenção local em useruah-c1 para eventual autorização futura. Preservar a instância 33317, estados privados, as quatro ofertas e as provas. Cache .next-c2 e logs de desenvolvimento são candidatos a manutenção posterior. Não reutilizar sessão, credenciais nem permissões de catálogo para pedidos. A exceção experimental terminou.

## 2026-12-29 · V2.14 · 04A em revisão local

- Sobre fea8557, isolamento 4d0b745, D4 1e081c7, P1 7e818d3 e P2 9d84557. Plano Mestre § 66. Primeiro aceite gravado com resposta 200 indevida, corrigida e coberta por teste 201/200. Aceite preservado e relido com 200 no Chromium.
- MySQL 8.4.9 local. Falha antes do commit reverteu pedido e chave de 1/1 para 0/0. Oito recusas sem gravação. A confirmou UR-TEST-PT-M e UR-TEST-AR-M, uma de cada, k4, 2000 + 100 = 2100 centavos, cinco dias. Conferência independente por junção com o aceite e chave. ID 8aa65fb0-101a-47e6-9fdf-9345e395b089.
- Chromium recebeu 201 na interceptação e perdeu a resposta na página. Após recarregar, consulta e baixa única. Repetição 200, divergência 409, B 404 e escrita 403, sem sessão 401. Um aceite, um pedido e uma chave. Contagens de C1/C2 preservadas, zero pagamentos e fabricação, sem requisições externas observadas. K restaurado em 3311.
- 297 testes locais aprovados, ESLint e TypeScript aprovados. Revisão independente motivou trava antecipada do catálogo, preservação do comprovante e tratamento do reenvio. Concorrência MySQL da CI ainda não executada. Aguardar publicação autorizada, CI e D1. Sem aceite formal ou 04B.

## 2026-12-29 · V2.14.2 · Encerramento de 04A

- [PR 13](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/13) sob D1. Merge f5e67ecd81347127ab399727b1cc08cc1bea5e94 de 61dd8d5 e 88c0236, ancestral fea8557 preservado. Árvore f98e29eac38fca8b02d46204d549f132fdd80a39, seis commits e 41 arquivos. Proteções mantidas.
- [CI da PR](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52633351919) e [CI da main](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/52635577912/job/162884389271) com 517/517 cada. No push, dois passos exclusivos de PR omitidos e nenhum teste ignorado. Inclui 16 contratos 04A, dois testes reais MySQL, K1/K2 (13/42), C1/C2 (21/9), compra suspensa e fronteiras financeiras. Build, inicialização e navegação pública aprovados.
- Em tabelas isoladas, rollback deixou 0/0. Duas conexões com chave igual retornaram 201/200 e a divergência 409. Com chaves distintas, 201/409 devido à vaga única. Um pedido e uma tentativa por disputa. Códigos da persistência, sem HTTP concorrente. Falha durante commit simulada. Chromium e o primeiro pedido pertencem à prova local anterior. Nenhuma releitura local do banco.
- Plano Mestre § 66.1. K2 e D4 satisfeitas, P1 aceita e depois P2 aceita. D4 encerrada no escopo experimental. Cronograma com 14/17 no piloto e 14/26 no total. Ver [limites de 04B](almanaque/08-JORNADAS-E-CONTRATOS.md#04b--condições-de-entrada).
