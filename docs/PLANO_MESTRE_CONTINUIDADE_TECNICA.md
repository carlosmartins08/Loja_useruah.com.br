# Plano Mestre de Continuidade Tecnica

Data de revisao: 2026-06-21
Owner: Produto + Engenharia

## Objetivo
Definir um quadro unico de continuidade para o projeto evoluir sem reabrir fase, sem duplicar dominio e sem tratar documento aspiracional como realidade do runtime.

## Regra de precedencia
- Este documento nao redefine fase de produto.
- Escopo oficial da fase atual continua em `docs/FASE_1_VENDA_DE_PRODUTO.md`.
- Maturidade real continua em `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md`.
- Consultar `docs/DOCS_CLASSIFICATION.md` para distinguir evidências da frente e referências históricas.
- Pagamento real continua na trilha transversal `docs/PRECONDICAO_OPERACIONAL_PAGAMENTO_REAL_E_PERSISTENCIA_FINANCEIRA.md`.
- Planejamento por superficie continua em `docs/PLANO_DESENVOLVIMENTO.md`, `docs/PLANO_DESENVOLVIMENTO_FRONTEND.md` e `docs/PLANO_DESENVOLVIMENTO_BACKEND.md`.

## Estratégia de produto orientada ao resultado

**Que trabalho o cliente consegue concluir e quem responde se algo sair do previsto?** Essa pergunta orienta a escolha entre iniciativas já permitidas pela [frente ativa](ACTIVE_FRONT.md). Na venda, o cliente quer receber a peça escolhida e saber a quem recorrer se houver um problema. Para avaliar uma mudança, siga o pedido até o ponto em que o resultado prometido pode ser verificado.

Julien Bek propõe em [Services: The New Software](https://sequoiacap.com/article/services-the-new-software) (Sequoia Capital, 05/03/2026) que uma empresa pode entregar o trabalho que o comprador já delega. Ele distingue a ferramenta que auxilia o profissional do serviço que assume a execução e separa tarefas de regras claras das decisões que exigem julgamento.

### Como escolher o próximo recorte

1. **Localizar o trabalho delegado.** Identificar quem hoje coordena a tarefa, quem a executa e qual erro, espera ou retrabalho justifica intervenção. Confirmar a demanda com evidência da operação. Uma atividade já terceirizada é uma pista sobre o que alguém aceita delegar. A disposição de pagar continua sendo uma hipótese até ser demonstrada.
2. **Delimitar a entrega.** Entre alternativas de risco e valor semelhantes, preferir uma tarefa recorrente com entrada conhecida, responsável definido e resultado verificável. Identificar como o beneficiário recebe o resultado pelo canal que já utiliza. Verificar se a mudança apenas deslocou esforço para suporte, artista ou fornecedor.
3. **Separar execução e julgamento.** Regras estáveis podem orientar validações determinísticas. Em caso de ambiguidade, indicar quem decide, qual informação falta e como retomar. Antes de ampliar a autonomia, examinar exceções e correções, validar a nova regra e manter uma forma segura de interromper a execução.
4. **Comparar antes de expandir.** Usar a mesma unidade, período comparável e fonte de dados. Avaliar conclusão correta junto com esforço humano e erros. Sem uma linha de base, registrar o que falta medir. Uma melhoria técnica isolada não demonstra ganho operacional.

### Exemplo de decisão na loja

Se a cor e o tamanho não identificarem uma variante única, selecionar a primeira opção em estoque transfere ao cliente o risco de receber a peça errada. A decisão a investigar é como a equipe de catálogo pode resolver a ambiguidade antes da oferta. O cliente continua responsável pela escolha da peça. A [jornada de compra](almanaque/08-JORNADAS-E-CONTRATOS.md) localiza a interrupção atual.

Para avaliar uma solução futura, comparar a proporção de seleções válidas que chegam ao pedido com o SKU correto, usando todas as tentativas válidas como denominador. Acompanhar também pedidos com variante incorreta e correções manuais. Uma operação que bloqueia todas as tentativas pode ter zero erros de expedição sem concluir uma única compra.

Esses critérios orientam priorização e aceite. Permanecem vigentes o [escopo comercial](FASE_1_VENDA_DE_PRODUTO.md), as [regras de IA](AI_RULES.md) e as responsabilidades dos parceiros. Mudanças de preço, modelo de negócio, coleta de dados ou autonomia exigem decisão própria.

## Quadro unico de continuidade

### Agora
- O ciclo anterior registrou a Fase 1 como fechada em ambiente controlado. Para avaliar a venda na versão em análise, verificar a linha de criação de pedido na [matriz oficial](PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md) e os critérios da [Fase 1](FASE_1_VENDA_DE_PRODUTO.md). A prova anterior não cobre bloqueios posteriores.
- `auth/session`: contrato preservado e identidade durável implementada em W1; `qa:auth:cookie` e `qa:auth:restart` passaram no MySQL local controlado. HML e produção ainda dependem de prova no ambiente-alvo.
- `catalogo`: W2 fechou `catalog_items` como autoridade única no MySQL local controlado; fallback para `.tmp-store` foi removido e a prova de reinício passou. HML e produção ainda dependem de prova no ambiente-alvo.
- `artwork/impact-review`: W3 fechou autoridade MySQL local controlada, adaptou os consumidores assíncronos e provou curadoria e reinício. Campanhas, referral e HML/produção continuam pendentes.
- Pagamento real Stripe: `GO CONDICIONADO`.
- Condicionante atual da Stripe:
  - nao e auth
  - nao e credencial
  - nao e provider no recorte homologado
  - e aceite final de producao e readiness operacional real
- Evidencias da trilha Stripe homologada:
  - `npm run p3:precheck`: PASS apenas quando `HML_BASE_URL` apontar para a homolog final real
  - `npm run qa:stripe:smoke`: PASS
  - `npm run qa:provider:activate`: PASS
  - `npm run check`: PASS
  - `npm run build`: PASS
  - `npm run qa:functional`: PASS
- `gateway_real` generico: `PLANEJADO` como bridge futura.
- `pix`: fora do recorte imediato.
- Fase 2: aberta apenas para endurecimento serial de dominios `PARCIAL` ja provados no runtime.
- Fase 3: continua fechada como frente autonoma; so cabe hardening pontual do fluxo `artwork -> catalogo` quando ele ja estiver acoplado ao runtime atual e nao abrir produto paralelo.

### Agora, antes do aceite final de producao Stripe
- Registrar e executar apenas 1 frente por vez.
- Atacar somente dominios `PARCIAL` que ja tenham prova runtime e gate claro.
- Tratar pagamento real como trilha bloqueada por dependencia externa, nao como motivo para misturar frentes internas.

### Depois do aceite final de producao Stripe
- Registrar evidencia operacional e manter a Fase 1 como baseline vendavel.
- Continuar abrindo no maximo 1 recorte de evolucao por vez.
- Promover para `IMPLEMENTADO` apenas o que subir de maturidade na matriz com prova nova.

### O que continua proibido
- criar produto paralelo ao `CatalogItem`
- criar checkout paralelo
- criar `Order`, `Payment` ou `Cart` paralelos
- abrir Fase 3 como frente principal antes de consolidar o que a Fase 2 realmente tem
- tratar `Organization`, username publico, reward financeiro proprio de afiliado ou snapshot alem do contrato parcial atual como base pronta
- mexer em codigo para compensar ambiente Stripe incompleto
- reabrir documentacao sem evidencia nova

## Sequencia oficial de continuidade

### Etapa 1 - Stripe
Executar somente quando as credenciais Stripe de homologacao existirem no ambiente seguro:

```text
npm run p3:precheck
npm run qa:stripe:smoke
npm run qa:provider:activate
npm run check
npm run build
npm run qa:functional
```

Saida permitida:
- `GO`
- `GO CONDICIONADO`
- `NO-GO`

Regra:
- sem credenciais validas, o codigo continua congelado

### Etapa 2 - Baseline
Se a Etapa 1 terminar em `GO` ou `GO CONDICIONADO` sem risco de regressao de fluxo:
- registrar provas na fonte da frente conforme `docs/DOCS_CLASSIFICATION.md`
- atualizar `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md` se a maturidade real subir
- registrar decisao em `docs/CHANGELOG_GOVERNANCE.md`
- distinguir explicitamente:
  - estado funcional da Fase 1 sustentado pela prova da jornada na versão avaliada
  - Fase 1 producao ainda condicionada ate aceite final de producao

### Etapa 3 - Frentes internas serializadas
Enquanto a janela real da Stripe nao abre, a execucao interna so pode seguir se todas as condicoes abaixo forem verdadeiras:
- Fase 1 continua preservada
- o recorte cabe em 1 unico dominio
- a matriz marca a capacidade como `PARCIAL` ou `IMPLEMENTADO`
- nenhuma dependencia `NAO PRESUMIR` esta sendo tratada como pronta
- o gate de prova da frente esta definido antes do patch

Sequencia obrigatoria:
1. `community-campaigns`
2. `affiliate-referral`
3. `catalogo-curadoria/artwork` apenas como hardening acoplado ao runtime atual
4. `superficies publicas` com criterio de honestidade de runtime
5. `real-payments-cutover` quando a janela externa existir

## Plano de execucao do levantamento atual

Objetivo:
- transformar o levantamento honesto do estado atual em plano executavel sem perder memoria operacional
- separar o que e bloqueio externo, o que e dominio parcial e o que e apenas proibicao de promessa
- impedir que a equipe trate estabilidade de nucleo como fechamento total do produto
- usar os planos de desenvolvimento por superficie para detalhar a sequencia sem competir com a base executiva

Regra deste plano:
- este bloco nao autoriza abrir varias frentes ao mesmo tempo
- a frente ativa continua sendo a registrada em `docs/ACTIVE_FRONT.md`
- itens abaixo so podem virar execucao quando respeitarem a serializacao e o gate da frente correspondente

### Bloco A - Bloqueio externo real

1. `real-payments-cutover`
- Estado: `BLOQUEADO`
- Problema: pagamento real em producao segue sem janela externa valida fora de `localhost`
- Condicao de abertura:
  - `HML_BASE_URL` fora de `localhost`
  - dono da janela definido
  - evidencia operacional externa preparada
- Prova minima de saida:
  - `npm run p3:precheck`
  - `npm run qa:stripe:smoke`
  - `npm run qa:payments21`
  - `npm run qa:provider:activate`
  - `npm run qa:functional`
  - `npm run qa:coreops`
  - `npm run qa:matrix:audit`
- Nao confundir com:
  - readiness local
  - dry-run honesto
  - baseline interna aprovada

### Bloco B - Dominios parciais com prova real

2. `community-campaigns`
- Evidência nova: W4 promoveu `Campaign` e `CampaignProduct` para autoridade MySQL controlada e provou restart, vitrine, checkout e detalhe operacional.
- O recorte segue parcial: referral, backfill formal e HML/produção continuam fora desta prova.
- Estado: `PARCIAL`
- O que falta resolver:
  - nao vender governanca de campanha como dominio maduro
  - endurecer o recorte sem abrir `Organization` ou movimento amplo
- Gate:
  - `npm run qa:campaign:authority`
  - `npm run qa:campaign:public`
  - `npm run qa:campaign:impact`
  - `npm run qa:campaign:detail`
  - `npm run qa:community:revenue`
  - `npm run qa:base:roles`
- Criterio de fechamento:
  - campanha segue operavel
  - owner, governanca e receita por campanha continuam coerentes
  - nenhuma promessa de maturidade acima do runtime atual

3. `affiliate-referral`
- Atualização W6: a migração formal e o readiness local foram fechados; permanece pendente somente o backfill histórico classificado e a prova em HML/produção real. Ver `artifacts/audits/2026-07-19-w6-migration-backfill-readiness.md`.
- Evidência nova: W5 promoveu `ReferralLink` e `ReferralEvent` para autoridade MySQL controlada e provou restart, clique e conversão idempotente.
- Estado: `PARCIAL`
- O que falta resolver:
  - manter atribuicao, link, clique e conversao como escopo real
  - impedir leitura de payout, reward ou saldo proprio como se ja existissem
- Gate:
  - `npm run qa:referral:authority`
  - `npm run qa:affiliate:referral`
  - `npm run qa:role:closure`
- Criterio de fechamento:
  - recorte segue operacional
  - linguagem, superficie e docs nao insinuam reward financeiro proprio

4. `catalogo-curadoria-artwork`
- Estado: `PARCIAL`
- O que falta resolver:
  - consolidar o fluxo `artwork -> catalogo -> impact review -> ready -> published`
  - impedir expansao autonoma de Fase 3 antes da hora
- Gate:
  - `npm run qa:community-curation`
  - `npm run qa:catalog:curation`
  - `npm run qa:role:closure`
- Criterio de fechamento:
  - fluxo continua honesto, provado e acoplado ao runtime atual
  - nenhuma abertura de produto paralelo ou checkout paralelo

5. `persistencia-migracoes-backfill`
- Evidência nova: W6 formalizou baseline, migração versionada, ledger com checksum, plano de backfill e readiness MySQL.
- Estado: `IMPLEMENTADO LOCAL / PENDENTE EXTERNO`
- O que falta resolver:
  - congelar o baseline antes da primeira promoção para HML
  - classificar os registros legados por ambiente e domínio
  - executar e validar backfill em banco externo restaurável
- Gate:
  - `npm run db:migrate:mysql:plan`
  - `npm run db:migrate:mysql`
  - `npm run db:backfill:authority`
  - `npm run db:readiness:mysql`
- Criterio de fechamento:
  - migrações aplicadas com checksum coerente
  - contagens de backfill reconciliadas
  - restart e fluxos críticos repetidos em HML real

6. `classificacao-backfill-legado`
- Evidência nova: W7 auditou 231 registros, identificou sinal de QA/teste em todos e não encontrou órfãos, duplicidades ou conflitos no MySQL.
- Estado: `BLOQUEADO POR ORIGEM NÃO COMPROVADA`
- O que falta resolver:
  - obter snapshot de fonte comercial real ou classificação humana formal
  - aprovar IDs/prefixos com ambiente de origem e destino identificados
  - repetir auditoria e backfill em banco externo restaurável
- Gate:
  - `npm run db:backfill:authority:audit`
  - `npm run db:backfill:authority`
  - `npm run db:readiness:mysql`
- Criterio de fechamento:
  - nenhum registro promovido sem origem comprovada
  - contagens e integridade reconciliadas
  - HML externo disponível para prova de restart

7. `promocao-externa-backfill`
- Evidência nova: W8 criou manifesto verificável e preflight sem exposição de segredo ou conexão prematura.
- Estado: `PRONTO PARA EVIDÊNCIA EXTERNA`
- O que falta resolver:
  - preencher snapshot e checksum reais
  - fornecer URL e segredo de HML externo
  - executar readiness, plano e aprovação antes da escrita
- Gate:
  - `npm run db:backfill:promotion:preflight -- --manifest=...`
  - `npm run db:readiness:mysql`
  - `npm run db:backfill:authority:audit`
  - `npm run db:backfill:authority`
- Criterio de fechamento:
  - preflight PASS com evidência externa
  - contagens reconciliadas e rollback testado
  - restart e fluxos críticos aprovados em HML

### Bloco C - Lacunas que nao podem ser vendidas como prontas

8. `cobertura exaustiva de UX`
- Estado: `NAO PROVADO EXAUSTIVAMENTE`
- Inclui:
  - cada tela
  - cada mensagem
  - cada diagrama de interface
  - cada matriz de cadastro
  - cada combinacao de campos obrigatorios
  - cada edge case visual e textual
- Leitura correta:
  - existe confianca forte no nucleo provado
  - nao existe certificacao total tela a tela
- Acao permitida:
  - so abrir revisao especifica quando houver evidencia nova, risco objetivo ou prioridade explicita

9. `cobertura total de ambientes`
- Estado: `NAO PROVADO EXAUSTIVAMENTE`
- Inclui:
  - equivalencia total entre local, homolog final e producao real
- Leitura correta:
  - local e gates internos deram prova util
  - homolog final real e producao ainda dependem da trilha de cutover
- Acao permitida:
  - nao prometer paridade total antes da janela externa e da evidencia operacional

### Ordem pratica depois do bloqueio atual

Quando `FRONT_5_REAL_PAYMENTS_CUTOVER` deixar de estar bloqueada:
1. executar e fechar a janela real de pagamento
2. reclassificar `pagamento real em producao` em `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md` e `docs/EXECUTION_TRACKING.md` se a prova subir
3. reavaliar os dominios `PARCIAL` ainda abertos
4. abrir apenas o proximo recorte que tiver:
   - problema real claro
   - gate definido
   - risco de negocio justificado

### Saidas que este plano permite

- `PROVADO`: quando houver gate e evidencia nova suficientes
- `PARCIAL CONSCIENTE`: quando o recorte estiver operacional, mas nao maduro
- `BLOQUEADO EXTERNO`: quando depender de janela, ambiente ou ator fora do repositorio
- `NAO PROMETER`: quando existir estabilidade local, mas nao prova exaustiva ou maturidade de dominio

## Regra de escolha do proximo recorte
Pergunta obrigatoria:

```text
o proximo passo depende de capacidade IMPLEMENTADA ou PARCIAL validada?
```

Se a resposta for `nao`, o recorte nao abre.

## Melhor proximo recorte agora
Pelo estado atual das docs e do runtime:
- a frente correta imediata e `community-campaigns`
- a segunda frente correta e `affiliate-referral`
- `catalogo-curadoria/artwork` entra depois como endurecimento do fluxo real ja conectado ao catalogo publicado
- qualquer expansao para `Organization`, `/@username`, reward financeiro proprio de afiliado ou supplier completo deve esperar prova runtime ou decisao nova de produto

## Checklist anti-retrabalho
- usar `docs/FASE_1_VENDA_DE_PRODUTO.md` para escopo da base vendavel
- usar `docs/PHASE_HANDOFF_FASE_1_PARA_FASE_2.md` para proibicoes estruturais da Fase 2
- usar `docs/PHASE_HANDOFF_FASE_2_PARA_FASE_3.md` para proibicoes estruturais da Fase 3
- usar `docs/PHASE_DOMAIN_IMPLEMENTATION_MATRIX.md` antes de promover qualquer capacidade como base pronta
- usar `docs/PRECONDICAO_OPERACIONAL_PAGAMENTO_REAL_E_PERSISTENCIA_FINANCEIRA.md` para tudo que for pagamento real

## Regra final
O projeto so continua de forma coerente se cada frente provar a anterior e se a serializacao for respeitada.

Sem prova da frente atual:
- nao se abre a seguinte.

Sem janela Stripe:
- nao existe `GO` honesto de pagamento real, mas ainda existe endurecimento interno honesto dos dominios `PARCIAL` ja provados.

Sem base Fase 2 realmente validada:
- nao existe Fase 3 honesta como expansao autonoma.
