# 08 · Jornadas e contratos

## V2.14.5 · Inspeção da interface

Na [galeria](../../app/design-system/Gallery.tsx), selecione uma cor e um tamanho, altere a quantidade e abra o carrinho simulado. Os controles compartilhados mostram estados da interface com dados locais. Recarregar a página reinicia a demonstração. Essa interação não consulta estoque, autentica um cliente, grava o carrinho da loja ou cria pedidos. Para verificar essas regras, siga as jornadas específicas abaixo.

Em Produto, alterne Areia e Preta. G permite inspecionar esgotamento e GG, expiração. Nenhum dos dois exibe preço de outra variante ou permite abrir o carrinho. Com P ou M, confira miniatura, SKU, preço unitário e total ao alterar a quantidade no diálogo. Em Mensagens e estados, escolha Indisponível. Nesse exemplo isolado, P existe apenas em Areia. A distinção evita tratar uma combinação sem cadastro como estoque zerado.

O [controle de acesso](../../lib/design-system-access.ts) restringe a página aos perfis locais autorizados. Na prévia em 3312, o [inicializador](../../scripts/ops/dev-design-system.mjs) e o [middleware](../../middleware.ts) limitam o acesso à galeria, aos arquivos estáticos necessários e à atualização em desenvolvimento. O [layout](../../app/layout.tsx) dispensa os providers comerciais na galeria. As demais rotas do perfil visual em 3311 conservam seus contratos próprios.

Registre o modo e o SHA ao relatar uma diferença. Em **Trabalho local**, descreva também as alterações pendentes. Os [testes de isolamento](../../tests/design-access.test.mjs) verificam o acesso e a separação dos perfis. A aprovação visual exige revisão da direção. Consulte a [operação local](../LOCAL_DOCKER_DATABASE_RUNBOOK.md) e os [recursos visuais](07-RECURSOS-VISUAIS.md).

## C1 · Rascunho experimental

A [fixture C1](../../tests/fixtures/catalog-c1.mjs) mantém vendedor, fabricante e fornecedor separados no piloto D2. O modelo D do Comercial 01 § 32 admite configurações futuras sujeitas a comprovação por função. A leitura do rascunho alimenta S1 e S2 com relógio de ensaio, três variantes disponíveis e areia G esgotada. Os direitos de exibir e imprimir permanecem negados. O fluxo administrativo exige validação editorial própria antes de qualquer publicação.

## C2 · Curadoria e exibição

A [preparação local](../../scripts/qa/c2-draft.mjs) copia a grade em outro banco. Apenas os dois SVGs próprios têm autorização experimental de exibição. Impressão continua negada. A API de revisão, preparação e publicação preserva as permissões. A [projeção](../../lib/c2-catalog.ts) confere identidade, preço, direitos, capacidade e oferta antes de expor apenas os campos de vitrine. S1 resolve a seleção. O relógio real invalida preço e disponibilidade no vencimento.

Duas cores e dois tamanhos correspondem a quatro SKUs do mesmo produto. Areia G permanece inspecionável e esgotada. [Prova em navegador](../../scripts/qa/qa-c2.mjs). A vitrine permanece sem autorização de pedido.

## 03B · Carrinho experimental

Na 03B aceita, edições obsoletas não podem apagar adições legítimas. Revalidar a sessão na operação e testar falhas combinadas, inclusive entre gravação e confirmação. O [KProvider](../../context/KProvider.tsx) mantém a seleção aceita separada da proposta em memória. Na retomada, só reapresenta a proposta da mesma sessão e revisão, após nova consulta e sem aceite automático. Se a sessão ficar incerta, oculta os dados. A recarga integral recupera a composição salva. A proposta transitória pode precisar ser refeita. O tempo restante vem do servidor, descontado desde o envio. Ao vencer, retirar preço, totais, frete, prazo e disponibilidade, preservando quantidade e identificação de catálogo verificável. Uma consulta lenta pode antecipar o bloqueio por segurança.

O [adaptador do contexto](../../context/KProvider.tsx) substitui o escritor comum apenas no perfil local. Cada intenção guarda variante, SKU e quantidade do único produto autorizado. A [cotação](../../lib/k-quote.ts) recompõe oferta, configuração e participantes no servidor, soma quantidades iguais e aplica S2 com capacidade compartilhada e um frete. O comprovante assinado permite detectar mudança de condições e vincula a confirmação à composição apresentada. Revalidar novamente antes de qualquer pedido futuro. G = 0, sem campanha, reserva ou impressão.

O [armazenamento](../../lib/k-storage.ts) usa chaves exclusivas desta origem, revisão esperada e Web Locks. Antes do login, o servidor confere o destino do código e a aplicação separa a revisão visitante. A fila por destinatário preserva revisões posteriores sem consumir as anteriores. Somente o resgate seguido de consulta da sessão correspondente permite recuperar a fila. A validade é conferida dentro da trava antes da escrita. A gravação conjunta dos itens e do recibo precede a limpeza. Se interrompida, uma nova entrada na mesma conta recupera a reserva. Uma gravação incerta exige releitura. Sem Web Locks, apenas consulta do carrinho. Carrinhos antigos ficam isolados. Esta separação funcional entre contas fictícias não protege contra inspeção direta do navegador nem sincroniza dispositivos.

## 04A · Pedido experimental

O [termo](../../lib/p04-terms.ts) é exclusivo da simulação. O [servidor](../../lib/p04-orders.ts) trava a revisão da oferta e o item publicado, recompõe as condições e confere o aceite de A. O [registro](../../lib/p04-store.ts) conserva a composição original e usa um único identificador reservado no esquema isolado. Pedido e chave são atômicos. Repetições consultam o registro antes de reconstruir a oferta.

A [tentativa](../../lib/p04-attempt.ts) é salva antes do envio. Uma resposta incerta exige consulta pela mesma chave. Só oferecer reenvio idêntico após ausência confirmada. Conferir também o pedido por ID antes de descontar as quantidades. O carrinho grava o recibo junto da baixa, preserva acréscimos e mantém itens de origem incerta. Limites de armazenamento e recuperação na [operação](../LOCAL_DOCKER_DATABASE_RUNBOOK.md).

## Continuidade visual independente de 04B

A direção suspendeu V2.14.6.1 durante V2.15. Preservar a candidata local 0807f8f e seu aceite visual pendente. A interface do piloto usa a base integrada 591dca3. Compartilhar a apresentação sem substituir a grade de variantes, a sessão e a cotação experimentais. Preservar a separação entre navegação, identificação e capacidades de 04A. A referência de comparação está no [Almanaque 07](07-RECURSOS-VISUAIS.md).

## 04B · Condições de entrada

A [prova de 04A](../EXECUTION_TRACKING.md) encerrou P1 e P2. A PR 16 encerrou F1, F2 e F3 no piloto. As condições abaixo preservam os critérios utilizados. V2.15 autorizou consulta pelo titular e isolamento por execução na prova local. Nova janela depende de autorização. Ver [evidências](../EXECUTION_TRACKING.md).

- F1. Reutilizar ShopPageView e ProductCard na vitrine, ProductPageView e ExperimentalSelector na escolha, KProvider e CartDrawer até o carrinho. KIdentity identifica, KCart apresenta a cotação e Simulation coleta o aceite e confirma. Facilitar a volta ao carrinho pela vitrine. Rever variantes, medidas, prazo e total antes da confirmação. O frete entra uma vez. Simulation apresenta o recibo congelado pelo servidor e a consulta pela conta. Não reconstruir condições pela cotação atual.
- F2. Perder a resposta pode deixar um pedido confirmado. Rollback comprovado desfaz as duas escritas. Um commit incerto exige consulta pela chave e pelo titular antes de qualquer repetição. Repetir a tentativa confirmada recupera o registro imutável mesmo com oferta vencida. Uma tentativa nova exige oferta vigente. Sem a chave local, [consultar pela conta](../API_CONTRACTS.md#04b--recuperação-pelo-titular) sem baixar o carrinho. Com chave e revisão comprovadas, aplicar a baixa uma vez sob trava. Preservar adições posteriores ou todos os itens se a sequência de mudanças for ambígua.
  - Ensaios de F2. Em [ambiente independente](../LOCAL_DOCKER_DATABASE_RUNBOOK.md#04b--piloto-isolado), provar duplo clique e dois envios HTTP simultâneos separadamente. Sincronizar a saída das requisições, observar respostas e contagens por outra conexão. As travas de sessão e oferta podem serializar o servidor. A corrida SQL já comprovada não demonstra concorrência HTTP. Interromper a resposta após persistência, reiniciar a aplicação preservando estado e segredos do ensaio, reautenticar e conferir o mesmo recibo. Verificar uma baixa, adições posteriores intactas e nenhuma saída comercial.
- F3. Demonstrar o percurso de F1 e a recuperação de F2 com recibo consultável, contagens antes e depois e evidência de isolamento. A composição e o identificador fixos restringem a prova a um pedido por esquema.

## Produto publicado → variante → carrinho → pedido

**Pergunta de retomada** — um produto aparece no detalhe. Qual evidência ainda falta para permitir a compra?

| Etapa | Entrada e saída observáveis na base inicial | Evidência |
|---|---|---|
| Publicar | O ID do item chega ao handler, que verifica permissão e pré-condições antes de publicar | [Handler](../../lib/catalog-item-publish-handler.ts) e [testes de publicação](../../tests/catalog-item-publish-handler.test.mjs) |
| Consultar | A loja filtra itens publicados e resolve a campanha. A consulta do detalhe distingue item ausente de contexto de campanha inválido | [Loja](../../lib/shop-products.ts) e [detalhe](../../lib/product-page-query.ts) |
| Exibir | `selectCatalogDisplayVariant` prefere a primeira variante em estoque e usa a primeira disponível na lista como alternativa. Uma lista vazia resulta em `null` | [Seleção](../../lib/catalog-presentation.ts) e [preço exibido](../../tests/catalog-presentation.test.mjs) |
| Escolher | Grupos sem cadastro exibem “sob consulta”. Cor e tamanho precisam determinar uma variante vendável única. A escolha para exibição não demonstra essa relação | [Interface do produto](../../components/product/ProductPageView.tsx) e [guarda da compra](../../lib/product-purchase-readiness.ts) |
| Resolver em memória (S1) | Uma grade por `catalogItemId`. O par exato `colorId` e `sizeId` identifica a variante interna e seu SKU. Tanto `available` quanto `sold_out` preservam a identidade. Nenhum autoriza compra. | [Contrato](../../lib/product-variant-resolution.ts) e [prova D2](../../tests/product-variant-resolution.test.mjs) |
| Transportar | O carrinho usa chaves por usuário. A [recuperação local](#recuperação-local) isola revisões visitantes. Com a compra bloqueada, o checkout mostra “Compra indisponível” nas etapas anteriores à confirmação. A serialização de `item.variantId` fica após essa interrupção | [Mesclagem](../../lib/cart-storage.ts) e [checkout](../../components/checkout/CheckoutPageView.tsx) |
| Criar | `POST /api/orders` verifica ator, papel e disponibilidade antes de interpretar o corpo | [Rota](../../app/api/orders/route.ts) e [contratos](../API_CONTRACTS.md) |

### Limites da resolução experimental

A projeção da vitrine depende da ordem da lista. As cores vêm das imagens e os tamanhos do merchandising. Por isso, inferir um SKU pelo rótulo, pela posição ou pelo `variantId` legado perderia a relação com a escolha. O resolvedor puro de S1 também atende ao [catálogo experimental](../../lib/c2-catalog.ts) com a grade sintética.

A seleção exige IDs exatos, sem espaços externos. A grade inteira precisa ter linhas válidas e estoque booleano. Duplicidades de ID de variante, SKU ou par de dimensões invalidam a grade, nessa prioridade. Uma grade pode ter lacunas. Um par ausente resulta em `rejected` com `combination_not_found`, sem substituição. A unicidade vale dentro do produto. A relação com códigos externos e a validação da oferta exigem provas próprias. A loja e a API continuam sob a guarda de compra.

### S2 · Validação da oferta em memória

O [validador](../../lib/product-offer-validation.ts) recebe a escolha alegada, uma cópia confiável das condições apresentadas, a oferta atual e um instante em milissegundos. As duas referências são independentes do cliente. A [suíte](../../tests/product-offer-validation.test.mjs) fornece dados fictícios de D2, sem campanha. A [cotação experimental](../../lib/k-quote.ts) também aplica esse contrato. A rota pública continua bloqueada antes de ler o pedido.

| Transição de GATE-11 | Autoridade e prova | Decisão e tratamento |
|---|---|---|
| Escolha → identidade | S1 resolve a grade atual do produto. Conferir linha, par, variante, SKU e oferta | Recusar divergência sem substituir nem apagar linhas. Esgotamento mantém a identidade. |
| Apresentação → oferta atual | A simulação do servidor confronta versão, preço, medida, configuração e participantes com o registro anterior | Alegações divergentes são inválidas. Referência incompleta exige corrigir a origem. Mudança legítima de condições exige reconfirmação. |
| Linhas → composição | Um vendedor, fabricante distinto, vínculo de fornecimento, mínimos por linha e grupo, capacidade compartilhada e relógio explícito | Expirar no instante limite. Uma linha indisponível impede a composição. Somar preços em centavos por quantidade e frete uma vez. Conferir prazo em dias e total. |
| Resultado → teste | Comparar motivo, linha afetada e diferenças com os valores esperados, preservando o original | `invalid_selection`, `insufficient_data`, `offer_unavailable`, `reconfirmation_required` ou `valid_selection`. Nenhum autoriza compra. |

A prioridade segue entrada, referências, vínculo de oferta, identidade, alegações, participantes e medidas, disponibilidade individual, composição e reconfirmação. Dentro de cada fase vale a ordem estável dos IDs de linha. Não há reserva de capacidade, cálculo logístico real, aceite persistido ou homologação de fornecedor. Parâmetros sintéticos não definem regras comerciais definitivas.

#### Composição do piloto D2 · Plano Mestre § 60.4

Após confrontar cada linha com a escolha apresentada, a grade e a oferta atual, o validador compara a composição inteira. A concordância individual pode ocultar incompatibilidades entre linhas. Sob GATE-11, a direção define o recorte e o servidor simulado devolve `invalid_selection` à suíte, sem corrigir a entrada. A prioridade é `mixed_sellers`, `duplicate_line_sku`, `mixed_manufacturers`, `mixed_suppliers` e `mixed_configurations`, antes dos limites agregados.

Cada SKU ocupa uma linha mesmo quando há ofertas diferentes. Várias unidades usam a quantidade da linha. Não confundir a duplicidade da escolha com `duplicate_sku` na grade de S1. O fabricante difere do vendedor. Fornecedor e fabricante são vínculos independentes. A configuração comum identifica arte, impressão e embalagem.

No piloto, 03A fornece esses vínculos e 03B preserva variantes distintas e quantidades no perfil isolado. 04A revalidou o conjunto em uma janela local já encerrada.

Para V2.14, distinguir bruto dos itens (R$ 20,00) de total com frete (R$ 21,00). Preservar a oferta aceita e registrar de forma imutável as condições e os SKUs verdadeiros. D4 autorizada exclusivamente para esta prova. Vincular o aceite do termo experimental versionado ao consumidor autenticado. A gravação deve ser transacional, com permissões mínimas e sessão experimental restrita ao escopo autorizado. A consulta deve ser exclusiva do proprietário do pedido. A tentativa precisa ser idempotente por consumidor. Conservar o carrinho até confirmação inequívoca do pedido. Isolar finanças e produção. Proibir pagamentos, fabricação e comunicações externas.

### Recuperação local

A hidratação distingue ausência, vazio válido, leitura indisponível e conteúdo inválido. Só uma revisão visitante nova e identificável pode entrar na conta. As chaves antigas ruah-cart e ruah-cart:guest:v1 permanecem isoladas. Os carrinhos de conta continuam em v1.

O [provider](../../context/CartContext.tsx) serializa operações com Web Locks. Sem exclusividade, permite somente leitura. Uma reserva vinculada à conta por token opaco retira a revisão da circulação antes da soma. O recibo na conta evita somá-la novamente. A limpeza só ocorre após confirmação. Uma sessão posterior da mesma conta retoma a reserva, inclusive quando há outro visitante ativo.

Se a gravação falha, a edição fica em memória apenas na sessão atual. Se a gravação termina e a releitura falha, a aba compara a nova revisão com o armazenamento tanto ao receber uma notificação quanto antes de editar sob a trava. Se essa revisão visitante desapareceu, a aba não reaproveita seus itens. Antes da notificação, uma nova adição pode iniciar um carrinho vazio, sem repetir a revisão anterior.

Quando a revisão visitante sem confirmação já foi consumida, a primeira operação sob a trava pode descobrir o consumo antes do evento entre abas. Nos dois caminhos, descartar remoção, mudança de quantidade e limpeza da revisão antiga. Preservar somente as adições já enfileiradas pelo mesmo visitante, mesmo quando uma edição obsoleta chegou primeiro. A troca de sessão invalida a fila anterior.

O isolamento vale para clientes cooperantes na mesma origem. Não protege contra leitura direta do armazenamento, limpeza pelo navegador ou escrita de abas antigas. Em 03B, as [regressões do KProvider](../../tests/k-provider.test.mjs) exercitam concorrência e notificações com base nas garantias de H1. Para comparar, consultar as [regressões da fila](../../tests/cart-provider-recovery.test.mjs) e o [ensaio entre abas](../../tests/cart-provider-browser.mjs).

### Como interpretar uma recusa

Se uma chamada chegar diretamente à API, ausência de ator leva a `401` e papel diferente de cliente a `403`. Para um cliente, a guarda retorna `409` com `purchase_temporarily_unavailable` e detalhe `sku_mapping_unavailable`. Nesse caminho, a rota ainda não leu os itens. Investigar a gravação do pedido ou o provedor de pagamento seria prematuro.

O [teste da guarda](../../tests/product-purchase-readiness.test.mjs) verifica o retorno do helper e a posição da verificação no código. O [teste do POST](../../tests/order-purchase-guard.test.mjs) executa a rota com dependências isoladas e verifica as três recusas antes da leitura do corpo. Para demonstrar uma compra positiva, ainda é preciso rastrear combinações distintas até os IDs recebidos pelo servidor e comprovar a criação em ambiente autorizado. Cobrir também combinação inexistente, ambígua e esgotada. Consulte a [leitura de maturidade](09-MATRIZ-DE-MATURIDADE.md) antes de planejar essa execução.

[Índice](README.md) · [Próximo capítulo](09-MATRIZ-DE-MATURIDADE.md)

## Continuidade após o piloto

A sequência e os critérios vêm das linhas 23–31 de Entregas no [acervo oficial](README.md). Os caminhos abaixo indicam pontos de reuso a confrontar com cada contrato, sem atestar homologação. Não há autorização para iniciar estas entregas.

| ID e dependência | Objetivo, contrato e reuso disponível | Prova existente, lacuna e critério de aceite |
| --- | --- | --- |
| M1 após F3 e D5 | Vincular pedido ao meio de teste. Examinar `app/api/payments/checkout`, payment-service e AdminPaymentConnectorsPage | financial-gate-boundary e qa-payments-2-1-readiness não comprovam vínculo. Com fase financeira autorizada, obter IDs sanitizados do ambiente de teste, sem credenciais reais. |
| M2 após M1 | Conferir retornos. Reutilizar payments/webhook, provider-webhook-event-store, payment-approved-outbox-store e refund-store | qa-payments-exceptions e qa-payment-approved-decoupling são referências. Provar aprovação, recusa, cancelamento, duplicata, resposta perdida, conciliação e restituição sem duplicar pedido, cobrança ou produção. |
| N1 após M2 e D6 | Confrontar produto, variante e SKU com grade recebida. Aproveitar validação de ofertas e supplier-provider | product-variant-resolution e product-offer-validation cobrem lógica local. Falta validar grade do fornecedor e recusar ausência, ambiguidade e divergência. |
| N2 após N1 | Exercitar canal de testes do fornecedor com supplier-production-dispatch, supplier-dispatch-store e adaptador aplicável | dimona-client e admin-dimona-test-handler não homologam fornecedor. Comprovar itens, retorno e repetição única no canal autorizado, sem fabricação. |
| O1 após N2 e D7 | Operação por papel. Reaproveitar AdminOrdersPage, support/orders, tickets e production-jobs | access-control-policies, ticket-reply-handler e production-job-detail-handler. Demonstrar consulta própria, localização administrativa, atendimento e fornecedor restrito aos itens correspondentes. |
| O2 após O1 | Ensaiar recuperação descartável com runbook, migrações e histórico de versões | mysql-runtime e restauração DB2 não cobrem o futuro pedido ponta a ponta. Restaurar cópia autorizada, conferir pedido, histórico e retorno à versão anterior. |
| R1 após O2 | Corrigir falhas prioritárias nos módulos atingidos | Selecionar regressões pelo impacto e repetir os mesmos cenários do piloto, documentando resultado e risco residual. |
| R2 após R1 | Consolidar provas em EXECUTION_TRACKING e cruzar com contratos, cronograma e Plano Mestre | CI e ensaios são insumos. Exigir catálogo real, frete, termos, acessos, custos, integrações, recuperação, operação e suporte, com responsáveis e restrições. |
| R3 após R2 e D8 | Deliberar abertura ou adiamento com a direção | Conferir as provas R2 e registrar responsável, condição e próxima data. Publicar depende de autorização separada. |

Agrupar em três partes conforme o roteiro. Missão IV A (M1–M2), III B (N1–O2) e IV B (R1–R3). Preservar a sequência dos aceites. Dentro de cada parte, preparar casos sintéticos e revisar segurança em paralelo à verificação de contratos. Ensaios externos exigem ambientes e autorizações próprios. Nenhuma simulação substitui prova externa, direitos de impressão, aprovação jurídica, fiscal ou econômica.

| Parte | Trabalho paralelo possível após autorização | Ponto de sincronização |
| --- | --- | --- |
| IV A | Em M1, confrontar o contrato do pedido experimental com o checkout e preparar exemplos sanitizados dos retornos de M2. Em M2, revisar devoluções e idempotência separadamente. | Não ligar a vaga de 04B diretamente ao checkout comercial. Provar primeiro o vínculo no ambiente autorizado por D5 e só então processar retornos. |
| III B | Em N1, revisar a grade e o contrato do fornecedor em paralelo. Em N2, preparar cenários de acesso de O1. Durante O1, planejar a restauração de O2. | D6 e grade válidas antes do canal de testes. D7 e N2 antes da operação. O2 depende de dados de O1, janela e ambiente descartável próprios. |
| IV B | Em R1, separar correções independentes por domínio e organizar as evidências de R2. Em R2, confrontar em paralelo indicadores técnicos, custos, direitos e atendimento. | Regressão integrada antes de fechar R2. R3 é uma decisão única da direção sujeita a D8. |
