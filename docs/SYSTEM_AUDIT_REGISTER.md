# Auditoria sistemica do projeto Ã¢â‚¬â€ registro por ondas

Data do snapshot: 2026-10-30
Estado: EM ANDAMENTO. Este registro documenta evidencias e nao autoriza releases.

## Escopo e metodo

- Inspecionar implementacao antes de confiar na documentacao; reconciliar documentos como hipoteses.
- Fazer nesta fase apenas correcoes independentes de pagamentos e banco de dados.
- Meios de pagamento e problemas/mudancas de banco ficam para a fase final. Nenhuma alteracao ou QA desses dominios nesta rodada.
- Distincao: achados do checkout nao provam configuracao do ambiente publicado. UNKNOWN significa evidencia insuficiente.

## Onda 1 Ã¢â‚¬â€ correcoes independentes realizadas

| Achado observado | Acao/evidencia |
| --- | --- |
| Tokens de sessao sem validade assinada. | `lib/session-token.ts` adiciona emissao/expiracao, TTL de sete dias, rejeicao de tokens expirados/futuros/sem claims temporais. Troca de papel preserva a expiracao. Tokens legados requerem novo login. |
| Gates de PR dependiam do checkout local e workflow nao passava contexto completo. | Workflow prepara merge-base diff e corpo do PR; gates partilham `scripts/lib/pr-gate-context.mjs` e falham fechado sem contexto. Permissao do token: `contents: read`. |
| Template de PR, governanca e comandos recomendados divergiam dos gates reais. | `.github/PULL_REQUEST_TEMPLATE.md`, `docs/PR_TEMPLATE_EXECUTION_GOVERNANCE.md`, `README.md` e `CONTRIBUTING.md` reconciliados contra scripts e workflow. Aliases QA em quarentena nao sao sugeridos como evidencias. |
| Navegacao e busca tinham problemas de teclado, nomes acessiveis, filtros e resultados falsos. | Mega menu virou botao focalizavel; controles icon-only receberam nomes; links de loja usam facetas existentes; busca sem correspondencia nao retorna seeds arbitrarios e distingue erro de vazio. |
| 404 continha cartao sem acao; erro global mostrava mensagem interna. | Cartao direciona a central de ajuda; erro global exibe mensagem generica e digest opcional. |
| Contratos e mapa de rotas divergiam dos handlers. | Corrigidos trechos de `docs/API_CONTRACTS.md` e `docs/ROUTES.md`; DoD da rota de produto reaberto como incompleto, sem refatorar a camada de consulta. |
| Workflow nao declarava permissoes minimas do token. | Permissao explicita `contents: read`. |

## Correcoes posteriores fora de pagamentos/banco

- Acessibilidade: labels/erros associados em login e nos 15 campos do cadastro; estados ARIA nos controles de variacao, quantidade, carrinho, filtros/visualizacao da loja, busca, duvidas e suporte. Botoes do modal de foto receberam nomes.
- Aviso de reposicao: removida confirmacao ficticia por timer; UI informa indisponibilidade ate existir inscricao real verificavel.
- Suporte: erros/status anunciados e retry para falha de carregamento.
- Loja: removido controle inerte "Ordenar por"; ordenar segue backlog funcional.
- Google Analytics: `gaId` serializado como literal JSON com escape de `<`; query externo codificado. Risco era hipotetico caso config fosse contaminada; explorabilidade do valor atual nao foi provada.
- Sessao: ausencia de `AUTH_SESSION_SECRET` agora falha fechada em todos os ambientes que `isProductionLikeEnvironment()` classifica como producao, incluindo staging/homologacao/URL publica; anteriormente somente `NODE_ENV=production` bloqueava fallback.
- Cadastro/privacidade: email da sessao e protegido contra divergencia em `PATCH /api/auth/registration/me`; o formulario autenticado bloqueia a edicao e rascunhos pessoais deixaram de persistir em `localStorage`.
- Exportacao e operacao: export CSV de cadastro neutraliza prefixos de formula; controles inertes foram removidos/conectados e campos operacionais ganharam estado acessivel conforme ondas abaixo.
- CI: actions externas do workflow `quality-and-smoke.yml` estao fixadas a SHAs completos de release.

## Testes funcionais de tokens de sessao

- **Correcao de cobertura:** `tests/session-token.test.mjs` e `npm run test:session-token` foram adicionados usando `typescript.transpileModule` ja disponivel, sem nova dependencia ou loader global. O teste cobre roundtrip/claims, expiracao e tolerancia futura, adulteracao de payload/assinatura, TTL, claims legados, encoding multiplo, parsing de cookie/max-age e ausencia de segredo em ambientes production-like.
- **Validacao local:** `npm run test:session-token` passou (11 testes); `npm run check` (ESLint + TypeScript) passou. A etapa foi adicionada ao `.github/workflows/quality-and-smoke.yml` depois de `npm ci` e antes dos gates existentes; a execucao no CI ainda nao foi observada.
- **Limites conhecidos (reconciliados em 2026-11-11):** teste transpila o TypeScript em memoria e reescreve manualmente o alias `@/lib/runtime-environment`; portanto nao verifica resolucao real pelo Next nem diagnosticos de tipos. Os casos antigos usam relogio real; o caso de fronteira adicionado posteriormente fixa `Date.now` e restaura o valor original. O runner direto evitou `node --test`, que no ambiente local falhou ao criar subprocesso (`EPERM`). Nenhum store, persistencia, banco ou pagamento e acessado.
- **Reconciliacao:** os dois bullets historicos seguintes que afirmavam ausencia de cobertura e planejavam um loader foram superados por esta implementacao; nao representam risco ativo. O risco residual atual e somente a cobertura limitada descrita acima e a primeira execucao do passo no CI.
- **Limite de fase:** nenhum store, persistence, pagamento, API ou runtime foi acessado neste levantamento.

## Achados ativos fora das areas adiadas

| Prioridade provisoria | Evidencia | Estado/proxima acao |
| --- | --- | --- |
| P1/P2 Ã¢â‚¬â€ sessao | Validacao de claims implementada em `lib/session-token.ts`; teste dedicado passou localmente e foi incluido no workflow de qualidade. | Confirmar execucao no CI; teste transpila/resolucao alias manual e usa relogio real, conforme limites acima. |
| P2 Ã¢â‚¬â€ abuso de login | Handler valida payload e autentica, sem rate limit no codigo pesquisado. | WAF/proxy/CDN/limits no hosting nao foram verificados: UNKNOWN. Nao implementar rate limiter em memoria que nao seria multi-instancia. |
| P2 Ã¢â‚¬â€ seguranca HTTP | `next.config.ts` declara `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` e HSTS para ambiente production-like. | CSP nao configurado; headers efetivamente servidos e protecao proxy/WAF/CDN do hosting continuam UNKNOWN ate validar deploy. |
| P2 Ã¢â‚¬â€ portabilidade de QA | O build do CI usa agora `scripts/build.mjs` para propagar `CI=1` de forma portavel. Outros scripts `qa:*` ainda usam `set VAR=...`, mas nao sao alcancados pelo workflow principal; vÃƒÂ¡rios cruzam pagamentos e banco. | MigraÃƒÂ§ÃƒÂ£o dos comandos inativos deve ser por domÃƒÂ­nio, apÃƒÂ³s isolar suites sem side effects e sem incluir pagamentos/banco nesta fase. |
| P2 Ã¢â‚¬â€ cobertura de gates | `pr:premerge` exige `qa:coreops` para alteraÃƒÂ§ÃƒÂµes `orders_ops`, mas nÃƒÂ£o o invoca; o QA atual escreve pedidos e depende de checkout/webhook/persistÃƒÂªncia. | NÃƒÂ£o hÃƒÂ¡ slice executÃƒÂ¡vel independente dos domÃƒÂ­nios adiados. Manter gate fail-closed; orders_ops nÃƒÂ£o estÃƒÂ¡ validado atÃƒÂ© a fase final com DB de QA isolado e cenÃƒÂ¡rios de domÃƒÂ­nio separados. |
| P2 Ã¢â‚¬â€ fronteira da PDP | `app/product/[id]/page.tsx` delega consulta, contexto de campanha e recomendaÃƒÂ§ÃƒÂµes a `lib/product-page-query.ts`; modelo/JSON-LD ficam em `lib/product-page-data.ts`. | ExtraÃƒÂ§ÃƒÂ£o concluÃƒÂ­da; lint e typecheck passaram; fluxo nÃƒÂ£o foi executado. |
| P2 Ã¢â‚¬â€ conteÃƒÂºdo pÃƒÂºblico de privacidade | NÃƒÂ£o foi localizada rota/pÃƒÂ¡gina com aviso de privacidade; o antigo link do rodapÃƒÂ© apontava para polÃƒÂ­ticas operacionais. | Link impreciso removido; conteÃƒÂºdo aprovado ainda precisa ser definido/publicado. |
| P2 Ã¢â‚¬â€ aceite de termos sem texto consultÃƒÂ¡vel | Cadastro e aceite autenticado de artista registram termos/versÃƒÂµes definidos por papel, mas nÃƒÂ£o apresentam ao usuÃƒÂ¡rio o texto e a versÃƒÂ£o correspondente. | Preparar publicaÃƒÂ§ÃƒÂ£o vinculada a conteÃƒÂºdo e versÃƒÂ£o aprovados; nÃƒÂ£o criar texto legal por inferÃƒÂªncia. |
| P2 Ã¢â‚¬â€ metadados pÃƒÂºblicos e utilitÃƒÂ¡rios | PÃƒÂ¡ginas pÃƒÂºblicas herdavam tÃƒÂ­tulo/descriÃƒÂ§ÃƒÂ£o/OG genÃƒÂ©ricos; login/cadastro estavam listados no sitemap. | Metadados especÃƒÂ­ficos/canÃƒÂ´nicos adicionados ÃƒÂ s pÃƒÂ¡ginas pÃƒÂºblicas; login/cadastro receberam noindex e saÃƒÂ­ram do sitemap. `lastModified` sem evidÃƒÂªncia e regra robots sem rota foram removidos. |
| P3 Ã¢â‚¬â€ alinhamento do toolchain | O runtime Next estÃƒÂ¡ em 15.5.19; eslint-config-next estÃƒÂ¡ em 16.0.8 e a config atual usa flat config. | Sem incompatibilidade de peers ou falha local confirmada. Alinhar exige migraÃƒÂ§ÃƒÂ£o explÃƒÂ­cita da configuraÃƒÂ§ÃƒÂ£o ESLint ou upgrade separado do framework; manter como dÃƒÂ­vida de manutenÃƒÂ§ÃƒÂ£o revisÃƒÂ¡vel. |
| P1 Ã¢â‚¬â€ runtime das Actions | O workflow usa runtime Node24 para o job e Actions JavaScript fixadas a releases atuais verificadas, ambas com `runs.using: node24`. | Pins SHA completos em checkout v7.0.1 e setup-node v7.1.0; metadados oficiais confirmam runtime Node24. Runner remoto nÃƒÂ£o executado. |
| P2 Ã¢â‚¬â€ capacidades de loja | Ordenacao nao implementada; facetas sem taxonomia foram removidas. | Backlog funcional; nao prometer ordenacao/segmentos inexistentes. |
| P2 Ã¢â‚¬â€ aviso de reposicao | Nao existe inscricao funcional confirmada. | Feature explicitamente indisponivel ate definir produto e integracao persistente; mensagem falsa removida. |
| P2 Ã¢â‚¬â€ suporte | Retry de carga adicionado. | Sem QA funcional de sucesso/falha de API ou sessao expirada. |
| P2 Ã¢â‚¬â€ tecnologia assistiva | Mudancas ARIA e labels feitas em componentes auditados. | Sem leitor de tela, navegacao completa por teclado ou validacao visual apos alteracoes. |

## Itens reservados para a ultima fase Ã¢â‚¬â€ sem implementacao/QA

### Pagamentos e fluxos financeiros

- Consumidor de outbox `PaymentApproved` e efeitos downstream; consumidor nao implementado segundo a revisao anterior.
- QA de gateways, webhooks, checkout transacional e cutover real.
- `qa:catalog` usado por runners go-live/payment-adjacent, ate revisao conjunta dessa trilha.
- Elevacao/aprovacao de privilegios ligados a refunds/payouts: acao desconhecida classificada como low, autoaprovacao low e possivel autoaprovacao pelo solicitante.

### Banco, persistencia e infraestrutura associada

- Contradicao documental sobre persistencia de Campaign/referral versus stores MySQL.
- Aplicacao automatica de schema/migrations durante runtime em `getMysqlPool`.
- Stores locais de elevacao, audit log, decisao, alertas e despacho de fornecedor; durabilidade multi-instancia desconhecida.
- `docker-compose.yml`: revisar credenciais previsiveis e bind das portas MySQL/Adminer; nao iniciar servicos nesta fase.
- Revogacao individual de sessao/logout: token stateless pode permanecer valido ate expirar; requer persistencia.

## Validacao executada

- `npm run check` (ESLint + TypeScript): PASS apos as mudancas de cadastro, Google Analytics e segredo de sessao.
- `git diff --check`: PASS; Git emitiu avisos de normalizacao CRLF/LF em arquivos editados.
- Inspecao do workflow e handlers foi estatica. QA funcional, suites de dominio, build, ambiente publicado e tecnologia assistiva: NAO EXECUTADOS.
- `.env` local foi ignorado e nao foi lido; so `.env.example` foi observado como rastreado em inspecao anterior.
- `npm ls next eslint-config-next cross-env --depth=0`: Next 15.5.19 e eslint-config-next 16.0.8; cross-env nao esta instalado como dependencia direta.

## Proximas ondas

1. Revisar matriz de API por dominio para confirmar autenticacao, autorizacao, propriedade de recurso, validacao de entrada e respostas de erro sem executar mutacoes.
2. Corrigir findings independentes de pagamentos/banco com evidencias e validacoes proporcionais.
3. Verificar headers, protecao de login, secrets e deploy quando houver acesso ao ambiente de hospedagem.
4. Fase final separada: reconciliar e atuar em pagamentos, banco, persistencia e infraestrutura associada.
## Onda Ã¢â‚¬â€ triagem de autorizacao API

- Revisao estatica amostral de rotas de `tickets`, `campaigns`, `catalog-items`, `artworks` e `affiliate` contra `lib/access-control.ts`, `lib/campaign-access.ts` e a matriz de papeis.
- Na amostra, leitura/escrita de ticket verifica usuario dono ou papel de suporte; transicoes/modificacao de campanha verificam papel e, para membros, propriedade; catalogo e revisao de artes usam guards de papel; ativar/pausar link afiliado verifica ownerId. Nao foi demonstrado bypass nesta amostra.
- Limite: nao e cobertura completa de todas as rotas/estados nem teste dinamico. Rotas de comissoes/payouts sao financeiras e foram retiradas desta fase; nao foram avaliadas.
## Onda Ã¢â‚¬â€ serializacao JSON-LD

- **Achado:** `ProductPageView`, `HomePage` e a pagina de categoria inseriam `JSON.stringify(jsonLd)` diretamente em elementos `<script type="application/ld+json">`. Como o parser HTML reconhece `</script>` mesmo em script de dados, texto de produto/categoria poderia encerrar o bloco e injetar markup/script se controlado por conteudo.
- **Correcao:** criado `lib/serialize-json-ld.ts`; os tres renderizadores agora escapam `<` como `\u003c` na serializacao. O Analytics ja tinha protecao equivalente e URL codificada.
- **Evidencia de cobertura:** busca global nao encontrou outros `JSON.stringify(jsonLd)` inline; `dangerouslySetInnerHTML` restante e somente Analytics, cuja interpolacao foi endurecida anteriormente.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Onda Ã¢â‚¬â€ redirecionamento de links de afiliado

- **Achado confirmado:** `POST /api/affiliate/links` aceitava `targetPath` se apenas comecasse por `/`; `//host-externo` satisfaz esse teste, e `app/af/[slug]/route.ts` passava o valor a `new URL(targetPath, origin)`, que pode produzir redirect cross-origin.
- **Correcao:** `lib/internal-path.ts` valida caminhos iniciados por uma barra unica, rejeita barras invertidas e exige origem igual a sentinel local. A API aplica na criacao; `/af/[slug]` aplica novamente em runtime para links preexistentes e redireciona para `/shop`, limpando cookie se o destino nao passar.
- **Escopo:** sem alteracao de schema ou store; comportamento de leitura/registro persistido nao foi explorado. Afiliados aqui se referem somente ao redirecionamento de marketing; comissoes e payouts continuam excluidos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Onda Ã¢â‚¬â€ headers HTTP basicos

- `next.config.ts` declara `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN` e `Permissions-Policy` desabilitando camera/microfone/geolocalizacao. A condicao do HSTS foi reconciliada em onda posterior para production-like.
- **Limites:** nao havia declaracao equivalente no checkout, mas headers de proxy/hosting continuam UNKNOWN. CSP nao foi adicionado: precisa compatibilizar scripts inline do Next/Analytics e ser validado no runtime antes de aplicar uma politica bloqueante.
- `npm run check` PASS; `git diff --check` PASS com avisos CRLF/LF. Headers efetivamente servidos nao foram conferidos via build/deploy.
## Onda Ã¢â‚¬â€ integracao de producao Dimona

- Inspecao estatica encontrou o cliente HTTP nao financeiro `lib/dimona-client.ts`. O destino vem de `DIMONA_API_BASE_URL` (configuracao de servidor), nao de input de request; nao ha evidencia de SSRF controlado por usuario. Requisicoes nao tinham timeout.
- **Correcao:** timeout de 15 segundos; falhas de rede/timeout retornam status 0 e mensagem generica para o fluxo existente marcar como falha controlada. Chave ausente continua sendo erro de configuracao explicito.
- **Pendente na fase de persistencia/privacidade:** despacho registra payload da ordem em integration log; payload inclui nome/endereco. Revisar minimizacao/retencao/acesso quando stores forem auditados na fase de banco/persistencia. Conectores financeiros foram excluidos da pesquisa e continuam adiados.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Gate de qualidade documental

- Revalidei o registro e as instrucoes: nenhum `AGENTS.md` versionado/presente foi localizado no checkout; governanca aplicavel veio das instrucoes fornecidas pelo usuario.
- `node scripts/check-utf8.mjs`: PASS, 574 arquivos textuais examinados. `git diff --check`: PASS com avisos informativos CRLF/LF.
- Gates foram relidos contra `.github/workflows/quality-and-smoke.yml`; QA de dominio continua nao executado. Nenhuma alteracao de pagamento ou arquivo de schema/migration foi feita nesta onda.
## Achado Ã¢â‚¬â€ mojibake em documentacao preexistente

- `node scripts/check-utf8.mjs` confirmou UTF-8 valido em 574 arquivos, mas inspeÃƒÂ§ÃƒÂ£o de caracteres encontrou mojibake textual (`ÃƒÆ’...`) em documentos existentes: `docs/API_CONTRACTS.md` (~375 ocorrencias), `docs/CHANGELOG_GOVERNANCE.md` (~158), arquivo de historico de execucao e alguns documentos de plano/DoD.
- UTF-8 valido nao garante texto semanticamente legivel. A contagem foi feita sobre o estado atual; secao existente e extensa e antecede as mudancas recentes nesta onda.
- Nao fiz conversao em massa: cada trecho normativo precisa ser reconciliado com o codigo e historico antes da recuperacao para nao transformar bytes ambiguos em conteudo incorreto. Incluir na fase de saneamento documental apos estabilizar a evidencia de implementacao.
## Onda Ã¢â‚¬â€ validacao local de foto de perfil

- A selecao/drop local aceitava qualquer `image/*`, sem tamanho maximo; a imagem e mantida como URL blob em memoria e nao e enviada ao servidor.
- **Correcao:** agora aceita PNG/JPEG/WebP ate 5 MB; formato/tamanho invalidos geram erro anunciado por `role=alert`. O input e limpo apos selecao para permitir escolher o mesmo arquivo novamente.
- Sem upload, API ou persistencia introduzidos. `npm run check` PASS; `git diff --check` PASS com avisos CRLF/LF. Sem validacao visual/funcional.
## Onda Ã¢â‚¬â€ politica minima de senha no login

- Cadastro e tela de registro ja exigiam minimo de 6 caracteres; handler de login aceitava 4, criando divergencia de validacao e resposta `401` para credencial curta impossivel de cadastrar pelo fluxo normal.
- Alinhados `app/api/auth/login/route.ts` e `app/login/page.tsx` ao minimo de 6 e atualizado o contrato na secao do login em `docs/API_CONTRACTS.md`.
- `npm run check` PASS; `git diff --check` PASS. Sem teste funcional de login.

## Onda Ã¢â‚¬â€ reconciliacao do mapa de rotas e filtros editoriais

- `docs/ROUTES.md` documenta namespaces canonicos, homes por papel, aliases e superficies publicas de atribuicao; nao e um inventario exaustivo de cada pagina nem de cada endpoint. A arvore `app/` contem paginas publicas/editoriais e rotas API adicionais, entao ausencia de uma rota individual nesse mapa nao demonstra que ela esteja ausente ou fora do lugar.
- Os links da navegacao para `Linha autoral`, `Campanhas`, `Fardamento` e `Acessorios` enviam `segment=Customizada` ou `category=...`; `app/shop/page.tsx` valida esses parametros e inicializa os filtros, e `ShopPageView` aplica os filtros aos produtos publicados. O requisito funcional de entrada filtrada esta atendido no codigo.
- **Correcao:** categoria e segmento agora sao lidos da query string; ao interagir, a loja atualiza o historico via `pushState`, preserva `campaignId` e outros parametros e remove somente filtros limpos. Voltar/avancar restaura o recorte porque a URL e a fonte do estado.
- **Achado corrigido:** o CTA `Ver mais produtos` nao tinha acao, e a consulta retorna todos os itens sem paginacao. O CTA foi removido; ordenacao tambem segue indisponivel e seu controle inerte ja foi removido nesta trilha. Paginar/ordenar exige decisao de produto e implementacao real antes de voltar a prometer essas funcoes.
- Validacao estatica: `npm run check` (ESLint + TypeScript) PASS; `git diff --check` PASS, com avisos informativos CRLF/LF. A alteracao funcional limita-se a `components/shop/ShopPageView.tsx`; nao modifica consulta, modelo, banco ou pagamentos.

## Onda Ã¢â‚¬â€ autorizacao do aceite de termos

- **Achado confirmado:** `POST /api/terms/accept` aceitava `entityType`, `termType` e `termVersion` arbitrarios do cliente depois de verificar somente que o `userId`/`entityId` eram iguais ao ator. Um ator autenticado podia registrar, por exemplo, aceite de termos de artista sob papel de cliente, ou gravar uma versao antiga.
- **Correcao:** o handler agora mapeia o papel ativo (`customer`, `community_manager`, `artist`) para entidade/tipo de termo e resolve a versao atual via `normalizeTermVersion`; demais papeis recebem `403 forbidden_role_context`. O cliente envia `{}`. `docs/API_CONTRACTS.md` foi reconciliado.
- O schema/store nao foi alterado; so os dados aceitos por esse endpoint passaram a ser derivados do contexto autenticado. Mapeamento foi confrontado com `lib/registration-flow.ts` e com o chamador em `app/artist/portfolio/page.tsx`.
- `npm run check` (ESLint + TypeScript): PASS; sem teste de aceite, persistencia ou comportamento legal em runtime.

## Onda Ã¢â‚¬â€ preservacao de catalogo existente no bootstrap

- **Achado confirmado:** `POST /api/catalog-items/bootstrap` usava `overwriteExisting: true`, regravando os seis IDs seed; depois buscava e aprovava a revisao pendente de `priceTable`. Uma acao de preparar seeds podia portanto substituir conteudo/preco existente e eliminar a revisao humana pendente.
- **Correcao:** o handler agora consulta cada ID primeiro e preserva itens existentes, sem alterar artwork (o helper tambem e insert-only), criar/aprovar revisao, mudar status ou publicar. Somente IDs ausentes passam pelo bootstrap. O evento de auditoria marca `partial` se nem todos os resultados estao publicados. Ambientes publicos de producao/homologacao recebem `404`; modo `next start` de QA e permitido apenas com sinal de banco QA e artefato Next isolado.
- `docs/API_CONTRACTS.md` foi alinhado. Nenhum schema foi alterado; revisao estatica da rota, `getCatalogItem`/`createCatalogItem`, `upsertApprovedArtwork` e runner QA confirmou os caminhos. `npm run check` (ESLint + TypeScript): PASS; testes de ciclo do catalogo nao executados.

## Onda Ã¢â‚¬â€ consistencia de seguranca por ambiente da sessao

- **Achado confirmado:** verificacao do segredo da sessao e ativacao RBAC usam `isProductionLikeEnvironment()`, que reconhece `APP_ENV`/marcadores de deploy e URL HTTPS publica. Cookies `Secure`, escopo `AUTH_ADMIN_FULL_SCOPE` e bloqueio de troca de papel usavam somente `NODE_ENV === 'production'`; esses controles podiam divergir em homologacao configurada por outro marcador.
- **Correcao:** cookies de login/cadastro/logout/troca usam o mesmo criterio production-like; escopo amplo e troca de papel sao bloqueados por esse criterio. Contratos de API e politica de elevacao foram reconciliados com o comportamento.
- **Area financeira reservada:** `lib/secret-crypto.ts` ainda condiciona segredo de credenciais a `NODE_ENV` apenas, mas seus consumidores encontrados pertencem a `lib/payment-connector-store.ts`. Revisar junto da fase final de pagamentos; nao foi alterado.
- `npm run check` (ESLint + TypeScript): PASS; `git diff --check`: PASS com avisos CRLF/LF; busca confirmou que os handlers auth nao mantem `secure: NODE_ENV` nem a policy de escopo/troca compara `NODE_ENV` diretamente. Deploy/homologacao nao acessados; nenhum teste de cookie/RBAC executado.

## Onda Ã¢â‚¬â€ HSTS alinhado ao ambiente de seguranca

- **Achado confirmado:** os outros headers HTTP eram enviados globalmente, mas HSTS era condicionado apenas a `NODE_ENV=production`. A mesma classificacao de staging/homologacao/URL HTTPS publica que ja habilita segredo, RBAC e cookie seguro podia nao receber HSTS.
- **Correcao:** criada a funcao pura `lib/runtime-environment.ts` como fonte compartilhada; `lib/mysql-runtime.ts` reexporta o helper existente e `next.config.ts` usa a mesma classificacao para HSTS. Nenhuma inicializacao ou operacao de banco foi introduzida no carregamento da configuracao.
- CSP continua pendente ate validar scripts inline e o header efetivamente servido no hosting.
- `npm run check` (ESLint + TypeScript): PASS; `git diff --check`: PASS com avisos CRLF/LF. Build do Next, cabecalhos efetivamente servidos e configuracao do hosting nao foram verificados.

## Onda Ã¢â‚¬â€ taxonomia de catalogo validada na API

- **Achado confirmado:** `POST /api/catalog-items` validava `segment` em runtime, mas nao validava `category`; portanto qualquer string poderia entrar no catalogo mesmo que `CatalogItemRecord` e os filtros da loja so reconhecam quatro categorias.
- **Correcao:** criada `lib/catalog-taxonomy.ts` como fonte compartilhada de categorias/segmentos; store e tipos da loja consomem os tipos, e a API rejeita valores de categoria/segmento fora do conjunto. Contrato da API atualizado. Categorias validas e payloads existentes mantem a mesma semantica.
- `npm run check` (ESLint + TypeScript): PASS; `git diff --check`: PASS com avisos CRLF/LF. Sem QA de API/store, operacao de persistencia ou alteracao de schema.

## Onda Ã¢â‚¬â€ revisao de ativos editoriais

- Revisao estatica dos uploads/paths: `sourceAsset` de artwork nao era exibido na fila; os ativos do catalogo chegam a `next/image`, cujas origens remotas sao limitadas em `next.config.ts` a `picsum.photos`. Nao foi demonstrado bypass de URL/executavel nesta amostra; a lacuna da fila foi corrigida posteriormente nesta trilha.
- Removida uma verificacao duplicada e inalcanÃƒÂ§avel de `isProductMockupPlaceholder` em `parseProductArtworkParts`; a mesma validacao ja ocorre na primeira linha da funcao.
- `npm run check` (ESLint + TypeScript): PASS; nenhuma requisicao remota, upload ou mutacao de store executada. Deploy nao inspecionado.

## Onda Ã¢â‚¬â€ controles inertes na operacao e no carrinho

- **Fila de producao:** campo rotulado como busca visual nao filtrava; o botao de filtro tambem nao tinha acao. A busca agora filtra a lista em memoria por ID do job, pedido e status; removido o filtro sem comportamento definido. Nenhuma consulta ou persistencia foi modificada.
- **Hub administrativo:** sino de notificacoes nao tinha handler nem destino; removido ate existir fluxo de notificacoes implementado.
- **Carrinho:** recomendacoes eram dois `BRAND_PRODUCT_SEEDS` fixos, com preco/imagem locais e botao `+` sem handler. Esse objeto nao fornecia variante/atributos suficientes para adicionar uma linha valida ao carrinho e nao demonstrava que os itens estavam publicados. Secao removida; reintroduzir somente conectada ao catalogo publicado e com selecao de variante coerente. Nenhuma logica de total, checkout ou pagamento foi alterada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Decisoes de produto inferidas das respostas do usuario

- **Links editoriais da loja:** estrategia escolhida e manter entradas funcionais com filtros aplicados via URL para Linha autoral, Campanhas, Fardamento e Acessorios. O codigo atual valida e consome esses filtros, com historico navegavel. Campanhas pode preservar o `campaignId` como contexto.
- **Edicao de email da conta:** caminho adotado: perfil nao altera identidade de login; `PATCH /api/auth/registration/me` exige email igual ao da sessao e a interface autenticada torna o campo somente leitura. A troca efetiva de login fica para fluxo separado com verificacao e atualizacao consistente da identidade; persiste como backlog da fase de autenticacao/persistencia. Nenhuma identidade/dado de usuario foi alterado nesta onda.

## Onda Ã¢â‚¬â€ identidade de login e privacidade do rascunho de cadastro

- **E-mail:** `PATCH /api/auth/registration/me` atualizava `registration.email` sem mudar a identidade autenticada. Agora exige igualdade normalizada com `session.userEmail` e responde `409 email_change_requires_verification` se houver tentativa de troca. Na interface autenticada o campo e somente leitura, usa o e-mail da sessao e explica que a troca requer verificacao separada. O fluxo de troca de identidade segue pendente para fase de autenticacao/persistencia; cadastro de conta nova permanece com e-mail editavel.
- **Rascunho local:** a tela persistia `draft` completo em `localStorage`; `withoutPassword` removia senha, mas preservava CPF, CNPJ, telefone, WhatsApp, nomes e e-mails. Agora persiste apenas etapa/persona; ao encontrar o formato legado, apaga a chave e descarta os campos pessoais. Isso reduz recuperacao automatica do formulario apos reload, preservando minimizacao local de dados. A persistencia server-side/retencao continua desconhecida e fica reservada a fase de banco.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Itens explicitamente adiados Ã¢â‚¬â€ integridade de persistencia/checkout

- `CartContext` restaura do `localStorage` linhas com `price`, `basePrice`, regras progressivas, campanha, organizacao e quantidade fornecidos pelo navegador. A interface recalcula totais localmente, o que nao prova preco/autorizacao/quantidade de servidor. Verificar o contrato de criacao de pedido e reprecificacao autoritativa em conjunto com checkout, pagamentos e persistencia na fase final; nenhuma operacao financeira foi alterada.
- `PATCH /api/auth/registration/me` grava cadastro antes de registrar aceite de termos e append de auditoria. Falha parcial/transacao, idempotencia e durabilidade dependem do store; revisar com banco/persistencia, sem migracao ou operacao de banco nesta fase.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Achado Ã¢â‚¬â€ busca global do hub sem contrato funcional

- O campo `Buscar pedido, cliente, ticket, payout...` no hub administrativo nao tinha estado, handler, consulta ou navegacao; era apenas decorativo. Removido para nao anunciar uma capacidade inexistente. Busca unificada permanece como backlog de produto/arquitetura, pois precisa definir papeis, fontes e autorizacao por dominio antes de ser conectada. Nenhum endpoint de pagamento foi tocado.
- Validacao estatica: `npm run check` (ESLint + TypeScript) PASS; sem validacao visual/runtime.

## Onda Ã¢â‚¬â€ breadcrumbs sem destino

- **Achado confirmado:** `Breadcrumbs` usava `href="#"` quando um item ancestral nao fornecia rota. A pagina publica de campanha passa `Campanhas` sem `href`, entao o breadcrumb parecia navegavel mas apenas saltava ao topo.
- **Correcao:** itens ancestrais com `href` continuam links; sem destino agora sao texto sem semantica de link. A pagina de campanha nao tem listagem publica de campanhas que possa ser usada como destino, entao nao inventei uma rota.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ acessibilidade de controles operacionais

- Inputs de transportadora/rastreio na fila de producao e filtros/motivo de acao na fila administrativa nao tinham nome acessivel explicito (dependiam do placeholder) e o modal de acao nao declarava papel de dialogo. Adicionados nomes/contexto sem alterar os handlers ou regras de permissao.
- A exportacao CSV administrativa abria aba externa sem `noopener,noreferrer`; agora separa o contexto da janela chamadora. Os exports de payouts continuam fora do escopo e devem ser revisados na fase financeira.
- Revisao independente encontrou que declarar dialogo modal sem foco preso seria incorreto; a justificativa precisava de estado invalido/descricao associada, a busca precisava anunciar atualizacao positiva e decisao de impacto precisava de regiao live. Corrigidos nesta iteracao: `useFocusTrap` existente foca a primeira acao, prende Tab, fecha Escape e restaura foco; erro de justificativa e associado/focado; busca tem regiao persistente anunciando contagem; feedback de impacto usa `alert/status` e justificativa vazia e marcada/focada sem um segundo alerta global.
- `npm run check` (ESLint + TypeScript) PASS; `git diff --check` PASS, com avisos informativos CRLF/LF. Sem validacao com leitor de tela/browser.

## Onda Ã¢â‚¬â€ protecao da exportacao CSV de cadastros

- Revisao do endpoint confirmou consulta por `getActorFromRequest`, permissao `canReadRegistrationQueue` quando RBAC esta ativo, limite de ate 2000 linhas e `Cache-Control: no-store`. O export inclui campos controlados/derivados de nomes, e-mail e motivos de operacao.
- **Achado confirmado:** o escaping de aspas CSV preservava valores iniciados por `=`, `+`, `-` ou `@`, permitindo que clientes de planilha interpretassem conteudo controlado como formula.
- **Correcao:** `toCsvCell` prefixa TAB dentro de celulas CSV que comecam (apos whitespace Unicode, controles ou BOM) com `=`, `+`, `-`, `@` ou variantes full-width; o escaping de aspas continua aplicado. A [OWASP descreve](https://community.owasp.org/attacks/CSV_Injection) TAB inicial dentro da celula citada como mitigacao observada no Excel, mas avisa que o TAB permanece no dado subjacente e nao ha estrategia universal. A tela oferece download manual e nao foi encontrado consumidor/importador do CSV; aceitamos alterar a representacao exportada de valores com esses prefixos para proteger abertura em planilha. Dados-fonte nao sao mutados. Revisao independente confirmou escaping de delimitadores e apontou os limites agora registrados.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Reconciliacao documental guiada por codigo

- Reconfirmei `docs/ROUTES.md` contra `app/c/[campaignId]/page.tsx` e `app/c/[campaignId]/shop/route.ts`: a documentacao atual distingue pagina publica da rota redirect.
- `docs/ROUTE_DEFINITION_OF_DONE.md` deixa o criterio arquitetural da PDP sem marcar como concluido; o codigo realmente ainda concentra busca/contexto/recomendacao em `app/product/[id]/page.tsx`.
- `docs/API_CONTRACTS.md` ja descreve respostas `401/403` de `/api/terms/accept` e `ok` de `/api/auth/session`. Corrigi o contrato de `GET/PATCH /api/auth/registration/me`: email so pode coincidir com a sessao; troca retorna `409 email_change_requires_verification`. Codigo confirmou estes comportamentos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ filtros editoriais consistentes no rodape

- Revisao independente de rotas confirmou que o Footer enviava `Autoral`, `Campanhas` e `Acessorios` para `/shop` sem filtro; Header/MobileMenu preservavam os recortes. `Fardamento` existia na taxonomia/menu, mas faltava no Footer.
- **Correcao:** o rodape agora liga CatÃƒÂ¡logo ao shop geral e usa `category=Autoral|Campanhas|Fardamento|AcessÃƒÂ³rios` nos atalhos de categoria. Os valores correspondem a `CATALOG_CATEGORIES` e sao consumidos pela URL/filtros da loja. Nenhuma rota ou taxonomia nova foi criada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Itens ativos identificados na auditoria de endpoints

- Throttling visivel nao foi encontrado em login/cadastro, mas WAF/CDN/proxy do hosting nao esta disponivel para inspeÃƒÂ§ÃƒÂ£o. Rate limiting em memoria nao e uma protecao adequada para deploy multi-instancia; manter UNKNOWN ate a infraestrutura ser verificada e entao escolher limitador compartilhado.
- Handlers de registro e catÃƒÂ¡logo merecem uma onda separada de limites de payload/strings/arrays e validacao numÃƒÂ©rica finita. Essa correÃƒÂ§ÃƒÂ£o pode ser feita no contrato API sem alterar schema/store, mas exige definir limites compatÃƒÂ­veis com os campos vÃƒÂ¡lidos antes da escrita.
- `x-forwarded-for` e usado como evidencia de IP em aceite de termos; confiabilidade depende da cadeia de proxy configurar/substituir o header. Registrar como dado de auditoria nao autoritativo ate verificar hosting; nao usar como decisao de autorizacao.

## Onda Ã¢â‚¬â€ cobertura automatizada visivel no CI

- **Achado historico (supersedido em 2026-10-30):** na revisao original, o workflow ainda nao chamava `test:agent-route`; a suite foi adicionada depois e hoje roda em PR e push para `main`. A limitacao de suites de API/fluxo continua: o workflow nao cobre mutacoes/RBAC de autenticacao, catalogo, campanhas e afiliados.
- **Achado historico (supersedido em 2026-10-30):** `impact-check.mjs` antes retornava PASS `no_critical_domain_impacted` sem exigir checks-base. Hoje, para qualquer diff nao vazio, exige `check` e `pr:gate`, informa `unmappedFiles` e retorna `static_baseline_only` quando nenhum dominio tem mapeamento; isso nao e cobertura funcional. O gate `orders_ops` ainda requer `qa:coreops`, que o workflow nao executa; manter esse dominio para a fase reservada.
- **Achado confirmado:** `EXECUTED_CHECKS` era uma lista estÃƒÂ¡tica comparada pelo gate, nÃƒÂ£o evidÃƒÂªncia de comando concluÃƒÂ­do. Corrigido no workflow: `scripts/gates/premerge.mjs` executa `check` e `pr:gate` em sequÃƒÂªncia e sÃƒÂ³ acrescenta cada nome depois de exit 0; entÃƒÂ£o invoca o gate de impacto sem declarar que ele prÃƒÂ³prio jÃƒÂ¡ terminou. Diversos wrappers QA usam sintaxe `set VAR=value&&` de `cmd.exe`, incompatÃƒÂ­vel com runner Ubuntu sem adaptaÃƒÂ§ÃƒÂ£o.
- **Achado independente:** o workflow tambÃƒÂ©m dispara em `push` para `main`, mas sÃƒÂ³ preparava diff/corpo de PR em `pull_request`; num push limpo, os gates locais concluÃƒÂ­am `no_changes_detected`. O premerge agora ÃƒÂ© explicitamente PR-only; alertas/build/smoke continuam tambÃƒÂ©m no push pÃƒÂ³s-merge. `CONTRIBUTING.md` foi alinhado a essa semÃƒÂ¢ntica.
- **Limite de escopo confirmado:** `qa:coreops` cria pedidos e invoca `/api/payments/checkout` e webhook `payment.approved`; nÃƒÂ£o executar nesta fase. PermanecerÃƒÂ¡ prÃƒÂ©-requisito de ordem/operaÃƒÂ§ÃƒÂµes fail-closed atÃƒÂ© existir teste de operaÃƒÂ§ÃƒÂµes isolado, sem pedido/pagamento/persistÃƒÂªncia, ou atÃƒÂ© a fase final autorizada.
- **Candidatos estÃƒÂ¡ticos lidos, ainda nÃƒÂ£o executados:** `qa:routes`, `qa:content`, `qa:content:governance`, `qa:product:guardrails`, `qa:brand:colors`, `qa:typography` e `qa:ux:journeys` sÃƒÂ£o Node diretos e sem mutaÃƒÂ§ÃƒÂ£o de dados nos arquivos inspecionados. `qa:blindspots` e `qa:role:journeys` nÃƒÂ£o foram classificados como seguros: o primeiro exige artefato/runbook financeiro e percorre rotas API; o segundo inclui jornada finance/payout. QA HTTP nÃƒÂ£o foi comprovado como isolado/read-only; runners podem limpar `.next`, escrever artefatos e iniciar app.
- **PrÃƒÂ³ximo passo:** revisar independentemente o orquestrador e ampliar a matriz de caminhos pÃƒÂºblicos/auth/loja aos gates apropriados; manter QA que cruza stores, DB, pedidos ou pagamentos bloqueado para a fase final. Nenhuma suÃƒÂ­te foi executada nesta revisÃƒÂ£o.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ runtime suportado no CI

- **Achado confirmado:** `quality-and-smoke.yml` fixava Node 20, cujo suporte oficial terminou em 24/03/2026; `package.json` permitia Node 20.0Ã¢â‚¬â€œ20.8 apesar das engines do ESLint/typescript-eslint exigirem 20.9+, e ambas as engines/CI divergiam da realidade suportada. Fontes primÃƒÂ¡rias: [ciclo oficial Node](https://nodejs.org/en/about/previous-releases) e [EOL Node](https://nodejs.org/en/about/eol); Next documenta mÃƒÂ­nimo Node 20.9 ([requisitos oficiais](https://nextjs.org/docs/pages/getting-started/installation)).
- **CorreÃƒÂ§ÃƒÂ£o:** CI e faixa `engines.node` do manifesto e lock foram alinhados para Node 24, linha LTS suportada e jÃƒÂ¡ usada localmente (`v24.18.0`). DependÃƒÂªncias e versÃƒÂ£o do framework nÃƒÂ£o foram atualizadas.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ runtime das GitHub Actions

- **Achado confirmado:** mudar `node-version` do projeto nÃƒÂ£o migra o runtime das prÃƒÂ³prias actions. Os SHAs fixados de checkout/setup-node v4.4.0 declaravam `runs.using: node20`; GitHub removeu Node20 das runners em 23/09/2026, entÃƒÂ£o checkout podia falhar antes do passo de setup do projeto. Fonte oficial: [aviso de remoÃƒÂ§ÃƒÂ£o de Node20](https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/).
- **CorreÃƒÂ§ÃƒÂ£o:** actions atualizadas para releases oficiais com SHA completo: checkout v7.0.1 (`3d3c42e5aac5ba805825da76410c181273ba90b1`) e setup-node v7.1.0 (`949feb2413d6458794dcd2491c4babbbce0c15c1`). Os metadados oficiais de ambas declaram `runs.using: node24` ([checkout release e action.yml](https://github.com/actions/checkout/tree/3d3c42e5aac5ba805825da76410c181273ba90b1), [setup-node release e action.yml](https://github.com/actions/setup-node/tree/949feb2413d6458794dcd2491c4babbbce0c15c1)).
- **Limite de credencial:** a persistÃƒÂªncia agora ÃƒÂ© temporÃƒÂ¡ria atÃƒÂ© concluir fetches do contexto de PR; o passo seguinte remove o arquivo de credencial do checkout antes de `npm ci` e de qualquer script do projeto. O token segue com `contents: read`; execuÃƒÂ§ÃƒÂ£o remota permanece sem validaÃƒÂ§ÃƒÂ£o.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ pinagem de GitHub Actions

- `quality-and-smoke.yml` dispara em `pull_request` e push de `main`, declara somente `contents: read` e nao usa `pull_request_target`. Mesmo assim, `actions/checkout@v4` e `actions/setup-node@v4` eram referencias mutaveis executadas no runner.
- **Correcao:** fixadas para SHAs completos verificados nas releases oficiais: checkout v4.4.0 (`11d5960a326750d5838078e36cf38b85af677262`) e setup-node v4.4.0 (`49933ea5288caeca8642d1e84afbd3f7d6820020`). Mantido Node 20, permissao e fluxo de fetch. Fontes: [release/commit checkout](https://github.com/actions/checkout/commit/11d5960a326750d5838078e36cf38b85af677262), [release/commit setup-node](https://github.com/actions/setup-node/commit/49933ea5288caeca8642d1e84afbd3f7d6820020).
- **Risco corrigido:** checkout v7 mantinha a credencial de leitura em arquivo `git-credentials-*.config` em `RUNNER_TEMP`, referenciado pelo Git config, durante `npm ci`, gates e build. O workflow agora mantÃƒÂ©m a credencial explicitamente atÃƒÂ© concluir os fetches do contexto PR e remove esses arquivos logo depois, antes de qualquer comando do projeto. O checkout post-step continua responsÃƒÂ¡vel por limpar referÃƒÂªncias Git restantes. O token segue com `contents: read`; nenhum segredo foi adicionado ao ambiente de scripts.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ busca global e acessibilidade da Central de Ajuda

- **Achado confirmado:** a busca filtrava perguntas em todas as categorias, mas a tela renderizava apenas o tÃƒÂ³pico ativo; resultados de outros tÃƒÂ³picos e buscas sem correspondÃƒÂªncia ficavam invisÃƒÂ­veis sem feedback.
- **CorreÃƒÂ§ÃƒÂ£o:** quando hÃƒÂ¡ consulta, a tela mostra resultados de todos os tÃƒÂ³picos com rÃƒÂ³tulo de categoria e estado explÃƒÂ­cito sem resultados. Selecionar tÃƒÂ³pico limpa a consulta e volta ao recorte do tÃƒÂ³pico.
- **Acessibilidade:** campo de busca nomeado, contagem/ausÃƒÂªncia de resultados anunciada; tÃƒÂ³pico ativo expÃƒÂµe `aria-pressed`; acordeÃƒÂµes expÃƒÂµem `aria-expanded` e a relaÃƒÂ§ÃƒÂ£o do painel quando aberto.
- **RevisÃƒÂ£o independente:** normalizaÃƒÂ§ÃƒÂ£o de consulta agora ignora espaÃƒÂ§os laterais e consulta apenas em branco preserva o tÃƒÂ³pico; o aviso de zero resultados ÃƒÂ© anunciado uma vez pelo `role=status` visÃƒÂ­vel, e resultados positivos tÃƒÂªm contagem em regiÃƒÂ£o live.
- **RevisÃƒÂ£o de regressÃƒÂ£o independente:** PASS estÃƒÂ¡tico para normalizaÃƒÂ§ÃƒÂ£o, anÃƒÂºncio ÃƒÂºnico, controles aria e sitemap. Nenhum teste/browser executado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ rotas pÃƒÂºblicas de categoria

- **Achado confirmado:** `/category/[slug]` convertia qualquer segmento desconhecido em tÃƒÂ­tulo/metadata e consultava o catÃƒÂ¡logo antes de mostrar estado vazio, como se a categoria existisse.
- **CorreÃƒÂ§ÃƒÂ£o:** a rota agora aceita somente os quatro slugs definidos (`autoral`, `campanhas`, `acessorios`, `fardamento`) e responde pelo fluxo padrÃƒÂ£o `notFound` para slug invÃƒÂ¡lido, antes de consultar itens publicados. A sitemap inclui a categoria `fardamento`; rÃƒÂ³tulos pÃƒÂºblicos resolvem para o nome canÃƒÂ´nico da taxonomia.
- **RevisÃƒÂ£o independente:** `app/sitemap.ts` ainda omitia `fardamento`, embora a rota o aceitasse e a home pudesse gerar esse link para produtos. O sitemap agora inclui o slug.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## PendÃƒÂªncias funcionais fora desta onda

- **DevoluÃƒÂ§ÃƒÂµes autenticadas:** a rota `app/account/returns/page.tsx` permanece em etapa fixa sem pedido selecionado, e nÃƒÂ£o existe entrada nessa navegaÃƒÂ§ÃƒÂ£o. O fluxo depende de contrato real com pedido e persistÃƒÂªncia; fica explicitamente para a fase final de banco/persistÃƒÂªncia.
- **Historical finding, superseded:** the route formerly derived an artist name from any slug and had no identity lookup. The user later decided that profiles require a verified source and unknown slugs return 404; current implementation is recorded below.
- **Sitemap de produtos dinÃƒÂ¢micos:** `app/sitemap.ts` inclui `/product/1`, mas a rota e os cards sÃƒÂ£o dinÃƒÂ¢micos. Confirmar geraÃƒÂ§ÃƒÂ£o para todos os itens publicados exige consultar a fonte pÃƒÂºblica canÃƒÂ´nica do catÃƒÂ¡logo; deixar essa reconciliaÃƒÂ§ÃƒÂ£o para a fase de fonte de dados/persistÃƒÂªncia, sem leitura ou mutaÃƒÂ§ÃƒÂ£o de stores agora.
- **Journal:** cartÃƒÂµes tÃƒÂªm metadados/excertos estÃƒÂ¡ticos sem leitura completa nem rota de artigo. Confirmar se Journal ÃƒÂ© pÃƒÂ¡gina editorial de excertos ou canal de leitura integral antes de criar rotas/conteÃƒÂºdo.

## Onda Ã¢â‚¬â€ autenticaÃƒÂ§ÃƒÂ£o e autorizaÃƒÂ§ÃƒÂ£o (revisÃƒÂ£o estÃƒÂ¡tica)

- **Controle positivo:** token de sessÃƒÂ£o usa HMAC e comparaÃƒÂ§ÃƒÂ£o constant-time; cookie de login ÃƒÂ© HttpOnly/SameSite=Lax e Secure em ambiente production-like; troca de active role fica limitada ÃƒÂ s roles assinadas. NÃƒÂ£o foi confirmado bypass dos endpoints examinados; APIs administrativas verificam autorizaÃƒÂ§ÃƒÂ£o server-side.
- **P2 Ã¢â‚¬â€ revogaÃƒÂ§ÃƒÂ£o de sessÃƒÂ£o:** token stateless dura atÃƒÂ© 7 dias e logout remove o cookie apenas no navegador atual. Um token copiado segue aceito atÃƒÂ© expirar. RevogaÃƒÂ§ÃƒÂ£o imediata exige mecanismo compartilhado/session store e fica adiada para a fase final de persistÃƒÂªncia/banco.
- **DecisÃƒÂ£o resolvida e implementaÃƒÂ§ÃƒÂ£o atualizada:** `incomplete` nÃƒÂ£o ÃƒÂ© bloqueio geral. Artwork e campaigns agora verificam campos/consentimento especÃƒÂ­ficos por aÃƒÂ§ÃƒÂ£o sem exigir `active`; a lista de aÃƒÂ§ÃƒÂµes ainda precisa ser ampliada conforme auditoria dos demais endpoints.
- **Riscos condicionais:** guards de namespace em algumas pÃƒÂ¡ginas sÃƒÂ£o client-side (nÃƒÂ£o substituem autorizaÃƒÂ§ÃƒÂ£o de API; nenhuma exposiÃƒÂ§ÃƒÂ£o SSR concreta foi encontrada); fallback por `x-actor-*` existe fora de production-like e depende da correta classificaÃƒÂ§ÃƒÂ£o de APP/DEPLOY/VERCEL env. Hosting/config efetiva nÃƒÂ£o inspecionada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ requisitos por aÃƒÂ§ÃƒÂ£o para cadastros

- **DecisÃƒÂ£o do usuÃƒÂ¡rio:** incomplete nÃƒÂ£o ÃƒÂ© bloqueio global. Manter sessÃƒÂ£o, leitura e correÃƒÂ§ÃƒÂ£o de perfil; exigir os campos e consentimentos pertinentes em cada aÃƒÂ§ÃƒÂ£o. blocked suspende mutaÃƒÂ§ÃƒÂµes; paused suspende seletivamente por domÃƒÂ­nio. A aplicaÃƒÂ§ÃƒÂ£o efetiva requer estado autoritativo por requisiÃƒÂ§ÃƒÂ£o e fica para a fase de persistÃƒÂªncia/banco; os domÃƒÂ­nios seletivos de paused ainda precisam ser definidos.
- **Achado confirmado:** o alias manifesto do formulÃƒÂ¡rio SOPRO nÃƒÂ£o preenchia bio da matriz. Corrigido o alias; payoutRecipient segue fora das validaÃƒÂ§ÃƒÂµes por aÃƒÂ§ÃƒÂ£o e permanece na fase final financeira.
- **CorreÃƒÂ§ÃƒÂ£o:** artwork agora exige campos por role e aceite vigente para artista e gestor comunitÃƒÂ¡rio; campanha exige campos de organizaÃƒÂ§ÃƒÂ£o/responsÃƒÂ¡vel e aceite vigente para gestor comunitÃƒÂ¡rio. A checagem ÃƒÂ© especÃƒÂ­fica ÃƒÂ  aÃƒÂ§ÃƒÂ£o e nÃƒÂ£o rejeita apenas pelo status incomplete; falha fechada com 503 se o registro/aceite nÃƒÂ£o puder ser lido. Administrador de plataforma mantÃƒÂ©m o fluxo administrativo.
- **Achado de seguranÃƒÂ§a:** promoÃƒÂ§ÃƒÂ£o administrativa para approved/active preenchia termsAccepted como true quando metadata era ausente. Removida a inferÃƒÂªncia: agora exige aceite versionado vigente para artista, gestor comunitÃƒÂ¡rio e cliente antes de avaliar completude.
- **Limites e pendÃƒÂªncias:** nÃƒÂ£o implementado o bloqueio de mutaÃƒÂ§ÃƒÂµes de contas blocked nem a polÃƒÂ­tica seletiva para paused, pois exigem leitura do status persistido em cada rota e podem tocar muitas APIs; a cobertura dessas mutaÃƒÂ§ÃƒÂµes serÃƒÂ¡ mapeada na fase de persistÃƒÂªncia. Propriedade/autorizaÃƒÂ§ÃƒÂ£o de organizationId em campanha continua sem regra de negÃƒÂ³cio confirmada. A aprovaÃƒÂ§ÃƒÂ£o de artista ainda avalia campos financeiros da matriz existente; mudanÃƒÂ§a dessa polÃƒÂ­tica fica para a fase financeira.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.


## Wave - additional API security review

- Independent read-only reviewers found no confirmed production authorization bypass in the audited catalog/artwork/campaign/affiliate, support/ticket, production/shipping, auth/session/admin slices.
- **Fixed, independent of database/schema work:** registration GET now projects only known form fields and expected primitive types; arbitrary client-supplied metadata and password keys are not returned.
- **Fixed consistency gap:** community_manager mutations that create or increase campaign activity (create, add product, submit) enforce current registration fields and versioned consent. Product removal and campaign close remain available to authorized owners for de-escalation even when consent is stale.
- **UNKNOWN / product decision:** campaign organizationId is not tied to a verified organization membership; owner scope is bound to createdBy. Define an authoritative membership rule before restricting the field.
- **Deferred:** blocked and paused enforcement needs authoritative registration-state reads across mutations; production/shipping multi-write consistency needs transaction/compensation/idempotency design. Ticket reply status now changes through the existing store adapters without schema changes; no database or payment runtime was accessed.
- **Conditional environment risk:** local/test access-control helpers are permissive when RBAC is inactive and actor headers can be enabled outside production-like detection. Verify deployed environment classification before calling it a production exposure; retain as a deployment-boundary audit item.

- **Decision implemented:** a customer reply to a resolved ticket reopens it to open; support replies to open tickets continue moving them to in_progress. Text length limits for ticket subject/message and shipment carrier/tracking still need API contract values before implementation.


## Wave - API contract reconciliation

- Corrected stale role descriptions for order status, shipment reads, and production job workspace routes to match the current handlers; added missing GET tickets collection and GET production jobs by order contracts.
- Corrected production job create/start/ship request, response, status, and error descriptions from current code. The create handler accepts production_operator, scoped supplier, and platform_admin, while the only UI consumer found is an admin order screen and the old contract described backend automation/admin. Cross-check found role-scope guidance for production_operator/supplier and the API handler agree on current operational roles. Preserve those roles; record the UI affordance gap for enqueueing jobs outside the admin order screen. Automatic enqueue depends on the payment/outbox phase and stays deferred.
- Synchronized ticket reply contract with the approved rule: customer reply to resolved reopens to open.
- **Deferred, payment-adjacent contract cleanup:** API_CONTRACTS contains overlapping order cancellation sections; cancellation coordinates financial side effects. Reconcile that contract in the final payment/order phase.
- These contract edits describe current code behavior; they are not runtime verification. No API, database, payment, or browser execution occurred.

- **Historical scope question; superseded for item visibility:** see the later supplier projection review below. Current order list/detail projections filter line items by the supplier actor and hide aggregate status for mixed-supplier orders. Shipment visibility for mixed orders remains a separate fulfillment-scope question; do not change the shared access helper without checking its payment-status consumer in the reserved financial phase.


## Onda - credibilidade da loja e limites da fila administrativa

- **Corrigido:** removidas notas, quantidade de avaliacoes e depoimentos fixos apresentados como prova social real. Nao foi encontrada fonte de avaliacoes por produto; revisoes reais dependem de contrato de origem, vinculo ao produto, elegibilidade e moderacao.
- **Corrigido:** removido preco anterior fabricado por multiplicacao de 1,2 quando nao havia preco-base real; desconto so aparece quando existe reducao calculada sobre preco de origem.
- **Corrigido:** removido o botao de favorito sem persistencia. `/account/wishlist` ainda e placeholder; uma lista funcional depende de definir armazenamento e sincronizacao.
- **Corrigido:** falha ao carregar o cadastro do usuario autenticado agora aparece e oferece nova tentativa; a tela bloqueia salvamento ate obter resposta valida da API.
- **Corrigido:** a interface registra contato manual, sem afirmar envio de lembrete. A API emite `auth.registration.reminder_recorded`; metadados historicos `lastReminderAt/By` seguem exibidos como registro de contato.
- **Corrigido:** exportacao CSV de cadastro registra ator/papel, filtros e quantidade sem registrar PII; o endpoint ja aplicava RBAC e `no-store`.
- **Corrigido:** botao de exportacao agora solicita ate 1.200 registros filtrados; antes o limite pretendido era sobrescrito pelo limite de pagina (40).
- **Corrigido:** suporte pode acessar a fila apenas para clientes, escopo imposto tambem no GET/export e na acao de registrar contato. A lista projeta apenas metadados operacionais visiveis na tela; acoes de status permanecem exclusivas de `platform_admin`.
- **Corrigido:** navegacao admin filtra links por papel; fila de clientes e revisoes de impacto ficam acessiveis conforme as permissoes de rota. Links de notificacao so aparecem a papeis autorizados. Retornos de revisoes/cadastros apontam para home permitida.
- **Corrigido:** criacao de campanha rejeita campos textuais vazios, orcamento nao finito/negativo e datas inexistentes ou invertidas. Limites maximos de texto e regra de pertencimento de `organizationId` seguem sem definicao confirmada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
- **Pendente de produto:** confirmar se suporte deve operar somente a fila de clientes; o codigo da matriz e a interface existente sustentam esse recorte, aplicado com menor privilegio. Se a intencao for acesso a outros papeis, definir escopo e necessidade antes de ampliar a exposicao de PII.


## Onda - segunda revisao de fronteiras API, papeis e acessibilidade

- **Corrigido:** cartao de produto deixou um unico botao de adicionar fora do link, com nome acessivel; eliminada a acao duplicada que cancelava navegacao e produzia controles interativos aninhados.
- **Corrigido:** seletores de segmento agora comunicam estado selecionado; o controle de filtros informa expansao e associa o botao ao painel.
- **Achado a adiar para persistencia:** `GET /api/tickets` sem orderId materializa e devolve a fila completa, incluindo mensagens. Projetar paginacao e escopo na interface store/adapters antes de limitar a API; criterio: cada pagina possui limite maximo e o filtro de papel/cliente e preservado.
- **Achado a adiar para persistencia:** cadastro cria identidade, registro e aceite em etapas separadas. Planejar atomicidade/compensacao e recuperacao para falhas parciais; nenhum write foi alterado nesta onda.
- **Limites semanticos por campo/quantidade pendentes:** cadastro tem teto global 16 KiB e limites no envelope, mas `draft` so e validado como objeto JSON. Tickets exigem campos nao vazios e limitam o corpo total a 32 KiB (criacao) e 16 KiB (resposta), sem maximo proprio para assunto/mensagem. Artworks limitam corpo a 128 KiB (criacao) e 16 KiB (rejeicao), e `sourceAsset` a 2.048 caracteres; `theme`, `category`, tags, arrays de aplicabilidade e motivo de rejeicao nao tem limites individuais de tamanho/quantidade. Definir contratos antes de implementar valores, sem inventar limites nesta onda.
- **Dependencia externa desconhecida:** nao foi localizado rate limiting no login. Isso nao prova exposicao em producao; validar CDN/WAF/proxy e configuracao do hosting antes de escolher mecanismo.
- **Regra de negocio pendente:** `organizationId` de campanha ainda nao tem comprovacao de pertencimento ao gestor; nao restringir tenant sem fonte autoritativa e regra aprovada.
- **Adiar para fase final de pagamentos/escopo do pedido:** supplier pode ler status e shipment do pedido inteiro quando qualquer item corresponde ao seu id; producao exige um unico supplier distinto. A funcao de leitura e compartilhada com `GET /api/payments/status`; definir visibilidade agregada versus por item por consumidor, mantendo payment-status para a fase financeira.
- **Adiar para persistencia:** envio de producao encadeia mutacoes de job, pedido, shipment e comissao sem transacao/compensacao visivel. Projetar consistencia e idempotencia junto dos stores/adapters na fase de banco.
- **Controles positivos desta revisao:** ticket verifica titularidade no pedido e no reply; arte restringe consulta ao autor fora da curadoria; afiliado deriva ownerId do ator; criacao de job verifica papel/escopo/status.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.


## Onda - seguranca de runtime, navegacao admin e cobertura de entrega

- **Corrigido:** o fallback de ator via `x-actor-id`/`x-actor-role` exige agora opt-in explicito `ALLOW_HEADER_ACTOR_FALLBACK=true` e continua proibido em ambiente production-like. Antes, ambiente dev aceitava headers sem opt-in; `ALLOW=false` nao removia esse comportamento.
- **Compatibilidade de QA observada sem executar:** os runners `qa:campaign:impact` e `qa:crossrole:impact` usam dev e ja definem opt-in; runners `next start` sao production-like e recusam fallback mesmo com a variavel. Suites que dependem desses headers precisam de fixture de cookie ou runner isolado compativel; nao ajustar runners que atravessam persistencia/pagamento nesta fase.
- **Corrigido:** removido o link Configuracoes do shell admin, que levava todo papel operacional a `/account` e era redirecionado de volta por falta de pagina de configuracao autorizada.
- **Hardening pendente:** CSP nao esta configurado. Definir CSP exige inventario de origens/scripts/estilos do Next, analytics e imagens remotas, seguido de validacao em navegador; nao inserir politica as cegas.
- **Dependencia financeira/DB a manter para fase final:** `quality-and-smoke.yml` executa `alert:critical` tambem em PR, e esse alerta exige provider real + MySQL; nao alterar o gate financeiro durante a fase atual. O workflow remoto, secrets e branch protection nao foram consultados.
- **Lacuna de evidencias CI:** `impact-check.mjs` nao mapeia campaigns, artworks, affiliate, tickets e varias rotas de catalog/shop; gates atuais nao provam comportamento desses domÃƒÂ­nios. Mapear validacoes focadas depois de classificar suites seguras sem stores ou pagamento.
- **Risco de navegacao financeiro adiado:** `OpsAlertsPage` autoriza finance_admin mas volta a `/admin`, bloqueado para esse papel; essa area inclui payout-risk e aguarda a fase financeira.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - integracoes externas e jornadas operacionais

- **Dimona:** teste de conectividade restrito a `platform_admin`; resposta externa bruta deixou de ser devolvida ao cliente ou gravada no log de integraÃƒÂ§ÃƒÂ£o. A revisÃƒÂ£o encontrou timeout em criaÃƒÂ§ÃƒÂ£o de pedido com resultado ambÃƒÂ­guo e possibilidade de repetiÃƒÂ§ÃƒÂ£o; idempotÃƒÂªncia nÃƒÂ£o foi presumida e depende de contrato do fornecedor e persistÃƒÂªncia, ficando adiada.
- **PortfÃƒÂ³lio de artista:** removida a referÃƒÂªncia fictÃƒÂ­cia `qa://...` do formulÃƒÂ¡rio. A tela agora exige URL e informa que nÃƒÂ£o faz upload nem verifica o asset; validaÃƒÂ§ÃƒÂ£o real pela curadoria continua necessÃƒÂ¡ria. Upload, armazenamento e validaÃƒÂ§ÃƒÂ£o de asset exigem definir o contrato do produto.
- **DÃƒÂºvidas de produto:** removidos votos/contagens fixos reutilizados em todos os produtos. O bloco agora se identifica como editorial da equipe e esclarece que perguntas nÃƒÂ£o foram enviadas nem votadas por clientes.
- **AÃƒÂ§ÃƒÂµes e atualizaÃƒÂ§ÃƒÂ£o de lista:** suporte e portfÃƒÂ³lio agora distinguem sucesso da mutaÃƒÂ§ÃƒÂ£o de falha posterior ao recarregar a lista; a mensagem nÃƒÂ£o afirma que a aÃƒÂ§ÃƒÂ£o falhou quando o servidor jÃƒÂ¡ a aceitou.
- **Prazo de produÃƒÂ§ÃƒÂ£o:** cartÃƒÂµes da loja adicionam ao carrinho o prazo derivado do mesmo merchandising por produto usado pelo PDP; o fallback compartilhado ÃƒÂ© 7 dias. A central de ajuda orienta consultar o prazo exibido no produto e separa logÃƒÂ­stica.
- **Dashboards:** removidos cartÃƒÂµes que levavam ÃƒÂ  prÃƒÂ³pria pÃƒÂ¡gina de comunidade/produÃƒÂ§ÃƒÂ£o e o atalho de ocorrÃƒÂªncias que duplicava a lista de jobs.
- **PendÃƒÂªncias externas:** confirmar idempotÃƒÂªncia/retry de criaÃƒÂ§ÃƒÂ£o Dimona, polÃƒÂ­tica de retenÃƒÂ§ÃƒÂ£o e minimizaÃƒÂ§ÃƒÂ£o de dados de despacho, e contrato/necessidade de consulta de tracking e webhook. NÃƒÂ£o foi alterado schema nem executada chamada externa.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - continuidade de login, navegaÃƒÂ§ÃƒÂ£o global e escopo de API

- **Achado P2 confirmado Ã¢â‚¬â€ destino protegido perdido:** pÃƒÂ¡ginas `/account/*` redirecionavam sessÃƒÂ£o ausente ao login sem guardar o caminho original; apÃƒÂ³s login o usuÃƒÂ¡rio era enviado apenas ao dashboard do papel. O layout agora envia `returnTo` com caminho/query/hash e o login sÃƒÂ³ o aceita se for caminho interno dentro de `/account`; outros valores voltam ao destino canÃƒÂ´nico do papel. A validaÃƒÂ§ÃƒÂ£o usa `isSafeInternalPath`, evitando open redirect.
- **Achado P2 confirmado Ã¢â‚¬â€ Guia sem aÃƒÂ§ÃƒÂ£o em pÃƒÂ¡ginas sem Header:** BottomNav global tentava clicar em um elemento DOM que sÃƒÂ³ existia dentro de `Header`. O estado do `StyleGuideAssistant` foi elevado para um provider global compartilhado por Header e BottomNav; ambos acionam a mesma instÃƒÂ¢ncia sem busca imperativa no DOM.
- **SeguranÃƒÂ§a de runtime, revisÃƒÂ£o independente:** nenhum novo P0/P1 confirmado. Controles positivos incluem headers HTTP bÃƒÂ¡sicos, classificaÃƒÂ§ÃƒÂ£o compartilhada de runtime production-like, segredo de sessÃƒÂ£o obrigatÃƒÂ³rio nesses ambientes, assinatura/expiraÃƒÂ§ÃƒÂ£o HMAC e exigÃƒÂªncia de RBAC em rotas admin. CSP e rate limit seguem como dependÃƒÂªncias de configuraÃƒÂ§ÃƒÂ£o de hosting/CDN/WAF; limite de corpo efetivo tambÃƒÂ©m permanece UNKNOWN atÃƒÂ© validar a borda/runtime. Sem chamada externa ou verificaÃƒÂ§ÃƒÂ£o de deploy.
- **AutorizaÃƒÂ§ÃƒÂ£o de API, registro histÃ³rico superado:** a revisÃ£o daquele momento apontava acesso financeiro amplo em `GET /api/audit-logs` e indefiniÃ§Ã£o de escopo no Impact Review. A onda posterior de governanÃ§a (`417â€“426`) aplicou recortes por domÃ­nio e a comparaÃ§Ã£o atual confirmou: `platform_admin` recebe a coleÃ§Ã£o geral; `finance_admin` recebe somente Chargeback, Payment, PaymentConnector, Payout e Refund. Os filtros de query nÃ£o ampliam o conjunto permitido.
- **RevisÃƒÂ£o da jornada:** o botÃƒÂ£o de conta ainda deriva destino pelo papel e o layout de conta redireciona papÃƒÂ©is incompatÃƒÂ­veis. Nenhum teste dinÃƒÂ¢mico foi feito.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - escopo de governanca e minimizacao de dados por papel

- **Decisao do usuario:** restringir revisoes e logs por dominio. `platform_admin` ve todos os dominios; `finance_admin` ve registros financeiros; `curator` ve catalogo/campanhas; `support_agent` recebe somente dados comprovadamente necessarios ao atendimento.
- **Regra aplicada no servidor:** `lib/role-matrix/impact-review-scope.ts` centraliza dominios legiveis e valida em conjunto `entityType` + `domain`. Dados inconsistentes ficam ocultos para papeis especialistas; `platform_admin` conserva visao completa para diagnostico.
- **Fila e notificacoes:** `/api/admin/impact-reviews` e a rota de notificacoes aplicam o recorte antes de serializar/retornar; finance recebe `payout_finance`; curator recebe `supplier_catalog` e `campaign_growth`; suporte e negado enquanto nao existir feed vinculado a caso e minimizado. Acessos de leitura nao ampliam a decisao, que continua exclusiva de `platform_admin`.
- **Auditoria:** `/api/audit-logs` permite leitura completa a `platform_admin`; `finance_admin` recebe apenas `Chargeback`, `Payment`, `PaymentConnector`, `Payout` e `Refund`; filtros de query nao ampliam esse conjunto. Eventos `Order` ficam fora porque tambem registram producao/expedicao e exigem mapeamento de acao na fase final financeira.
- **Minimizacao em campanha:** a curadoria recebe contexto de campanha sem `budget` nem resumo/linhas de atribuicao. Para esse papel o handler nao chama `listCommunityCampaignRevenueByOwner`, evitando retornar ou reconciliar dados financeiros. Dono da campanha e `platform_admin` conservam a projeÃƒÂ§ÃƒÂ£o financeira ja existente.
- **Interface e rotas:** removido o atalho de Impact Reviews do painel de suporte; a rota protegida tambem deixa de autorizar `support_agent`. A interface distingue fila de curadoria/campanha e fila financeira. `ROLES_MATRIX`, `ROUTES` e `API_CONTRACTS` foram alinhados, incluindo respostas `401/403`.
- **Revisao independente:** nenhum bypass novo no patch. Revisor verificou filtro server-side na lista/notificacoes, negaÃƒÂ§ÃƒÂ£o de suporte em API/rota, projeÃƒÂ§ÃƒÂ£o financeira de campanha e auditoria de logs; apontou e confirmou correÃƒÂ§ÃƒÂµes das divergÃƒÂªncias documentais.
- **Seguranca de runtime:** nenhum novo defeito confirmado nesta rodada; CSP, rate limit e limites efetivos do hosting continuam UNKNOWN/dependentes da borda, registrados anteriormente.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - contratos de campanha versus handlers

- **Divergencia documental confirmada:** `API_CONTRACTS.md` omitia a listagem/detalhe de campanhas e GET/DELETE de produtos, nÃƒÂ£o descrevia as rotas de pausa/fechamento/cancelamento/rejeiÃƒÂ§ÃƒÂ£o e documentava aprovaÃƒÂ§ÃƒÂ£o somente por `platform_admin`; os handlers tambÃƒÂ©m permitem `curator` na moderaÃƒÂ§ÃƒÂ£o.
- **Corrigido na documentaÃƒÂ§ÃƒÂ£o:** contratos reconciliados com handlers para escopo e projeÃƒÂ§ÃƒÂ£o financeira, estados mutÃƒÂ¡veis, erros, auditoria e papÃƒÂ©is. Nenhum handler ou store foi alterado.
- **Candidato descartado apÃƒÂ³s revisÃƒÂ£o:** a auditoria de jornada sugeriu exigir consentimento atual para remover produto de campanha. O contrato jÃƒÂ¡ congela a exceÃƒÂ§ÃƒÂ£o para o dono remover produtos/fechar a campanha e reduzir atividade; documentaÃƒÂ§ÃƒÂ£o confirma esse comportamento. NÃƒÂ£o ÃƒÂ© defeito sob a regra aprovada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - nomes acessÃƒÂ­veis do formulÃƒÂ¡rio de portfÃƒÂ³lio

- **Achado P2 confirmado:** Tema, Categoria e Tags em `app/artist/portfolio/page.tsx` eram identificados apenas por placeholder, que nÃƒÂ£o oferece nome acessÃƒÂ­vel persistente aos campos.
- **Corrigido:** os trÃƒÂªs inputs receberam nomes acessÃƒÂ­veis explÃƒÂ­citos via `aria-label`, sem alterar campos ou comportamento de submissÃƒÂ£o.
- **ObservaÃƒÂ§ÃƒÂ£o de jornada:** o aceite de termos nÃƒÂ£o apresenta confirmaÃƒÂ§ÃƒÂ£o local explÃƒÂ­cita de sucesso; submissÃƒÂµes posteriores ainda verificam o aceite no servidor. Registrado como melhoria UX, sem classificar como falha funcional confirmada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - acessibilidade e destinos do conteÃƒÂºdo institucional

- **Achado P2 confirmado:** os disclosures de FAQ em `app/quem-somos/page.tsx` nÃƒÂ£o expunham estado expandido/recolhido. Corrigido com `aria-expanded`, `aria-controls`, painel identificado e botÃƒÂ£o explicitamente `type="button"`.
- **Achado P2 confirmado:** o rodapÃƒÂ© rotulava como privacidade um link para `/policies`, pÃƒÂ¡gina que contÃƒÂ©m apenas regras operacionais da loja. O link impreciso foi removido e o grupo renomeado para PolÃƒÂ­ticas da loja; nÃƒÂ£o foi criada polÃƒÂ­tica legal sem conteÃƒÂºdo aprovado.
- **Destinos corrigidos:** trocas/devoluÃƒÂ§ÃƒÂµes agora apontam para a seÃƒÂ§ÃƒÂ£o existente em `/policies#trocas-e-devolucoes`; medidas aponta ÃƒÂ  loja, onde a orientaÃƒÂ§ÃƒÂ£o ÃƒÂ© oferecida dentro dos produtos.
- **Pendente de conteÃƒÂºdo/aprovaÃƒÂ§ÃƒÂ£o:** nÃƒÂ£o foi localizada pÃƒÂ¡gina pÃƒÂºblica de privacidade/seguranÃƒÂ§a. Definir e publicar conteÃƒÂºdo aprovado, sem inventar texto legal, antes de restabelecer o acesso no rodapÃƒÂ©.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - revisÃƒÂ£o de jornadas, acessibilidade e fronteira da PDP

- **RevisÃƒÂ£o independente de seguranÃƒÂ§a:** nenhum bypass novo de sessÃƒÂ£o/RBAC confirmado na amostra nÃƒÂ£o financeira. Reconfirmada a fila sem paginaÃƒÂ§ÃƒÂ£o de tickets com mensagens expostas a suporte; permanece adiada, pois a correÃƒÂ§ÃƒÂ£o coerente depende da fronteira de escopo/paginaÃƒÂ§ÃƒÂ£o do store. Bloqueado/pausado, logout/revogaÃƒÂ§ÃƒÂ£o e rate limit permanecem adiados ou UNKNOWN conforme registros anteriores.
- **PortfÃƒÂ³lio de artista:** Tema, Categoria e Tags receberam `aria-label` especÃƒÂ­fico apÃƒÂ³s achado confirmado de campos acessÃƒÂ­veis apenas por placeholder.
- **Quem Somos:** acordeÃƒÂµes agora expÃƒÂµem `aria-expanded` e `aria-controls` com painel estÃƒÂ¡vel e `aria-hidden` quando recolhido.
- **RodapÃƒÂ©/polÃƒÂ­ticas:** removido link de privacidade que apontava para conteÃƒÂºdo operacional de trocas; seÃƒÂ§ÃƒÂ£o renomeada, trocas apontam para ÃƒÂ¢ncora existente e medidas levam ÃƒÂ  loja, onde o guia ÃƒÂ© exibido no produto.
- **ConteÃƒÂºdo faltante:** nÃƒÂ£o foi localizada polÃƒÂ­tica pÃƒÂºblica de privacidade/seguranÃƒÂ§a. Exige conteÃƒÂºdo aprovado; nÃƒÂ£o redigir conteÃƒÂºdo legal por inferÃƒÂªncia. Feedback de sucesso ao aceitar termos e falha isolada de consulta no dashboard do cliente ficaram como candidatos UX/resiliÃƒÂªncia, sem correÃƒÂ§ÃƒÂ£o sem diagnÃƒÂ³stico de produto adicional.
- **Arquitetura PDP:** consulta de item publicado, contexto de campanha (incluindo auditoria/redirect) e recomendaÃƒÂ§ÃƒÂµes foram movidos de `app/product/[id]/page.tsx` para `lib/product-page-query.ts`. Modelo, mapeamento e JSON-LD tambÃƒÂ©m foram realocados de `components/product/product-data.ts` para `lib/product-page-data.ts`, consumidos pela query e view. A rota ficou responsÃƒÂ¡vel por parÃƒÂ¢metros, metadata, not-found/redirect e composiÃƒÂ§ÃƒÂ£o da view; stores e contratos de dados nÃƒÂ£o foram alterados.
- **ResiliÃƒÂªncia do dashboard de conta:** consultas de pedidos e tickets agora usam resultados independentes. Falha em uma seÃƒÂ§ÃƒÂ£o ÃƒÂ© indicada localmente, preservando dados carregados pela outra; `401` continua sinalizando sessÃƒÂ£o expirada. Nenhum endpoint ou store foi alterado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - onboarding, discoverability e acessibilidade operacional

- **Curadoria de obras:** campo do motivo de rejeiÃƒÂ§ÃƒÂ£o recebeu nome acessÃƒÂ­vel contextualizado pelo tema da obra.
- **CatÃƒÂ¡logo administrativo:** filtros de status agora pertencem a grupo rotulado e expÃƒÂµem a seleÃƒÂ§ÃƒÂ£o atual em `aria-pressed`; os botÃƒÂµes sÃƒÂ£o explicitamente `type="button"`.
- **Aceite sem texto consultÃƒÂ¡vel:** revisÃƒÂ£o confirmou que cadastro e botÃƒÂ£o de aceite de artista registram termos/versÃƒÂµes derivados do papel, sem exibir conteÃƒÂºdo aprovado e versÃƒÂ£o aplicÃƒÂ¡vel. Ãƒâ€° necessÃƒÂ¡ria aprovaÃƒÂ§ÃƒÂ£o do conteÃƒÂºdo legal antes de corrigir a jornada; nenhuma redaÃƒÂ§ÃƒÂ£o legal foi criada.
- **Discoverability:** corrigidos metadados por intenÃƒÂ§ÃƒÂ£o/canonical para loja, journal, central de ajuda, quem somos, polÃƒÂ­ticas, trocas e campanhas pÃƒÂºblicas. A consulta da campanha ÃƒÂ© compartilhada com a renderizaÃƒÂ§ÃƒÂ£o via cache request-scoped para evitar leitura duplicada. `/login` e `/register` receberam `noindex` e foram retirados do sitemap.
- **Sitemap:** removido `lastModified` artificial gerado com a data/hora atual para todo URL; datas de alteraÃƒÂ§ÃƒÂ£o reais nÃƒÂ£o sÃƒÂ£o inferidas. Removida regra `Disallow: /private/` sem rota/asset correspondente.
- **Discoverability pending:** `/product/1` remains in the sitemap without route-level validation of existence/publication; confirming that depends on the catalog source and remains outside this phase. The prior artist-slug clause is superseded by the verified-profile/404 decision below.
- **AÃƒÂ§ÃƒÂµes por papel:** afiliados e produÃƒÂ§ÃƒÂ£o nÃƒÂ£o usam o gate de cadastro por aÃƒÂ§ÃƒÂ£o, mas a revisÃƒÂ£o nÃƒÂ£o encontrou prÃƒÂ©-requisitos aprovados para esses papÃƒÂ©is; nÃƒÂ£o ampliar bloqueios atÃƒÂ© definir requisitos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - validaÃƒÂ§ÃƒÂ£o de entrada, promessas pÃƒÂºblicas e contratos nÃƒÂ£o financeiros

- **Achado P2 corrigido:** `POST /api/auth/elevations` aceitava `durationMinutes` com tipo nÃƒÂ£o numÃƒÂ©rico ou valor nÃƒÂ£o finito; isso podia gerar `Invalid Date` e `RangeError` ao serializar a expiraÃƒÂ§ÃƒÂ£o. Agora retorna `422 validation_error` quando o campo opcional nÃƒÂ£o ÃƒÂ© um nÃƒÂºmero finito; valores numÃƒÂ©ricos vÃƒÂ¡lidos continuam limitados a 5Ã¢â‚¬â€œ120 minutos.
- **Promessa pÃƒÂºblica corrigida:** a FAQ orienta conferir composiÃƒÂ§ÃƒÂ£o e tecido na pÃƒÂ¡gina especÃƒÂ­fica do produto, sem generalizar um mesmo tipo de malha para todo o catÃƒÂ¡logo. O card Ã¢â‚¬Å“Pacto de QualidadeÃ¢â‚¬Â foi renomeado para Ã¢â‚¬Å“PolÃƒÂ­ticas da lojaÃ¢â‚¬Â e descreve o destino operacional `/policies` com precisÃƒÂ£o.
- **Contratos reconciliados:** documentados gates de revisÃƒÂ£o de impacto nas transiÃƒÂ§ÃƒÂµes de catÃƒÂ¡logo `ready`/`published`; adicionado o contrato do `PATCH /api/admin/registrations/:userId/actions`, com papÃƒÂ©is, validaÃƒÂ§ÃƒÂµes e erros; e o contrato do ping Dimona, com autorizaÃƒÂ§ÃƒÂ£o e respostas observadas no handler.
- **Lacuna documental (histÃƒÂ³rico):** resolvida na onda de reconciliaÃƒÂ§ÃƒÂ£o de contratos registrada ao fim deste documento.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ contrato e validaÃƒÂ§ÃƒÂ£o de entrada de autenticaÃƒÂ§ÃƒÂ£o/cadastro

- **Achado P2 corrigido:** interface de cadastro rejeitava e-mail sem formato vÃƒÂ¡lido, mas `POST /api/auth/register` e `PATCH /api/auth/registration/me` aceitavam qualquer texto de 5+ caracteres. O cliente e ambos endpoints agora compartilham `isValidEmail`; o servidor permanece autoridade e retorna `422` antes da operaÃƒÂ§ÃƒÂ£o de cadastro.
- **Achado de contrato/shape corrigido:** os dois endpoints tambÃƒÂ©m aceitavam array no campo `draft` porque arrays satisfazem `typeof value === 'object'`. Validador compartilhado agora exige objeto JSON nÃƒÂ£o-array, alinhando os dois handlers e removendo validaÃƒÂ§ÃƒÂµes duplicadas. O helper fica em `lib/registration-contract.ts` e ÃƒÂ© usado pelo formulÃƒÂ¡rio e pelas rotas.
- **Contrato reconciliado:** `docs/API_CONTRACTS.md` agora descreve payload, validaÃƒÂ§ÃƒÂµes, personasÃ¢â€ â€™papÃƒÂ©is, status/completude, respostas, cookie de sessÃƒÂ£o e projeÃƒÂ§ÃƒÂ£o allowlist do GET. `draft` e `missingFields` permanecem variÃƒÂ¡veis por persona/matriz; a documentaÃƒÂ§ÃƒÂ£o nÃƒÂ£o fixa conteÃƒÂºdo financeiro nem campos arbitrÃƒÂ¡rios.
- **Hardening pendente, nÃƒÂ£o bypass confirmado:** `normalizeAuthSession` tolera claims assinados sem `userRole`/`activeRole` e pode derivÃƒÂ¡-los de `roles[0]`. Emissor atual observado (login/cadastro/troca de papel) inclui os campos, e o cliente nÃƒÂ£o consegue assinar token sem segredo. Manter como invariante/compatibilidade a investigar; nÃƒÂ£o endurecer sem revisar fixtures e tokens legados.
- **PersistÃƒÂªncia mantida fora do escopo:** cadastro e aceite ainda sÃƒÂ£o etapas distintas; falhas parciais e exceÃƒÂ§ÃƒÂµes fora do tratamento especÃƒÂ­fico dependem do desenho dos stores/transaÃƒÂ§ÃƒÂ£o. Permanecem adiadas para a fase final de persistÃƒÂªncia.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ precisÃƒÂ£o do gate de impacto e inventÃƒÂ¡rio de QA estÃƒÂ¡tico

- **Achado P2 corrigido:** `impact-check.mjs` retornava `PASS no_critical_domain_impacted` para arquivos sem correspondÃƒÂªncia antes de verificar `EXECUTED_CHECKS`; uma chamada direta podia aparentar sucesso sem provar sequer `check`/`pr:gate`. Para qualquer conjunto nÃƒÂ£o vazio, agora exige esses checks base e sÃƒÂ³ entÃƒÂ£o retorna PASS; saÃƒÂ­da separa cobertura de domÃƒÂ­nio mapeado (`mapped_domains_plus_baseline`) de baseline estÃƒÂ¡tico (`static_baseline_only`) e lista `unmappedFiles` explicitamente.
- **Gap continua aberto:** campanhas, tickets, catÃƒÂ¡logo, artes, afiliados, grande parte de loja/produto e demais mÃƒÂ³dulos continuam sem associaÃƒÂ§ÃƒÂ£o ao domÃƒÂ­nio/check especÃƒÂ­fico em `impact-check.mjs`. Os checks base nÃƒÂ£o provam comportamento desses domÃƒÂ­nios. A cobertura nÃƒÂ£o mapeada agora ÃƒÂ© visÃƒÂ­vel, sem ser apresentada como validaÃƒÂ§ÃƒÂ£o de impacto concluÃƒÂ­da.
- **InventÃƒÂ¡rio read-only de candidatos:** `qa:content`, `qa:content:governance`, `qa:product:guardrails`, `qa:ux:journeys`, `qa:routes`, `qa:brand:colors` e `qa:typography` sÃƒÂ£o scripts de leitura estÃƒÂ¡tica com escopos prÃƒÂ³prios; nÃƒÂ£o foram executados nesta onda. `qa:routes` ÃƒÂ© estreito/acoplado a nomes e documentaÃƒÂ§ÃƒÂ£o; os demais nÃƒÂ£o cobrem jornadas funcionais. `qa:blindspots` lÃƒÂª `.env`, requer referÃƒÂªncias de gateway financeiro e valida RBAC por marcadores; `qa:auth:cookie` usa servidor/API e seu isolamento de persistÃƒÂªncia/portabilidade nÃƒÂ£o foi provado. Nenhum deles foi adicionado ao gate.
- **Workflow remoto observado, nÃƒÂ£o executado:** o workflow completo ainda roda `alert:critical`, build e smoke incluindo `/checkout`; nÃƒÂ£o foi disparado nem alterado nesta onda porque seus efeitos financeiros/persistentes nÃƒÂ£o foram auditados aqui. O ambiente de CI remoto continua fora da evidÃƒÂªncia local.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ proteÃƒÂ§ÃƒÂ£o contra enumeraÃƒÂ§ÃƒÂ£o de tickets e semÃƒÂ¢ntica 401/403

- **Achado P2 corrigido:** `GET /api/tickets/:id` e `POST /api/tickets/:id/reply` consultavam o ticket antes de autenticar o ator. Agora ausÃƒÂªncia de ator responde `401` antes de buscar o ID; ticket inexistente e ticket sem escopo do ator respondem `404`, evitando revelar existÃƒÂªncia de IDs a clientes nÃƒÂ£o autorizados.
- **Contrato de listagem/criaÃƒÂ§ÃƒÂ£o alinhado:** `GET /api/tickets` retorna `401` sem ator; `POST /api/tickets` distingue `401` sem ator de `403` para papel incompatÃƒÂ­vel. Titularidade de pedido e regras de criaÃƒÂ§ÃƒÂ£o foram preservadas.
- **DocumentaÃƒÂ§ÃƒÂ£o reconciliada:** `API_CONTRACTS.md` descreve erros e resposta uniforme para IDs invisÃƒÂ­veis; `API_ROUTE_CLASSIFICATION.md` recebeu uma revisÃƒÂ£o parcial, baseada nos handlers, para rotas pÃƒÂºblicas, de catÃƒÂ¡logo, campanhas, obras, cadastro, suporte e integraÃƒÂ§ÃƒÂ£o Dimona que estavam omitidas.
- **Achados mantidos/adidos:** lista de tickets permanece sem paginaÃƒÂ§ÃƒÂ£o e inclui mensagens; projetar paginaÃƒÂ§ÃƒÂ£o no store/adapters antes de limitar respostas. Limites de assunto/mensagem ainda requerem decisÃƒÂ£o de produto e compatibilidade persistida. A rota de contexto de pedido do suporte mistura dados de pedido/pagamento/produÃƒÂ§ÃƒÂ£o/envio e segue fora desta fase. No endpoint de criaÃƒÂ§ÃƒÂ£o, ownership mismatch de pedido ainda usa `403` versus `404` inexistente; revisar anti-enumeraÃƒÂ§ÃƒÂ£o de identificadores de pedido junto ÃƒÂ  auditoria de pedidos, sem alterar fluxo financeiro nesta onda.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ catÃƒÂ¡logo, contratos de catÃƒÂ¡logo e promessas do PDP

- **AutorizaÃƒÂ§ÃƒÂ£o de catÃƒÂ¡logo alinhada:** `POST /api/catalog-items` e transiÃƒÂ§ÃƒÂµes `ready`, `publish`, `unpublish` e `reopen` agora retornam `401 unauthorized` sem ator e `403 forbidden` para ator autenticado sem papel de catÃƒÂ¡logo. O papel autorizado continua `curator`/`platform_admin`; bootstrap nÃƒÂ£o foi alterado.
- **Contrato reconciliado:** `GET /api/catalog-items` agora descreve projeÃƒÂ§ÃƒÂ£o pÃƒÂºblica e projeÃƒÂ§ÃƒÂ£o interna, filtros `publicationStatus`/`artworkId` e comportamento atual de ignorar status invÃƒÂ¡lido. `POST` nÃƒÂ£o ÃƒÂ© mais descrito como sempre criando `draft`: a polÃƒÂ­tica do perfil supplier marca os campos de sensibilidade avaliados pela rota, e a resposta de criaÃƒÂ§ÃƒÂ£o documenta `pending_review`, `created` e o resumo `governance`.
- **FAQ de produto corrigida:** composiÃƒÂ§ÃƒÂ£o, tÃƒÂ©cnica de estampa e cuidados agora usam valores da ficha do produto renderizado; a FAQ deixou de afirmar uma composiÃƒÂ§ÃƒÂ£o universal. Trocas passaram a apontar para condiÃƒÂ§ÃƒÂµes/prazos da polÃƒÂ­tica sem prometer elegibilidade geral. Prazo de produÃƒÂ§ÃƒÂ£o usa os dias do prÃƒÂ³prio produto e separa o prazo logÃƒÂ­stico, dependente do destino.
- **Provador contextualizado:** a seÃƒÂ§ÃƒÂ£o fica oculta para produto sem grade corporal reconhecida; sÃƒÂ³ pode sugerir tamanho disponÃƒÂ­vel no item, comeÃƒÂ§a sem medidas preenchidas e chama a saÃƒÂ­da de estimativa, explicando que nÃƒÂ£o compara as medidas reais da peÃƒÂ§a. **LimitaÃƒÂ§ÃƒÂ£o aberta:** os limiares de altura/peso continuam heurÃƒÂ­sticos e sem validaÃƒÂ§ÃƒÂ£o contra tabela de medidas/retorno real; nÃƒÂ£o afirmar precisÃƒÂ£o atÃƒÂ© calibrar com dados e grade aprovada.
- **Contador da sacola:** rÃƒÂ³tulo agora soma unidades (`quantity`) em vez de contar linhas do carrinho.
- **Busca:** a lista editorial fixa deixou de ser chamada de Ã¢â‚¬Å“histÃƒÂ³rico recenteÃ¢â‚¬Â; agora ÃƒÂ© apresentada como sugestÃƒÂ£o/atalho de busca, sem alegar histÃƒÂ³rico individual.
- **Itens reservados/UNKNOWN:** alegaÃƒÂ§ÃƒÂ£o promocional com preÃƒÂ§o riscado depende da reconciliaÃƒÂ§ÃƒÂ£o da regra de preÃƒÂ§o/oferta e segue fora desta onda financeira; claims de sustentabilidade e produÃƒÂ§ÃƒÂ£o sob demanda precisam de evidÃƒÂªncia operacional externa. NÃƒÂ£o foram consultados checkout, stores, banco ou pagamentos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ escopo de leitura em APIs administrativas nÃƒÂ£o financeiras

- **Matriz de auditoria:** `GET /api/admin/matrix-audit` retornava no mesmo payload inconsistÃƒÂªncias de cadastro (`userId`, papel, status e campos ausentes) e de catÃƒÂ¡logo/preÃƒÂ§o (`catalogItemId`, estado de publicaÃƒÂ§ÃƒÂ£o e violaÃƒÂ§ÃƒÂµes). O acesso agora ÃƒÂ© projetado por domÃƒÂ­nio: `platform_admin` recebe ambos; `curator` recebe somente catÃƒÂ¡logo/preÃƒÂ§os e o handler nÃƒÂ£o consulta cadastros para esse papel. Suporte e finanÃƒÂ§as recebem `403`. NÃƒÂ£o foi localizado consumidor de UI; eventual tela fica para decisÃƒÂ£o posterior.
- **InteligÃƒÂªncia de fornecedores:** suporte podia consultar mÃƒÂ©tricas agregadas de fornecedores, incluindo volume bruto, ticket mÃƒÂ©dio, prazo, SLA e score. Como necessidade de atendimento nÃƒÂ£o foi demonstrada, `support_agent` foi removido da allowlist; `platform_admin` e `finance_admin` permanecem autorizados. NÃƒÂ£o foram inspecionados nem alterados stores/persistÃƒÂªncia.
- **Rotas mistas adiadas:** cockpit/summary e ops-alerts misturam campos financeiros com outros domÃƒÂ­nios. A revisÃƒÂ£o independente identificou escopo excessivo potencial no cockpit para `finance_admin` e projeÃƒÂ§ÃƒÂ£o ampla de logs na fila de alertas, mas qualquer alteraÃƒÂ§ÃƒÂ£o foi adiada para a fase final financeira/persistÃƒÂªncia.
- **Interface e propÃƒÂ³sito:** busca estÃƒÂ¡tica nÃƒÂ£o localizou consumidor da UI para matrix-audit nem supplier-intelligence. Isso ÃƒÂ© uma lacuna de discoverability/propÃƒÂ³sito a confirmar, nÃƒÂ£o evidÃƒÂªncia suficiente para remover os endpoints.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ conteÃƒÂºdo de trocas e respostas do produto

- **Trocas autenticadas:** `/account/returns` apresentava um wizard imÃƒÂ³vel e promessas de primeira troca grÃƒÂ¡tis/30 dias sem respaldo na polÃƒÂ­tica pÃƒÂºblica. A tela agora declara que a solicitaÃƒÂ§ÃƒÂ£o online nÃƒÂ£o estÃƒÂ¡ disponÃƒÂ­vel e direciona para pedido, suporte autenticado e polÃƒÂ­tica vigente; nÃƒÂ£o simula elegibilidade nem mantÃƒÂ©m regras prÃƒÂ³prias. O fluxo real permanece incompleto e depende de pedidos/persistÃƒÂªncia, reservado para fase posterior.
- **Perguntas do produto:** removido `ProductQA`, a segunda seÃƒÂ§ÃƒÂ£o editorial de perguntas que afirmava modelagem regular, resistÃƒÂªncia da estampa e elegibilidade de troca sem dado por produto. A FAQ dinÃƒÂ¢mica `ProductFAQ` continua sendo a ÃƒÂºnica fonte nessa ÃƒÂ¡rea, usando especificaÃƒÂ§ÃƒÂµes do item e remetendo trocas ÃƒÂ  polÃƒÂ­tica.
- **Suporte do cliente:** pedidos e tickets eram carregados com `Promise.all`, escondendo a lista e o formulÃƒÂ¡rio inteiro quando apenas uma consulta falhava. A tela agora mantÃƒÂ©m resultados independentes, mostra erro/retry para a seÃƒÂ§ÃƒÂ£o indisponÃƒÂ­vel e bloqueia a abertura do chamado quando nÃƒÂ£o hÃƒÂ¡ lista atual de pedidos. Nenhum endpoint/store foi alterado.
- **RodapÃƒÂ©/atendimento:** o ponto verde pulsante sugeria disponibilidade em tempo real, mas o destino oferece FAQ e acesso a ticket autenticado. O indicador foi substituÃƒÂ­do por ÃƒÂ­cone informativo e rÃƒÂ³tulo `Central de Ajuda`; horÃƒÂ¡rio/canal externo/SLA continuam UNKNOWN.
- **Busca visual:** os banners `Best Sellers` e `Nova SÃƒÂ©rie: Respiro` nÃƒÂ£o tÃƒÂªm ranking/coleÃƒÂ§ÃƒÂ£o no catÃƒÂ¡logo e ambos abrem `/shop`. A seÃƒÂ§ÃƒÂ£o agora os identifica como inspiraÃƒÂ§ÃƒÂ£o editorial, informa que o destino ÃƒÂ© o catÃƒÂ¡logo geral e nomeia o botÃƒÂ£o com esse destino. Filtros especÃƒÂ­ficos continuam pendentes de taxonomia e regra de seleÃƒÂ§ÃƒÂ£o dos produtos; nenhum segmento foi inventado.
- **Achados abertos da revisÃƒÂ£o independente:** consentimento de artista continua sem texto/versionamento consultÃƒÂ¡vel e confirmaÃƒÂ§ÃƒÂ£o visual, aguardando conteÃƒÂºdo legal aprovado. EndereÃƒÂ§os pessoais em `localStorage` e a aÃƒÂ§ÃƒÂ£o de endereÃƒÂ§o principal dependem de decisÃƒÂ£o de privacidade/persistÃƒÂªncia.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ navegaÃƒÂ§ÃƒÂ£o visual e promessa de atendimento

- **RodapÃƒÂ©:** removido indicador pulsante verde que sugeria atendimento ao vivo sem canal/SLA visÃƒÂ­vel no projeto; o link agora se apresenta como Central de Ajuda, descrevendo FAQ e ticket autenticado.
- **Banners da busca:** os dois banners nÃƒÂ£o possuem coleÃƒÂ§ÃƒÂ£o, ranking de vendas ou taxonomia no catÃƒÂ¡logo e apontam para `/shop`. A seÃƒÂ§ÃƒÂ£o informa que sÃƒÂ£o inspiraÃƒÂ§ÃƒÂµes editoriais com destino ao catÃƒÂ¡logo geral; filtros prÃƒÂ³prios dependem de definiÃƒÂ§ÃƒÂ£o de coleÃƒÂ§ÃƒÂ£o/seleÃƒÂ§ÃƒÂ£o de produtos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ resiliÃƒÂªncia visual do portfÃƒÂ³lio de artista

- **Erro versus fila:** a UI usava o mesmo erro para falha de carga e de aÃƒÂ§ÃƒÂ£o, escondendo a fila jÃƒÂ¡ obtida apÃƒÂ³s um erro ao aceitar termo ou submeter/atualizar obra. A tela agora separa erro inicial de carga e erro de aÃƒÂ§ÃƒÂ£o; erros sÃƒÂ£o anunciados com `role="alert"`, e a fila continua visÃƒÂ­vel se uma aÃƒÂ§ÃƒÂ£o falhar apÃƒÂ³s os dados carregarem.
- **Termos:** continua pendente uma fonte legal aprovada e consultÃƒÂ¡vel para o conteÃƒÂºdo/versÃƒÂ£o antes do aceite; nÃƒÂ£o foi inventado texto nem alterado o contrato de registro. A confirmaÃƒÂ§ÃƒÂ£o visual de sucesso tambÃƒÂ©m fica pendente atÃƒÂ© resolver a apresentaÃƒÂ§ÃƒÂ£o do conteÃƒÂºdo, para nÃƒÂ£o consolidar uma jornada de aceite sem termo visÃƒÂ­vel.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Achados de coerÃƒÂªncia para backlog nÃƒÂ£o financeiro

- `ArtworkRecord`/status sÃƒÂ£o declarados nas telas de artista e curadoria, e tipos equivalentes de resposta de afiliado sÃƒÂ£o repetidos nas telas principal e de links. As formas observadas coincidem; nÃƒÂ£o hÃƒÂ¡ divergÃƒÂªncia funcional confirmada. Existem tipos homÃƒÂ´nimos nos mÃƒÂ³dulos de store, mas importÃƒÂ¡-los diretamente na UI acoplaria contratos de tela ÃƒÂ  camada de persistÃƒÂªncia. Se houver mudanÃƒÂ§a de contrato, avaliar extraÃƒÂ§ÃƒÂ£o para mÃƒÂ³dulo neutro de DTOs, fora da fase atual de stores.
- A busca estÃƒÂ¡tica nÃƒÂ£o encontrou consumidor visual de `GET /api/tickets/:id`; a resposta a tickets usa listagem mais `POST /reply`, e scripts de QA ainda referenciam o detalhe. Classificar como propÃƒÂ³sito/consumer a confirmar, nÃƒÂ£o como cÃƒÂ³digo morto.

## Onda Ã¢â‚¬â€ validaÃƒÂ§ÃƒÂ£o estrutural de payload de catÃƒÂ¡logo

- **Achado corrigido:** `POST /api/catalog-items` acessava propriedades de cada item em `detailImages`, `modelMockups` e `variants` sem primeiro rejeitar `null`/primitivos. Payloads malformados podiam lanÃƒÂ§ar `TypeError` antes da resposta de validaÃƒÂ§ÃƒÂ£o. A rota agora exige registros JSON nÃƒÂ£o-nulos e nÃƒÂ£o-array tambÃƒÂ©m para o objeto-raiz, `colorImages` e `pricingPolicy`; formato estrutural invÃƒÂ¡lido segue `422 validation_error`.
- **Limites ainda abertos:** continuam sem maximos semanticos/por campo definidos os tamanhos e quantidades de strings, imagens, variantes, tags e razoes de transicao de catalogo. Cadastro ja tem teto global de 16 KiB e valida nome/email/senha; `draft` apenas precisa ser objeto JSON e nao possui allowlist, tipos ou limites individuais para seus campos. Mascaras de CPF/CNPJ/telefone no cliente sao contornaveis via API. Definir contrato por campo antes de adicionar restricoes; nao inventar valores.
- **Pricing/persistÃƒÂªncia adiado:** preÃƒÂ§o base e preÃƒÂ§o de variante passam por regra de finitude; os campos opcionais de `pricingPolicy` verificam tipo e positividade, mas nÃƒÂ£o `Number.isFinite`. JSON com expoente extremo pode produzir `Infinity` e chegar ao caminho de gravaÃƒÂ§ÃƒÂ£o. Corrigir isso junto da revisÃƒÂ£o de preÃƒÂ§o/persistÃƒÂªncia, na fase final; nenhuma store, schema ou migraÃƒÂ§ÃƒÂ£o foi modificada nesta wave.
- **Contrato reconciliado:** `API_CONTRACTS.md` agora explicita a estrutura mÃƒÂ­nima dos elementos e objetos opcionais rejeitados como `422`.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ reduÃƒÂ§ÃƒÂ£o da exposiÃƒÂ§ÃƒÂ£o do token de checkout no CI

- O workflow precisa da credencial read-only do `actions/checkout` para buscar commits de base/cabeÃƒÂ§a e preparar o diff do PR. A referÃƒÂªncia pinada v7.0.1 armazena o token num `git-credentials-*.config` em `RUNNER_TEMP` e registra um `includeIf` no Git config.
- Foi adicionado um passo imediatamente apÃƒÂ³s o preparo de contexto que remove arquivos regulares com esse padrÃƒÂ£o diretamente em `RUNNER_TEMP`, antes de `setup-node`, `npm ci`, gates, build e smoke. Assim, fetches continuam autenticados, enquanto scripts e lifecycle hooks do projeto nÃƒÂ£o herdam a credencial Git persistida. `permissions: contents: read` e evento `pull_request` foram preservados.
- RevisÃƒÂ£o independente confirmou ordem e escopo do `find`; fontes oficiais no SHA pinado confirmam o padrÃƒÂ£o do arquivo. O YAML foi parseado localmente e a ordem de steps confirmou cleanup antes de `Install`; `git diff --check` PASS com aviso CRLF/LF. Workflow remoto e runner real nÃƒÂ£o foram executados.

## Onda - validacao estrutural de payloads de obras e campanhas

- **Obras corrigidas:** `POST /api/artworks` agora rejeita payload-raiz e `metadata` que nao sejam objetos JSON, e rejeita `metadata.applicability` quando presente em formato diferente de objeto. A resposta continua sendo `422 validation_error`; o contrato foi alinhado.
- **Campanhas revisadas:** especialistas verificaram criacao, vinculo/remocao de produtos e acoes de rejeicao/cancelamento. Formatos malformados relevantes ja retornam `422`; nenhuma alteracao foi indicada. A precedencia de validacao versus busca do recurso varia entre rotas, sem bypass ou falha confirmada.
- **Limite da revisao:** a excecao do log de auditoria apos criacao de obra e questao de persistencia/auditoria e fica para a fase final. Nenhum limite de negocio foi inventado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - least privilege em pedidos, suporte e inteligencia de fornecedores

- **GET /api/orders:** a lista ampla foi restrita a `platform_admin`; cliente permanece limitado ao proprio identificador e fornecedor aos pedidos associados. `support_agent` usa o endpoint proprio de contexto de atendimento; `finance_admin` usa as superficies financeiras. A tela administrativa de pedidos esta fora dos caminhos permitidos para suporte/financas; consumidores customer e supplier usam a lista para jornadas prÃƒÂ³prias.
- **Detalhes por pedido/envio:** `GET /api/orders/:id/status` e `GET /api/shipments/:orderId` agora exigem ator autenticado, nÃƒÂ£o aceitam `support_agent` (que tem contexto prÃƒÂ³prio), e aplicam ownership/role mesmo fora de RBAC ativo. `GET /api/shipments` deixou de serializar o registro interno completo e retorna apenas trackingCode, carrier e createdAt.
- **Suporte:** resposta e tela foram reduzidas a pedido, tickets, estados de produÃƒÂ§ÃƒÂ£o/envio e rastreio. Pagamento, revisÃƒÂ£o de impacto, identificadores pessoais desnecessÃƒÂ¡rios e auditoria sÃƒÂ£o omitidos; o helper nÃƒÂ£o consulta payment nem audit neste fluxo.
- **Supplier intelligence:** ambos os papeis recebem metricas com nomes semanticos: `lineItemCount`, `grossItemValueAcrossAllOrderStates` e `averageLineItemGrossAcrossAllOrderStates`; contagem/media por linha, bruto inclui todos os estados e nao representa receita reconhecida. `platform_admin` tambem recebe prazo medio, taxa no prazo, competitividade e alertas; finance_admin nao recebe esses campos operacionais. A rota nao possui consumidor visual encontrado.
- **IntegraÃƒÂ§ÃƒÂ£o Dimona:** revisÃƒÂ£o do cÃƒÂ³digo atual confirmou role `platform_admin` apenas; corpo bruto do provedor nÃƒÂ£o ÃƒÂ© devolvido nem copiado ao log, e resposta de erro ÃƒÂ© genÃƒÂ©rica. O histÃƒÂ³rico do diff registra que esta restriÃƒÂ§ÃƒÂ£o jÃƒÂ¡ foi aplicada antes desta onda; nÃƒÂ£o foi executada chamada externa.
- **Decisao aplicada:** usuario confirmou que fornecedor ve somente itens proprios; lista e detalhe filtram linhas e tracking de pedido multissupplier retorna `403`.

## Decisoes de escopo aplicadas apos revisao independente

- **Fornecedor em pedidos multissupplier:** decisao do usuario: somente itens proprios. `GET /api/orders` e `GET /api/orders/:id/status` filtram linhas ao `supplierId` do ator; a projeÃƒÂ§ÃƒÂ£o de fornecedor omite customerId/endereco, total agregado, paymentStatus, precos, markup, timeline e dados de outras linhas. A pagina supplier deixou de mostrar o total do pedido. A lista tambem nao consulta payment status para esse papel.
- **Contexto de suporte:** decisao do usuario: pedido e tickets, mais estados de producao/envio. Endpoint/UI removem payment status e dados de revisao de impacto; removidos identificadores pessoais desnecessarios e campos de auditoria. A view compartilhada permite excluir lookup de payment e audit sem afetar o handler de status do cliente; stores e schemas nao foram alterados.
- **Revisao independente pos-implementacao:** confirmou consistencia da projecao supplier e do contexto de suporte apos os ajustes finais; tambÃƒÂ©m identificou a necessidade de preservar o booleano de elegibilidade e normalizar o status de envio, ambos corrigidos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
- **Precisao semantica do agregado financeiro:** revisÃƒÂ£o independente confirmou que o cÃƒÂ¡lculo conta linhas, nÃƒÂ£o pedidos, e inclui estados cancelados. A projeÃƒÂ§ÃƒÂ£o financeira foi renomeada para `lineItemCount`, `grossItemValueAcrossAllOrderStates` e `averageLineItemGrossAcrossAllOrderStates`; o contrato deixa claro que nÃƒÂ£o ÃƒÂ© receita reconhecida nem ticket mÃƒÂ©dio por pedido. O cÃƒÂ¡lculo-fonte e stores permanecem intocados.
- **Fechamento de achados independentes:** endpoint de tracking nega pedidos multissupplier ao fornecedor; papeis negados sao barrados antes de carregar detalhe operacional. A lista usa booleano para indicar ownership univoco sem revelar outros fornecedores. Estados `created` sao normalizados para `shipped` na lista e no detalhe.
- **Suporte/rastreio:** a tela exibe estado, transportadora e codigo de rastreio; contrato descreve os campos retornados.

## Onda - portabilidade do build principal de CI

- **Evidencia:** o workflow usa `ubuntu-latest` e chama `npm run build`. A definicao anterior `set CI=1&&` e sintaxe de `cmd.exe`; em shell POSIX `set` altera parametros posicionais, nao exporta `CI`. O build continuava, mas a variavel explicitamente pretendida nao chegava aos subprocessos fora do GitHub.
- **Correcao:** `build` agora chama `scripts/build.mjs`, que propaga `CI=1` a `utf8:check`, `qa:product:guardrails` e Next build, mantendo ordem, fail-fast e `--trace-uncaught`, sem dependencia nova.
- **Escopo de QA:** os demais comandos Windows-only nao sao chamados pelo workflow principal; nao foram migrados porque alguns incluem seed de DB, checkout, gateways ou webhooks. Nao executei `alert:critical` nem workflow/build real, pois sao gates que podem envolver configuracao financeira.
- **Gate pendente:** PR premerge exige `qa:coreops` para `orders_ops`, mas esse alias cruza pagamentos/webhook e fica reservado. O gate permanece fail-closed; a decomposicao em evidencia segura nao financeira continua aberta.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - impedimento de evidÃƒÂªncia QA para orders_ops

- **ConfirmaÃƒÂ§ÃƒÂ£o independente:** `qa:coreops` nÃƒÂ£o tem atualmente um subconjunto seguro sem pagamento e persistÃƒÂªncia. AtÃƒÂ© o caso de pedido nÃƒÂ£o pago faz bootstrap/criaÃƒÂ§ÃƒÂ£o persistida; os cenÃƒÂ¡rios de RBAC/produÃƒÂ§ÃƒÂ£o/envio/suporte dependem de pedidos/jobs pagos criados pelo prÃƒÂ³prio QA.
- **Gate efetivo:** `pr:premerge` roda `check -> pr:gate -> pr:impact`, mas nÃƒÂ£o roda `qa:coreops`. Como `pr:impact` exige esse comando para caminhos `orders_ops`, mudanÃƒÂ§as nessas rotas falham o gate de PR por `missingChecks`, em vez de ficarem aprovadas sem QA.
- **DecisÃƒÂ£o desta fase:** nÃƒÂ£o executar nem decompor o QA agora, porque fixtures/cleanup confiÃƒÂ¡veis exigem DB isolado e o cenÃƒÂ¡rio inclui checkout/webhook. O gate continua fail-closed e as mudanÃƒÂ§as de autorizaÃƒÂ§ÃƒÂ£o de pedidos ficam com evidÃƒÂªncia estÃƒÂ¡tica local, sem declaraÃƒÂ§ÃƒÂ£o de validaÃƒÂ§ÃƒÂ£o funcional ou merge readiness.
- **Plano para fase final:** com DB de QA isolado autorizado, separar cobertura de ownership/RBAC, pagamento/webhook e produÃƒÂ§ÃƒÂ£o/envio/tickets; sÃƒÂ³ substituir o gate atual quando a cobertura substituta conservar os cenÃƒÂ¡rios obrigatÃƒÂ³rios.

## Onda - ambiente Preview e contas de demonstraÃƒÂ§ÃƒÂ£o

- **EvidÃƒÂªncia no cÃƒÂ³digo:** `lib/runtime-environment.ts` nÃƒÂ£o reconhece `VERCEL_ENV=preview` como marcador production-like; `lib/user-identity-store.ts::loadFixtureUsers()` disponibiliza contas demo quando o classificador retorna falso. Portanto, em runtime onde `VERCEL_ENV=preview` seja o ÃƒÂºnico marcador relevante, as fixtures ficam habilitadas.
- **Limite da conclusÃƒÂ£o:** o repositÃƒÂ³rio nÃƒÂ£o contÃƒÂ©m configuraÃƒÂ§ÃƒÂ£o de hosting nem evidencia das variÃƒÂ¡veis efetivas de deploy. NÃƒÂ£o afirmo que qualquer Preview publicado esteja usando fixtures ou o segredo demo.
- **Blast radius:** ampliar o classificador compartilhado tambÃƒÂ©m altera sessÃƒÂ£o, RBAC e validaÃƒÂ§ÃƒÂ£o obrigatÃƒÂ³ria de persistÃƒÂªncia. A correÃƒÂ§ÃƒÂ£o deve ser isolada em auth apÃƒÂ³s confirmar as variÃƒÂ¡veis do hosting; nenhuma mudanÃƒÂ§a de classificaÃƒÂ§ÃƒÂ£o ou persistÃƒÂªncia foi feita nesta onda.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
- **Ajuste implementado:** em `VERCEL_ENV=preview`, `loadFixtureUsers()` deixa de retornar as contas demo embutidas. `AUTH_LOCAL_USERS_JSON` explicitamente configurado continua permitido; o classificador compartilhado e persistÃƒÂªncia nÃƒÂ£o foram alterados. `authenticateUser()` ainda pode autenticar usuÃƒÂ¡rios jÃƒÂ¡ presentes no store local, comportamento que depende da persistÃƒÂªncia/configuraÃƒÂ§ÃƒÂ£o do deploy e permanece fora desta correÃƒÂ§ÃƒÂ£o.
- **RevisÃƒÂ£o independente:** confirmou a superfÃƒÂ­cie estreita da guarda e a ressalva de usuÃƒÂ¡rios no store local; sem mudanÃƒÂ§a de schema ou API.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
- **AtualizaÃƒÂ§ÃƒÂ£o de validaÃƒÂ§ÃƒÂ£o:** `npm run check` foi repetido apÃƒÂ³s o ajuste final; ESLint e TypeScript passaram. `git diff --check -- lib/user-identity-store.ts` passou, com aviso informativo de normalizaÃƒÂ§ÃƒÂ£o CRLF/LF.

## Onda - limites de entrada para auth e criaÃƒÂ§ÃƒÂ£o de conteÃƒÂºdo

- **Achado confirmado:** login, registro, PATCH de cadastro, criaÃƒÂ§ÃƒÂ£o de CatalogItem e submissÃƒÂ£o de Artwork parseavam JSON sem limite no handler. A validaÃƒÂ§ÃƒÂ£o de `pricingPolicy` aceitava Infinity; o mÃƒÂ­nimo de preÃƒÂ§o das variantes usava spread de array.
- **CorreÃƒÂ§ÃƒÂ£o:** `lib/json-request.ts` lÃƒÂª o stream com teto em bytes, usa `Content-Length` apenas como fast reject e cancela o stream no excesso. Login e APIs de cadastro limitam o corpo a 16 KiB; catalog item e artwork a 128 KiB. Overflow retorna 413 `payload_too_large`; UTF-8/JSON invÃƒÂ¡lido continua retornando 422 `validation_error`. ValidaÃƒÂ§ÃƒÂ£o de cadastro limita nome (200), email (254) e senha (1024 caracteres); login limita email/senha, preservando o mÃƒÂ­nimo preexistente de quatro caracteres para nÃƒÂ£o bloquear contas legadas. `pricingPolicy` exige nÃƒÂºmeros finitos e o mÃƒÂ­nimo de variantes ÃƒÂ© calculado com `reduce`.
- **Compatibilidade verificada por leitura:** a tela atual envia campos curtos e assets por URL; o parser nÃƒÂ£o altera a estrutura dos payloads. As polÃƒÂ­ticas e stores nÃƒÂ£o foram modificadas nesta onda.
- **Riscos ainda abertos:** dentro do teto, strings, tags, arrays e quantidades ainda nÃƒÂ£o tÃƒÂªm limites semÃƒÂ¢nticos. Os limites adequados precisam de contrato de produto/curadoria. Rate limiting/WAF/CDN e limites de request no hosting continuam UNKNOWN. Login ainda nÃƒÂ£o foi submetido a QA de timing/credenciais; usuÃƒÂ¡rios persistidos e demais questÃƒÂµes de persistÃƒÂªncia ficam para a fase reservada.
- **RevisÃƒÂ£o independente:** especialistas de API/cadastro e catÃƒÂ¡logo confirmaram o contador de stream, cancelamento best-effort, mapeamento 413/422, compatibilidade dos payloads observados, finitude da policy e equivalÃƒÂªncia do `reduce`; a ressalva de cotas semÃƒÂ¢nticas permanece.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - limites JSON em campanhas/tickets e projeÃƒÂ§ÃƒÂ£o de suporte

- **Campanhas:** cinco handlers parseavam JSON sem teto (criar campanha, vincular/desvincular produto, cancelar e rejeitar). Aplicado limite de 32 KiB por corpo usando `readJsonRequest`; payloads atuais de UI sÃƒÂ£o escalares curtos/IDs. NÃƒÂ£o foram inventados limites individuais para nome, descriÃƒÂ§ÃƒÂ£o, regra, motivo ou coleÃƒÂ§ÃƒÂµes.
- **Elegibilidade:** criaÃƒÂ§ÃƒÂ£o, inclusÃƒÂ£o de produto e submissÃƒÂ£o verificam os prÃƒÂ©-requisitos por aÃƒÂ§ÃƒÂ£o de `community_manager`. DELETE de vÃƒÂ­nculo preserva a exceÃƒÂ§ÃƒÂ£o aprovada: dono pode remover produto para reduzir atividade mesmo sem consentimento atual; ownership e estado mutÃƒÂ¡vel continuam verificados. O gate de consentimento em DELETE foi removido ao confirmar a divergÃƒÂªncia com essa regra. A UI ainda pode apresentar `403 terms_not_accepted` como erro de escopo; acompanhar mensagem especÃƒÂ­fica em onda de UX.
- **Tickets:** criaÃƒÂ§ÃƒÂ£o (32 KiB) e resposta (16 KiB) agora usam leitura limitada; formulÃƒÂ¡rios atuais enviam apenas texto e IDs. A regra de resposta do cliente a ticket `resolved` continua reabrindo-o.
- **MinimizaÃƒÂ§ÃƒÂ£o de dados:** `lib/ticket-api-view.ts` projeta campos permitidos nas respostas para customer/support_agent e conserva registro completo para `platform_admin`. As respostas customer/support omitem `customerId` e `messages[].actorId`; a tela de suporte nÃƒÂ£o mostra mais ID interno de cliente. A projeÃƒÂ§ÃƒÂ£o de mensagens ÃƒÂ© allowlist explÃƒÂ­cita (`id`, `actorRole`, `message`, `createdAt`). RevisÃƒÂ£o independente confirmou consumidores atuais nÃƒÂ£o usam os campos removidos.
- **Adiado:** limites semÃƒÂ¢nticos de texto/listas carecem de contrato de suporte/campanha; a UI nÃƒÂ£o define tetos. A consulta de tickets carrega/filtra em memÃƒÂ³ria e atualizaÃƒÂ§ÃƒÂµes concorrentes podem perder respostas; ambas dependem de desenho/garantias de persistÃƒÂªncia e ficam na ÃƒÂºltima fase. Suites de campanha/ticket nÃƒÂ£o foram executadas por dependÃƒÂªncia de DB/QA isolado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Onda - limites em sessÃƒÂ£o, transiÃƒÂ§ÃƒÂµes e operaÃƒÂ§ÃƒÂµes

- **Troca de papel:** PATCH `/api/auth/session/active-role` usa teto de 2 KiB. A tela envia um ÃƒÂºnico campo enum; escopo assinado, bloqueio production-like, idempotÃƒÂªncia e expiraÃƒÂ§ÃƒÂ£o original do token permanecem inalterados.
- **CatÃƒÂ¡logo e curadoria:** quatro transiÃƒÂ§ÃƒÂµes de CatalogItem e rejeiÃƒÂ§ÃƒÂ£o de Artwork usam teto de 16 KiB. `publish` e `ready` continuam aceitando corpo ausente; JSON malformado retorna 422 e corpo excessivo retorna 413. Os motivos seguem sem mÃƒÂ¡ximo semÃƒÂ¢ntico atÃƒÂ© existir contrato de tamanho do domÃƒÂ­nio.
- **Producao/envio:** POST `/api/production-jobs` e POST `/:id/ship` usam teto de 16 KiB. Condicao de pedido `paid`, escopo supplier/operator/admin, stores, transicoes e reconciliacao de comissao nao foram alterados. A resposta de criacao agora retorna somente `{ok, job, created}`; `operationalContext` foi removido porque o consumidor de UI nao o lia e ele repetia endereco/itens sem necessidade na resposta.
- **RevisÃƒÂ£o independente:** especialistas de auth, catalog lifecycle e produÃƒÂ§ÃƒÂ£o confirmaram compatibilidade dos corpos atuais, preservaÃƒÂ§ÃƒÂ£o das regras e ausÃƒÂªncia de novas chamadas/alteraÃƒÂ§ÃƒÂµes financeiras ou de persistÃƒÂªncia. Em `publish/ready`, corpo vazio permanece aceito; malformed nÃƒÂ£o se confunde mais com body omitido.
- **Questoes adiadas:** active-role nao recarrega estado/roles persistidos (revogacao pode nao refletir antes da expiracao); jobs fazem leitura N+1; ship executa mutacoes em sequencia nao atomica e chama reconciliacao de comissao. Dependem de auth/persistencia/ordenacao financeira e permanecem para fase final; nao foi executado QA. Endereco operacional e mantido nos detalhes de fornecedor segundo decisao registrada abaixo.
- **ObservaÃƒÂ§ÃƒÂ£o de compatibilidade a confirmar:** rotas de transiÃƒÂ§ÃƒÂ£o de catÃƒÂ¡logo exigem ator mesmo com RBAC inativo, enquanto `canManageCatalog(null)` permite modo local; este comportamento jÃƒÂ¡ existia antes do cap. Mantido nesta onda para nÃƒÂ£o expandir alteraÃƒÂ§ÃƒÂ£o de acesso. Confirmar em revisÃƒÂ£o de polÃƒÂ­tica local/RBAC antes de uniformizar.
- **Inventario historico corrigido por ondas posteriores:** endpoints `auth/elevations` tiveram guard de origem, limite de corpo e validacao de campos minimos aplicados em POST/criacao/aprovacao/rejeicao; a logica de risco/decisao permanece reservada. Orders/pagamentos, webhooks financeiros e provider recipients continuam fora desta fase. Affiliate links/conversions tambem permanecem fora por atribuiÃ§Ã£o/comissao.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Decisao de escopo Ã¢â‚¬â€ contexto de atendimento

- **Decisao do produto:** suporte pode consultar pedido, tickets e producao/envio para atender o cliente.
- **Evidencia no codigo:** `GET /api/support/orders/:orderId/context` permite `support_agent` e `platform_admin`, retorna status do pedido/producao e status/rastreio do envio, mais mensagens dos tickets. Handler desabilita inclusao de pagamento/auditoria e nao retorna endereco, dados de cliente ou IDs internos de cliente.
- **Conclusao:** o endpoint e a tela `components/operations/support/SupportOrderContextPage.tsx` ja implementam o escopo aprovado. `docs/API_CONTRACTS.md` foi atualizado para explicitar os limites da projecao. Sem alteracao de handler.

## Onda Ã¢â‚¬â€ alinhamento do papel de suporte ÃƒÂ  decisÃƒÂ£o de escopo

- **Achado confirmado por revisÃƒÂ£o independente:** `support_agent` tambÃƒÂ©m podia consultar e exportar cadastros de clientes e registrar contatos manuais de onboarding. A UI de cadastros ficava acessÃƒÂ­vel por rota direta, alÃƒÂ©m da autorizaÃƒÂ§ÃƒÂ£o da API.
- **DecisÃƒÂ£o aplicada:** apÃƒÂ³s o usuÃƒÂ¡rio definir que o suporte precisa de pedido, tickets e produÃƒÂ§ÃƒÂ£o/envio, a fila/exportaÃƒÂ§ÃƒÂ£o de cadastros e o registro de contato foram restringidos a `platform_admin`. O status de cadastro jÃƒÂ¡ era exclusivo do admin.
- **SuperfÃƒÂ­cies alinhadas:** `lib/access-control.ts` (leitura e lembrete), `lib/role-routing/access-routing.ts` (rota/UI) e contratos/classificaÃƒÂ§ÃƒÂ£o das APIs. O contexto operacional de suporte segue disponÃƒÂ­vel pela rota prÃƒÂ³pria.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ erros de elegibilidade em campanhas e exceÃƒÂ§ÃƒÂ£o de reduÃƒÂ§ÃƒÂ£o

- **Achado confirmado por revisÃƒÂ£o independente:** handlers de criaÃƒÂ§ÃƒÂ£o, vÃƒÂ­nculo e submissÃƒÂ£o podem retornar `terms_not_accepted`, `registration_required`, `registration_action_requirements_incomplete` ou `registration_validation_unavailable`. As telas interpretavam qualquer `403` como falha de papel/ownership e alguns `422` como erro de formulÃƒÂ¡rio da campanha; o detalhe era perdido pelo `HttpRequestError`.
- **CorreÃƒÂ§ÃƒÂ£o:** `HttpRequestError` agora preserva somente `error`, `detail` e `missingFields` quando a resposta de erro contÃƒÂ©m JSON vÃƒÂ¡lido. Um mapeamento compartilhado explica o prÃƒÂ©-requisito correto nas telas de campanha e no detalhe. Respostas vazias/nÃƒÂ£o JSON mantÃƒÂªm o tratamento anterior por status.
- **Regra congelada restaurada:** removido o gate de consentimento do `DELETE /api/campaigns/:id/products`. Dono autorizado pode remover produto e encerrar campanha sem aceite vigente para reduzir atividade; inclusÃƒÂ£o, criaÃƒÂ§ÃƒÂ£o e submissÃƒÂ£o continuam exigindo prÃƒÂ©-requisitos. A documentaÃƒÂ§ÃƒÂ£o contratual agora registra a distinÃƒÂ§ÃƒÂ£o.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## DecisÃƒÂ£o de acesso Ã¢â‚¬â€ endereÃƒÂ§o em fulfillment por fornecedor

- **DecisÃƒÂ£o do usuÃƒÂ¡rio:** manter o endereÃƒÂ§o visÃƒÂ­vel ao fornecedor quando ele expede diretamente ao cliente.
- **EvidÃƒÂªncia de fluxo:** o dispatch Dimona ÃƒÂ© construÃƒÂ­do com nome/endereÃƒÂ§o de entrega (`lib/supplier-production-dispatch.ts`); o fornecedor tambÃƒÂ©m pode operar o job e atualizar rastreio sob escopo de pedido prÃƒÂ³prio. Os endpoints de detalhe jÃƒÂ¡ retornam `shippingAddress` dentro de `operationalContext`.
- **Limite de acesso:** `canReadProductionOrder` exige um ÃƒÂºnico `supplierId` igual ao ator fornecedor; pedidos multi-supplier sÃƒÂ£o negados. `production_operator` e `platform_admin` mantÃƒÂªm escopo global operacional.
- **ConclusÃƒÂ£o:** o comportamento atual corresponde ÃƒÂ  decisÃƒÂ£o. O contrato foi atualizado. MinimizaÃƒÂ§ÃƒÂ£o/retencao do endereÃƒÂ§o em logs de integraÃƒÂ§ÃƒÂ£o segue adiada ÃƒÂ  auditoria de persistÃƒÂªncia/privacidade; nenhum log/store foi alterado.

## Onda Ã¢â‚¬â€ minimizaÃƒÂ§ÃƒÂ£o das respostas de produÃƒÂ§ÃƒÂ£o e despacho

- **Achado confirmado por revisÃƒÂ£o independente:** `POST /production-jobs/:id/start` devolvia `OrderRecord` completo e registro bruto de dispatch no sucesso e na falha `502`; `/ship` tambÃƒÂ©m devolvia `OrderRecord` completo. Os detalhes GET igualmente serializavam payload bruto de request/response do fornecedor. O pedido contÃƒÂ©m `customerId`, total e repartiÃƒÂ§ÃƒÂ£o de valores; dispatch guarda endereÃƒÂ§o/nome e payload arbitrÃƒÂ¡rio do provedor. A UI de produÃƒÂ§ÃƒÂ£o apenas aguarda as mutaÃƒÂ§ÃƒÂµes e recarrega a fila.
- **DecisÃƒÂ£o preservada:** o endereÃƒÂ§o continua disponÃƒÂ­vel no `operationalContext` de detalhe apenas dentro do escopo de fulfillment jÃƒÂ¡ aprovado. A reduÃƒÂ§ÃƒÂ£o desta onda remove campos pessoais/financeiros e payload externo redundantes, sem alterar as fontes de dados.
- **CorreÃƒÂ§ÃƒÂ£o:** projeÃƒÂ§ÃƒÂ£o comum de dispatch retorna somente `{provider, status}` nas respostas de mutaÃƒÂ§ÃƒÂ£o e detalhe; start/ship retornam do pedido apenas `{orderId, status}`. O corpo de falha de despacho deixa de devolver detalhe e payload bruto.
- **Limite:** stores, logs e retenÃƒÂ§ÃƒÂ£o de payloads nÃƒÂ£o foram alterados; minimizar/expurgar endereÃƒÂ§o em persistÃƒÂªncia e logs permanece para fase final de persistÃƒÂªncia/privacidade. NÃƒÂ£o alterei integraÃƒÂ§ÃƒÂ£o externa nem reconciliaÃƒÂ§ÃƒÂ£o financeira.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## ValidaÃƒÂ§ÃƒÂ£o integrada das ondas atuais

- `npm run check` (ESLint + TypeScript): PASS apÃƒÂ³s os ajustes de escopo de suporte e feedback de elegibilidade de obra.
- `git diff --check` nos arquivos desta revisÃƒÂ£o: PASS; somente avisos informativos de normalizaÃƒÂ§ÃƒÂ£o CRLF/LF.
- NÃƒÂ£o foram executados testes automatizados, browser, runtime ou chamadas de API nesta validaÃƒÂ§ÃƒÂ£o.

## Onda Ã¢â‚¬â€ feedback acionÃƒÂ¡vel para prÃƒÂ©-requisitos de obra

- **Achado confirmado por revisÃƒÂ£o independente:** o backend bloqueia `create_artwork` quando faltam nome artÃƒÂ­stico ou bio/manifesto e retorna `missingFields`; o formulÃƒÂ¡rio de artista apresentava manifesto como opcional sem explicar o gate, e a tela convertia todo `422` em erro de asset/metadados.
- **CorreÃƒÂ§ÃƒÂ£o:** a tela agora lÃƒÂª o erro de elegibilidade, nomeia os campos faltantes e oferece link para completar o cadastro. O formulÃƒÂ¡rio de cadastro explicita que o manifesto sÃƒÂ³ ÃƒÂ© necessÃƒÂ¡rio para enviar obras, sem transformÃƒÂ¡-lo em requisito geral de inscriÃƒÂ§ÃƒÂ£o.
- **Limite:** validaÃƒÂ§ÃƒÂ£o e consentimento continuam no servidor; a mensagem da interface ÃƒÂ© orientaÃƒÂ§ÃƒÂ£o, nÃƒÂ£o autorizaÃƒÂ§ÃƒÂ£o.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ reconciliaÃƒÂ§ÃƒÂ£o de contratos, escopo e projeÃƒÂ§ÃƒÂµes

- **Suporte:** a rota de Ã¢â‚¬Å“EscalaÃƒÂ§ÃƒÂµesÃ¢â‚¬Â apontava para a fila administrativa de impact reviews, que nÃƒÂ£o ÃƒÂ© autorizada para suporte e ultrapassava o escopo aprovado. O card foi removido e a rota antiga redireciona para tickets. Matriz de papÃƒÂ©is, jornadas, rotas e mapa do cÃƒÂ³digo agora descrevem o escopo real: tickets, pedido e produÃƒÂ§ÃƒÂ£o/envio.
- **Campanhas:** lista e leitura de produtos agora aplicam a projeÃƒÂ§ÃƒÂ£o compartilhada que oculta `budget` de quem nÃƒÂ£o tem acesso financeiro. Admin e dono comunitÃƒÂ¡rio continuam recebendo o orÃƒÂ§amento; curadoria mantÃƒÂ©m acesso a `progressivePriceRule` para anÃƒÂ¡lise de impacto de growth.
- **Contratos API:** corrigida a semÃƒÂ¢ntica de autenticaÃƒÂ§ÃƒÂ£o do contexto de suporte (`401` sem ator; `403` com papel indevido), removida resposta 404 sem correspondÃƒÂªncia no handler, documentado o 413 dos endpoints de resposta de ticket/obra/campanha e detalhados os filtros e escopos de `GET /api/artworks`.
- **Limites:** nenhuma mudanÃƒÂ§a em pagamentos ou stores/persistÃƒÂªncia. Os dados financeiros de campanha seguem visÃƒÂ­veis somente na projeÃƒÂ§ÃƒÂ£o autorizada. A rota antiga de escalaÃƒÂ§ÃƒÂµes mantÃƒÂ©m compatibilidade por redirect.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Achado P2 Ã¢â‚¬â€ identificador interno na vitrine pÃƒÂºblica

- **EvidÃƒÂªncia:** o resumo/contexto enviado ÃƒÂ  interface de loja pÃƒÂºblica incluÃƒÂ­a `organizationId`; `ShopPageView` o imprimia como Ã¢â‚¬Å“OrganizaÃƒÂ§ÃƒÂ£o Ã¢â‚¬Â¦Ã¢â‚¬Â, sem utilidade para a decisÃƒÂ£o de compra.
- **CorreÃƒÂ§ÃƒÂ£o:** substituÃƒÂ­do o selo tÃƒÂ©cnico Ã¢â‚¬Å“OrganizaÃƒÂ§ÃƒÂ£o Ã¢â‚¬Â¦Ã¢â‚¬Â por Ã¢â‚¬Å“ColeÃƒÂ§ÃƒÂ£o de campanhaÃ¢â‚¬Â. O DTO mantÃƒÂ©m `organizationId` porque `ProductCard` e `ProductInteractive` o transferem para os metadados da linha adicionada ao carrinho; remover esse campo exige revisar contrato e consumidores do carrinho/checkout, reservado ÃƒÂ  revisÃƒÂ£o final de commerce/pagamentos. O identificador deixou de ser mostrado como texto ao visitante.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Achado P1 condicionado Ã¢â‚¬â€ segredo e cookie de sessÃƒÂ£o em Vercel Preview

- **EvidÃƒÂªncia:** `isProductionLikeEnvironment()` nÃƒÂ£o considera o valor `preview` de `VERCEL_ENV`; a polÃƒÂ­tica de sessÃƒÂ£o usava essa classificaÃƒÂ§ÃƒÂ£o para permitir o segredo fixo de desenvolvimento sem `AUTH_SESSION_SECRET` e para decidir `Secure` no cookie, caso esse seja o ÃƒÂºnico marcador do ambiente. A documentaÃƒÂ§ÃƒÂ£o oficial confirma que `VERCEL_ENV` existe em build/runtime e assume `preview` para deployments Preview ([Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)). As fixtures demo jÃƒÂ¡ estÃƒÂ£o desabilitadas nesse valor, mas isso nÃƒÂ£o impede a assinatura de tokens forjados se o RBAC estiver ativo e o segredo estiver ausente.
- **CorreÃƒÂ§ÃƒÂ£o:** a polÃƒÂ­tica de sessÃƒÂ£o agora classifica Vercel Preview como production-like apenas para segredo/cookie: exige `AUTH_SESSION_SECRET` e marca os cookies como `Secure`. O classificador compartilhado, stores e comportamento de persistÃƒÂªncia nÃƒÂ£o foram alterados.
- **Limite:** nÃƒÂ£o hÃƒÂ¡ evidÃƒÂªncia das variÃƒÂ¡veis configuradas no hosting; logo, a exposiÃƒÂ§ÃƒÂ£o real do Preview publicado permanece UNKNOWN. VerificaÃƒÂ§ÃƒÂ£o de configuraÃƒÂ§ÃƒÂ£o/deploy precisa ocorrer no ambiente.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Achado P2 Ã¢â‚¬â€ enumeraÃƒÂ§ÃƒÂ£o de pedidos ao abrir ticket

- **EvidÃƒÂªncia:** `POST /api/tickets` respondia `404` quando `orderId` nÃƒÂ£o existia e `403` quando existia, mas era de outro cliente. Isso permitia distinguir IDs vÃƒÂ¡lidos de invÃƒÂ¡lidos.
- **CorreÃƒÂ§ÃƒÂ£o:** pedido inexistente e pedido fora do escopo do cliente agora usam `404 not_found`; o `403 forbidden` permanece para papÃƒÂ©is incompatÃƒÂ­veis. A UI de suporte nÃƒÂ£o depende da distinÃƒÂ§ÃƒÂ£o.
- **Contrato:** atualizado com a resposta uniforme e o limite de corpo de 32 KiB jÃƒÂ¡ aplicado no handler.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Triagem de fronteiras externas e matriz de rotas Ã¢â‚¬â€ sem novos bypasses confirmados

- RevisÃƒÂµes independentes de redirects, uploads/conteÃƒÂºdo pÃƒÂºblico e rotas nÃƒÂ£o financeiras nÃƒÂ£o confirmaram novos bypasses. O caminho de afiliado valida o destino na criaÃƒÂ§ÃƒÂ£o e novamente antes do redirect; o retorno do login fica limitado a caminhos internos. JSON-LD e Analytics jÃƒÂ¡ usam serializaÃƒÂ§ÃƒÂ£o segura para o contexto auditado.
- `POST /api/admin/impact-reviews/:id/approve|reject` ainda lÃƒÂª JSON sem limite de bytes. **Adiado:** o helper compartilhado atua tambÃƒÂ©m em Payout, Refund e Chargeback; limitar a requisiÃƒÂ§ÃƒÂ£o neste handler cruza uma superfÃƒÂ­cie financeira congelada. Retomar na fase final junto ao contrato e ÃƒÂ s proteÃƒÂ§ÃƒÂµes dessas aÃƒÂ§ÃƒÂµes.
- **Redirects:** a rota `/af/:slug` ja usa `Location` relativo, e `/c/:campaignId/shop` foi alinhada ao mesmo padrao. A origem do Host/forwarded-host aceita pelo proxy/hosting continua UNKNOWN; nao ha evidencia de exploit em deploy.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ reconciliaÃƒÂ§ÃƒÂ£o de contratos de identidade e catÃƒÂ¡logo

- **Identidade/sessÃƒÂ£o:** handler de login aceita senha de 4 a 1024 caracteres para compatibilidade legada e e-mail de 4 a 254; cadastro novo exige senha de 6 a 1024, nome de 3 a 200, e-mail vÃƒÂ¡lido atÃƒÂ© 254, `draft` objeto nÃƒÂ£o-array e `termsAccepted` boolean obrigatÃƒÂ³rio. Contratos agora incluem esses limites e os tetos de corpo de 16 KiB/erro 413. Preview e segredo obrigatÃƒÂ³rio tambÃƒÂ©m foram explicitados.
- **Cadastro autenticado:** PATCH `registration/me` tem teto de 16 KiB; resposta 413 foi acrescentada ao contrato. Sem alteraÃƒÂ§ÃƒÂ£o do comportamento do handler.
- **CatÃƒÂ¡logo:** `POST /api/catalog-items` tem teto de 128 KiB; contrato agora registra 413 e o caso condicional 403 com `detail=terms_not_accepted` quando gate `industry_base` estÃƒÂ¡ ativo.
- **Cobertura:** revisÃƒÂµes read-only independentes de auth e catÃƒÂ¡logo/arte/campanha confirmaram as regras do cÃƒÂ³digo para as seÃƒÂ§ÃƒÂµes examinadas. A conversÃƒÂ£o geral de mojibake continua separada: exige reconciliaÃƒÂ§ÃƒÂ£o por seÃƒÂ§ÃƒÂ£o e nÃƒÂ£o deve ser automatizada sobre o documento inteiro.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ alinhamento do login legado e remoÃƒÂ§ÃƒÂ£o de guard duplicado

- **Login:** o backend preserva senha mÃƒÂ­nima de 4 caracteres para identidades legadas; o formulÃƒÂ¡rio exigia 6 e impedia a submissÃƒÂ£o. O campo agora aceita 4Ã¢â‚¬â€œ1024 caracteres, alinhado ao handler, e limita e-mail a 254, tambÃƒÂ©m conforme o servidor. O cadastro novo continua exigindo senha de 6.
- **AutorizaÃƒÂ§ÃƒÂ£o de produÃƒÂ§ÃƒÂ£o:** `canOperateProduction` repetia literalmente o predicado de `canAccessProductionWorkspace` e nÃƒÂ£o tinha consumidores no repositÃƒÂ³rio. Removida a exportaÃƒÂ§ÃƒÂ£o nÃƒÂ£o utilizada; rotas continuam usando o guard de workspace existente.
- **Risco nÃƒÂ£o alterado:** `POST /api/auth/register` revela existÃƒÂªncia de e-mail com `409 email_already_exists`. Rate limit na borda permanece UNKNOWN; decidir entre feedback explÃƒÂ­cito de UX e resposta genÃƒÂ©rica como parte de polÃƒÂ­tica conjunta de abuso/privacidade, sem limitador local em memÃƒÂ³ria.
- **DÃƒÂ­vida P3 registrada:** os parsers de filtros de status/papel da fila de cadastro estÃƒÂ£o duplicados em `registrations.ts` e `registrations-export.ts`, embora hoje coincidam. A consolidaÃƒÂ§ÃƒÂ£o pode ser feita quando a ÃƒÂ¡rea mudar; sem divergÃƒÂªncia funcional demonstrada, nÃƒÂ£o foi ampliada nesta correÃƒÂ§ÃƒÂ£o.
- **SeguranÃƒÂ§a HTTP:** a revisÃƒÂ£o confirmou cabeÃƒÂ§alhos bÃƒÂ¡sicos e CSP ausente, jÃƒÂ¡ anotado como pendÃƒÂªncia. CSP `Report-Only` e verificaÃƒÂ§ÃƒÂ£o dos headers efetivamente servidos dependem de runtime/hosting; sem polÃƒÂ­tica local segura comprovada para scripts inline/Analytics, nÃƒÂ£o foi aplicada CSP bloqueante.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ revisÃƒÂ£o de cadeia de CI e limite de escopo financeiro

- **SeguranÃƒÂ§a confirmada:** workflow usa evento `pull_request`, permissÃƒÂ£o `contents: read`, Actions pinadas por SHA e remove a credencial do checkout em `RUNNER_TEMP` antes de `npm ci`/scripts. O corpo do PR ÃƒÂ© gravado por `printf '%s'`; nomes de arquivos usam delimitador NUL e `execFileSync`, sem execuÃƒÂ§ÃƒÂ£o shell dos valores. RevisÃƒÂ£o independente nÃƒÂ£o achou injeÃƒÂ§ÃƒÂ£o ou exposiÃƒÂ§ÃƒÂ£o nova nesta trilha.
- **Gate reservado:** `alert:critical`, executado pelo workflow em todo evento, consulta readiness de credenciais de providers e configuraÃƒÂ§ÃƒÂ£o `PAYMENT_PERSISTENCE`/`DATABASE_URL`. `provider-config` tambÃƒÂ©m lÃƒÂª `.env` e `.tmp-store/payment-connectors.json`. O comando nÃƒÂ£o foi executado; rever ou separar esse gate do CI geral somente na fase final de pagamentos/persistÃƒÂªncia.
- **Limite:** inspeÃƒÂ§ÃƒÂ£o estÃƒÂ¡tica local; workflow remoto, secrets, arquivos de ambiente de CI e comportamento do runner permanecem sem validaÃƒÂ§ÃƒÂ£o externa.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## ReavaliaÃƒÂ§ÃƒÂ£o do drift Next.js / ESLint config

- **Estado atual:** lock e instalaÃƒÂ§ÃƒÂ£o tÃƒÂªm `next@15.5.19`, `eslint-config-next@16.0.8`; `npm ls next eslint-config-next --depth=0` nÃƒÂ£o reporta peer dependency invÃƒÂ¡lida. A versÃƒÂ£o 16 declara peers ESLint `>=9` e TypeScript `>=3.3.1`, sem peer de Next. `npm run check` passou com o conjunto atual.
- **Compatibilidade de configuraÃƒÂ§ÃƒÂ£o:** `eslint.config.mjs` consome o flat config v16. A distribuiÃƒÂ§ÃƒÂ£o v15.5.19 expÃƒÂµe `index.js` legado CommonJS com `extends` e `plugins`; downgrade isolado pode quebrar a forma importada. A documentaÃƒÂ§ÃƒÂ£o do Next 15 orienta adaptar config legado com `FlatCompat`; a documentaÃƒÂ§ÃƒÂ£o atual recomenda alinhar as versÃƒÂµes de Next e `eslint-config-next` ([Next 15 ESLint config](https://nextjs.org/docs/15/app/api-reference/config/eslint), [guia oficial de ESLint](https://nextjs.org/docs/app/api-reference/config/eslint), [manifest v15.5.19](https://github.com/vercel/next.js/blob/v15.5.19/packages/eslint-config-next/package.json)).
- **DecisÃƒÂ£o desta onda:** sem incompatibilidade concreta demonstrada, nÃƒÂ£o alterar dependÃƒÂªncias. Alinhamento exige escolher entre migrar config para FlatCompat e validar lint ou planejar upgrade separado do framework; manter como dÃƒÂ­vida P3 de toolchain, sem combinar com pagamentos/banco.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Fronteira servidor/cliente Ã¢â‚¬â€ dependÃƒÂªncia Node removida

- **EvidÃƒÂªncia:** o componente client `Header` importa `ROLE_LABEL` e `sortRolesForUi` de `lib/role-scope.ts`; esse mÃƒÂ³dulo importava `isProductionLikeEnvironment` por `lib/mysql-runtime.ts`, que depende de mÃƒÂ³dulos Node (`fs`, `path`, `crypto`) e lÃƒÂª `DATABASE_URL`. NÃƒÂ£o foi encontrada evidÃƒÂªncia de serializaÃƒÂ§ÃƒÂ£o de segredo para o bundle; o risco confirmado era a dependÃƒÂªncia indevida de cÃƒÂ³digo de servidor no grafo cliente, com possÃƒÂ­vel falha de build/bundling.
- **CorreÃƒÂ§ÃƒÂ£o:** `role-scope.ts` agora importa o classificador diretamente de `lib/runtime-environment.ts`, mÃƒÂ³dulo compartilhado sem dependÃƒÂªncias Node. Comportamento e contratos de papÃƒÂ©is mantidos.
- **RevisÃƒÂ£o de exposiÃƒÂ§ÃƒÂ£o:** ÃƒÂºnico `NEXT_PUBLIC_*` encontrado ÃƒÂ© `NEXT_PUBLIC_GA_ID`, enviado intencionalmente ao componente Analytics. Nenhuma exposiÃƒÂ§ÃƒÂ£o adicional confirmada em props/HTML na superfÃƒÂ­cie examinada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ acesso de curadoria ao catÃƒÂ¡logo operacional

- **Achado confirmado:** `canManageCatalog` e as APIs de catÃƒÂ¡logo autorizam `curator`/`platform_admin`, e a matriz de papÃƒÂ©is atribui catÃƒÂ¡logo e campanhas ÃƒÂ  curadoria; porÃƒÂ©m `isAllowedAdminPath` bloqueava `/admin/catalog` para curator, ocultando tambÃƒÂ©m o item de navegaÃƒÂ§ÃƒÂ£o derivado dessa regra.
- **CorreÃƒÂ§ÃƒÂ£o:** liberado `/admin/catalog` para `curator` na regra central de acesso a rotas administrativas. A navegaÃƒÂ§ÃƒÂ£o herda a mesma regra; APIs seguem validando permissÃƒÂ£o no servidor. A matriz de papÃƒÂ©is foi alinhada ao caminho executÃƒÂ¡vel.
- **RevisÃƒÂ£o de achado candidato:** suporte nÃƒÂ£o tem acesso efetivo ÃƒÂ  fila de cadastros: a matriz atual restringe leitura e lembretes a `platform_admin`, e o layout admin exige RBAC configurado. As verificaÃƒÂ§ÃƒÂµes diretas em handlers foram cruzadas com a permission matrix antes de descartar o alerta de acesso.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ indicadores filtrados e metadata de categoria

- **Descoberta funcional:** Header desktop, menu mobile, rodapÃƒÂ© e rotas de categoria usam a taxonomia real; `/shop` valida `category`/`segment`, aplica os filtros ao catÃƒÂ¡logo publicado e permite limpar o estado vazio. Nenhum atalho sem efeito foi confirmado.
- **Achado confirmado:** os indicadores Ã¢â‚¬Å“Itens visÃƒÂ­veisÃ¢â‚¬Â, Ã¢â‚¬Å“Categorias ativasÃ¢â‚¬Â e Ã¢â‚¬Å“Linhas ativasÃ¢â‚¬Â usavam o conjunto total recebido, enquanto a grade/contador refletiam os filtros ativos. Agora os trÃƒÂªs indicadores sÃƒÂ£o calculados sobre `filteredProducts`.
- **Achado SEO confirmado:** `/category/[slug]` definia title/description prÃƒÂ³prios, mas herdava `openGraph` e `twitter` da home e nÃƒÂ£o declarava canonical. O title incluÃƒÂ­a Ã¢â‚¬Å“Universo RuahÃ¢â‚¬Â e recebia novamente o sufixo de marca do template global.
- **CorreÃƒÂ§ÃƒÂ£o:** a pÃƒÂ¡gina de categoria agora usa `createPublicPageMetadata` com nome simples, descriÃƒÂ§ÃƒÂ£o e canonical `/category/{slug}`; o helper define metadados Open Graph e Twitter alinhados ÃƒÂ  pÃƒÂ¡gina e imagem pÃƒÂºblica compartilhada. A categoria recebe um ÃƒÂºnico sufixo de marca no title final.
- **Escopo:** sem mudanÃƒÂ§a da taxonomia, comportamento de filtros, sitemap, checkout, pagamento ou persistÃƒÂªncia. Canonical para filtros query-only em `/shop` continua `/shop`, conforme a indexaÃƒÂ§ÃƒÂ£o da loja completa.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ coerÃƒÂªncia da ediÃƒÂ§ÃƒÂ£o autenticada de cadastro

- **Achado confirmado:** para cadastro existente com status `active`, a tela abria novamente as personas; o PATCH de cadastro exige persona igual ao papel ativo (`403 forbidden_role_context`). A resposta era convertida em erro genÃƒÂ©rico.
- **CorreÃƒÂ§ÃƒÂ£o:** cadastro existente passa diretamente para ediÃƒÂ§ÃƒÂ£o da persona persistida; a etapa nÃƒÂ£o oferece retorno ÃƒÂ  seleÃƒÂ§ÃƒÂ£o de outra persona. O erro de contexto de papel recebe mensagem explÃƒÂ­cita. Seletor de papel agora apresenta erro acessÃƒÂ­vel se a API negar a troca; o servidor mantÃƒÂ©m sua regra fail-closed.
- **Contrato ainda inadequado, adiado:** a tela/PATCH autenticado ainda exigem e enviam uma senha, mas o handler nÃƒÂ£o verifica nem altera a senha da identidade. Resolver isso exige separar contrato de perfil da completude de onboarding e revisar a regra de status `blocked`/`paused`; essa mudanÃƒÂ§a foi deixada para a fase de estado/autenticaÃƒÂ§ÃƒÂ£o persistida, sem alterar o contrato nesta onda.
- **Riscos ainda UNKNOWN:** nÃƒÂ£o hÃƒÂ¡ evidÃƒÂªncia do rate limiting efetivo no hosting; o `409 email_already_exists` possibilita enumeraÃƒÂ§ÃƒÂ£o no nÃƒÂ­vel do handler; a confianÃƒÂ§a em `x-forwarded-for` depende de validaÃƒÂ§ÃƒÂ£o do runtime/proxy. Os GET de sessÃƒÂ£o/cadastro agora declaram `Cache-Control: private, no-store`; comportamento efetivo em hospedagem continua sem teste de runtime.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## ReavaliaÃƒÂ§ÃƒÂ£o de projeÃƒÂ§ÃƒÂµes pÃƒÂºblicas e inventÃƒÂ¡rio de contratos

- **Candidato revisado Ã¢â‚¬â€ `organizationId` da campanha:** `lib/shop-products.ts` inclui o campo no resumo/contexto serializado para a loja; `ProductCard` e `ProductInteractive` o copiam para metadados da linha no carrinho. Portanto, a hipÃƒÂ³tese inicial de campo sem consumidor nÃƒÂ£o procede. NÃƒÂ£o removido: alterar/remover exige revisar atribuiÃƒÂ§ÃƒÂ£o e contrato do carrinho/pedido na fase final de commerce/checkout/persistÃƒÂªncia. O valor nÃƒÂ£o ÃƒÂ© exibido como texto pÃƒÂºblico.
- **ProjeÃƒÂ§ÃƒÂµes conferidas:** `GET /api/catalog-items` usa allowlist e sÃƒÂ³ retorna itens publicados ao pÃƒÂºblico; campanha pÃƒÂºblica usa summary/produtos allowlist, oculta orÃƒÂ§amento e nÃƒÂ£o inclui produtos de campanhas inativas; `/api/artworks` recorta a fila por papel/autor com RBAC; `/af/:slug` valida destino interno; GET de sessÃƒÂ£o/cadastro retorna apenas estado do ator autenticado. RevisÃƒÂ£o independente nÃƒÂ£o confirmou exposiÃƒÂ§ÃƒÂ£o adicional neste recorte.
- **Lacuna documental corrigida:** o contrato agora descreve `POST /api/affiliate/links/:id/activate` e `/pause` (papel, ownership, transiÃƒÂ§ÃƒÂµes, idempotÃƒÂªncia de mesmo estado, erros e auditoria); a classificaÃƒÂ§ÃƒÂ£o parcial tambÃƒÂ©m lista o escopo. ConversÃƒÂµes e efeitos de atribuiÃƒÂ§ÃƒÂ£o continuam na fase reservada.
- **Escopo:** sem mudanÃƒÂ§a de API, dados, atribuiÃƒÂ§ÃƒÂ£o, carrinho, pagamento ou persistÃƒÂªncia.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ cache de respostas autenticadas e retenÃƒÂ§ÃƒÂ£o local de endereÃƒÂ§os

- **Achado confirmado:** `GET /api/auth/session` e `GET /api/auth/registration/me` nÃƒÂ£o definiam polÃƒÂ­tica de cache na resposta; um consumidor da sessÃƒÂ£o (`artist/portfolio`) tambÃƒÂ©m usava o helper de GET sem `cache: no-store`. A projeÃƒÂ§ÃƒÂ£o do cadastro pode conter CPF/CNPJ e outros dados pessoais.
- **CorreÃƒÂ§ÃƒÂ£o:** ambos os GET agora enviam `Cache-Control: private, no-store` em respostas autenticadas e nÃƒÂ£o autenticadas. O contrato API foi alinhado; conteÃƒÂºdo e autorizaÃƒÂ§ÃƒÂ£o da resposta permanecem iguais.
- **RevisÃƒÂ£o independente de armazenamento cliente:** endereÃƒÂ§os completos salvos manualmente sÃƒÂ£o mantidos em `localStorage` sob chave por `userId` e permanecem apÃƒÂ³s logout; endereÃƒÂ§os derivados do histÃƒÂ³rico vÃƒÂªm de `/api/orders` e reaparecem ao recarregar, mas nÃƒÂ£o sÃƒÂ£o gravados no storage. A lista oferece exclusÃƒÂ£o somente para entradas salvas; remover uma entrada derivada sÃƒÂ³ a oculta atÃƒÂ© novo carregamento.
- **Achado funcional confirmado:** endereÃƒÂ§os derivados de pedidos podiam receber a estrela/selo de principal embora `persist` gravasse somente endereÃƒÂ§os salvos e o checkout lesse somente esse catÃƒÂ¡logo. A lista agora reserva a aÃƒÂ§ÃƒÂ£o principal a endereÃƒÂ§os salvos, mantÃƒÂ©m entradas derivadas sem selo e explicita que editar uma delas permite salvar uma cÃƒÂ³pia para reutilizar; checkout, pedidos e persistÃƒÂªncia nÃƒÂ£o foram alterados.
- **DecisÃƒÂ£o do usuÃƒÂ¡rio:** manter endereÃƒÂ§os salvos atÃƒÂ© exclusÃƒÂ£o manual. A tela agora esclarece que endereÃƒÂ§os salvos manualmente ficam neste navegador e nÃƒÂ£o sÃƒÂ£o sincronizados entre dispositivos; o logout nÃƒÂ£o limpa esses dados.
- **PendÃƒÂªncia:** endereÃƒÂ§os derivados de pedidos nÃƒÂ£o podem ser ocultados de forma duradoura sem definir fonte/persistÃƒÂªncia para a preferÃƒÂªncia; a exclusÃƒÂ£o de endereÃƒÂ§o derivado continua fora de escopo. A persistÃƒÂªncia server-side segue reservada ÃƒÂ  fase final de banco.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ mensagem de conflito no cadastro

- **Achado confirmado por revisÃƒÂ£o independente:** `POST /api/auth/register` retorna `409 email_already_exists`, mas a tela mostrava a mensagem de troca de e-mail verificada, que pertence ao PATCH autenticado. O conflito explÃƒÂ­cito continua permitindo inferir se o e-mail jÃƒÂ¡ tem conta.
- **CorreÃƒÂ§ÃƒÂ£o de UX:** o cadastro nÃƒÂ£o autenticado agora orienta a pessoa a entrar na conta existente; o cadastro autenticado preserva a mensagem especÃƒÂ­fica de alteraÃƒÂ§ÃƒÂ£o de e-mail. A resposta/contrato do servidor permanece inalterado.
- **DecisÃƒÂ£o tÃƒÂ©cnica para o fluxo atual:** preservar `409 email_already_exists` porque impede duplicar identidade e nÃƒÂ£o existe confirmaÃƒÂ§ÃƒÂ£o/recuperaÃƒÂ§ÃƒÂ£o de conta capaz de completar um cadastro existente; a UI orienta a pessoa a entrar. `user-identity-store.ts` usa store local/fixtures demo quando MySQL estÃƒÂ¡ desabilitado fora de produÃƒÂ§ÃƒÂ£o, ou MySQL quando `PAYMENT_PERSISTENCE=mysql`; a configuraÃƒÂ§ÃƒÂ£o ativa do ambiente nÃƒÂ£o foi inspecionada. O `409` ainda permite enumeraÃƒÂ§ÃƒÂ£o, que precisa ser reavaliada antes de exposiÃƒÂ§ÃƒÂ£o pÃƒÂºblica com fluxo de verificaÃƒÂ§ÃƒÂ£o e proteÃƒÂ§ÃƒÂ£o de taxa na borda.
- **Rate limit/WAF (revalidado):** leitura independente confirmou ausencia de limiter local, middleware/proxy conhecido ou dependencia direta; `express-rate-limit` e transitivo sem uso. Login/cadastro/tickets/busca tem limites por requisicao/autorizacao, nao limite de volume observado. `x-forwarded-for` aparece como metadado de auditoria, nao identidade/autoridade. WAF/CDN e confianca no proxy permanecem UNKNOWN; nao criar contador em memoria em ambiente multi-instancia.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Triagem Ã¢â‚¬â€ handlers JSON ainda sem limite de bytes

- **Inventario JSON historico:** `request.json()` foi encontrado em affiliate links/conversions, provider recipients, payout/refund/payment, auth elevations, orders e chargeback webhook; os endpoints de auth elevations foram posteriormente migrados para leitores com teto, conforme ondas abaixo. Os demais domÃ­nios seguem excluidos.
- **DecisÃƒÂ£o de escopo:** conversÃƒÂµes e recipients sÃƒÂ£o financeiros/atribuiÃƒÂ§ÃƒÂ£o; pedidos sÃƒÂ£o checkout e dependem de persistÃƒÂªncia; payout/refund/payment/elevation/webhook integram operaÃƒÂ§ÃƒÂµes financeiras. A criaÃƒÂ§ÃƒÂ£o de `ReferralLink` foi o ÃƒÂºnico candidato parcialmente isolÃƒÂ¡vel, mas cria a entidade base de atribuiÃƒÂ§ÃƒÂ£o usada por `/af/:slug` e conversÃƒÂµes; permanece reservada ao domÃƒÂ­nio de atribuiÃƒÂ§ÃƒÂ£o/comissÃƒÂ£o, conforme a fase jÃƒÂ¡ registrada. NÃƒÂ£o hÃƒÂ¡ outro handler remanescente claramente independente para limitar nesta onda.
- **Capacidade existente:** `lib/json-request.ts` jÃƒÂ¡ implementa leitura limitada por bytes e mapeamento `413/422`; nenhum parser novo nem limitador em memÃƒÂ³ria foi criado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ cache de respostas pessoais e operacionais

- **RevisÃƒÂ£o independente:** respostas de sucesso de `GET /api/admin/registrations`, `/api/tickets`, `/api/tickets/:id`, `/api/support/orders/:orderId/context`, `/api/shipments/:orderId` e `/api/production-jobs/:id` retornavam dados pessoais, mensagens, rastreio ou endereÃƒÂ§o sem `Cache-Control` explÃƒÂ­cito. AusÃƒÂªncia de header, por si sÃƒÂ³, nÃƒÂ£o prova que Next armazene a resposta; o comportamento de browser/intermediÃƒÂ¡rios no hosting permanece sem runtime.
- **CorreÃƒÂ§ÃƒÂ£o:** criado `lib/http-cache.ts` com `PRIVATE_NO_STORE_HEADERS`; os seis endpoints aplicam `Cache-Control: private, no-store` somente ÃƒÂ s respostas de sucesso. Os GET de sessÃƒÂ£o/cadastro foram alinhados ao mesmo header compartilhado. Payloads, guards, escopos e persistÃƒÂªncia nÃƒÂ£o mudaram.
- **Contrato:** `docs/API_CONTRACTS.md` registra a polÃƒÂ­tica para cada rota afetada. GET de pedidos, pagamentos, payouts, refunds, comissÃƒÂµes e projeÃƒÂ§ÃƒÂµes financeiras foram excluÃƒÂ­dos desta onda.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ cobertura restante de cache para projeÃƒÂ§ÃƒÂµes internas

- **RevisÃƒÂ£o complementar independente:** `GET /api/artworks`, projeÃƒÂ§ÃƒÂµes internas de `/api/catalog-items`, `/api/campaigns`, `/api/campaigns/:id`, `/api/campaigns/:id/products`, `/api/production-jobs` e `/api/admin/matrix-audit` tambÃƒÂ©m retornavam dados privados/operacionais sem header explÃƒÂ­cito.
- **CorreÃƒÂ§ÃƒÂ£o:** as respostas internas de sucesso agora compartilham `PRIVATE_NO_STORE_HEADERS`. A projeÃƒÂ§ÃƒÂ£o pÃƒÂºblica de `GET /api/catalog-items` permanece sem alteraÃƒÂ§ÃƒÂ£o; `/api/campaigns/:id/public` tambÃƒÂ©m permanece pÃƒÂºblica. Payload, escopo por papel e persistÃƒÂªncia nÃƒÂ£o mudaram.
- **Adiado para fase financeira/atribuiÃƒÂ§ÃƒÂ£o:** `GET /api/admin/impact-reviews` e notificaÃƒÂ§ÃƒÂµes misturam payouts, refunds e chargebacks; `GET /api/affiliate/links` e inteligÃƒÂªncia de fornecedores incluem conversÃƒÂµes, receita ou mÃƒÂ©tricas brutas. Orders e demais APIs de pagamento/checkout tambÃƒÂ©m nÃƒÂ£o foram modificadas.
- **Limite da evidÃƒÂªncia:** a ausÃƒÂªncia de `Cache-Control` nÃƒÂ£o prova armazenamento pelo Next; os headers explÃƒÂ­citos protegem respostas privadas contra cache de navegador/intermediÃƒÂ¡rios. Efeito no hosting permanece sem runtime.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ cadastro e navegaÃƒÂ§ÃƒÂ£o acessÃƒÂ­veis em mobile

- **Achado crÃƒÂ­tico:** a persona FAROL nÃƒÂ£o apresentava campo de e-mail, embora o payload enviasse `draft.email` e o contrato do servidor exigisse e-mail vÃƒÂ¡lido; o envio falhava com `422`. O campo obrigatÃƒÂ³rio foi incluÃƒÂ­do com validaÃƒÂ§ÃƒÂ£o alinhada ao servidor.
- **Cadastro:** botÃƒÂµes de persona agora anunciam seleÃƒÂ§ÃƒÂ£o com `aria-pressed`; campos de e-mail tÃƒÂªm limite de 254 caracteres e `autocomplete` adequado. Em `409 email_already_exists`, a interface mantÃƒÂ©m o conflito explÃƒÂ­cito e oferece acesso direto ao login. Como nÃƒÂ£o foi encontrado fluxo de recuperaÃƒÂ§ÃƒÂ£o/verificaÃƒÂ§ÃƒÂ£o que conclua uma aÃƒÂ§ÃƒÂ£o sem revelar existÃƒÂªncia, nÃƒÂ£o foi trocada a resposta por mensagem genÃƒÂ©rica; o risco de enumeraÃƒÂ§ÃƒÂ£o e a necessidade de polÃƒÂ­tica de abuso na borda continuam registrados.
- **NavegaÃƒÂ§ÃƒÂ£o responsiva:** o seletor de papel, com label acessÃƒÂ­vel e erro anunciado, tambÃƒÂ©m estÃƒÂ¡ disponÃƒÂ­vel no menu mobile. A navegaÃƒÂ§ÃƒÂ£o administrativa agora oferece links horizontais filtrados pela mesma regra central de visibilidade em telas abaixo de `lg`; a navegaÃƒÂ§ÃƒÂ£o desktop reaproveita essa lista e anuncia a pÃƒÂ¡gina atual.
- **CatÃƒÂ¡logo de endereÃƒÂ§os:** erros de carregamento passam a ser anunciados como alertas e o botÃƒÂ£o de remoÃƒÂ§ÃƒÂ£o tem nome acessÃƒÂ­vel. RetenÃƒÂ§ÃƒÂ£o local atÃƒÂ© exclusÃƒÂ£o manual permanece conforme decisÃƒÂ£o do usuÃƒÂ¡rio.
- **Limites:** revisÃƒÂ£o estÃƒÂ¡tica independente; nÃƒÂ£o foram executados testes de browser, fluxos reais de cadastro, requests, build ou runtime. A origem operacional ativa dos dados (fixture local versus MySQL) nÃƒÂ£o foi inspecionada nesta onda; exclusividade de e-mail ÃƒÂ© preservada pelo handler existente.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ consistÃƒÂªncia de autorizaÃƒÂ§ÃƒÂ£o e respostas privadas

- **Achado confirmado:** a polÃƒÂ­tica de sessÃƒÂ£o jÃƒÂ¡ classificava `VERCEL_ENV=preview` como ambiente pÃƒÂºblico, mas `lib/access-control.ts` usava o classificador base sem essa condiÃƒÂ§ÃƒÂ£o para ativar RBAC e decidir o fallback por `x-actor-id`/`x-actor-role`. Se Preview nÃƒÂ£o tivesse outra variÃƒÂ¡vel de produÃƒÂ§ÃƒÂ£o-like, isso poderia deixar guards de papel inativos e permitir identidade fornecida por header caso `ALLOW_HEADER_ACTOR_FALLBACK=true`. ConfiguraÃƒÂ§ÃƒÂ£o efetiva do hosting permanece UNKNOWN.
- **CorreÃƒÂ§ÃƒÂ£o:** `isRbacActive()` e a decisÃƒÂ£o de fallback em `getActorFromRequest()` agora usam `isProductionLikeSessionEnvironment()`, sem ampliar o classificador compartilhado utilizado pelos stores/banco. Admin APIs continuam exigindo `RBAC_ACTIVE=true` explicitamente e falham fechadas sem essa configuraÃƒÂ§ÃƒÂ£o.
- **Privacidade HTTP:** `GET /api/production-jobs/by-order/:orderId`, `GET /api/audit-logs` e `POST /api/tickets/:id/reply` agora enviam `Cache-Control: private, no-store` nas respostas de sucesso que incluem contexto operacional, logs ou histÃƒÂ³rico de ticket; contratos foram alinhados.
- **Suporte:** erros de consulta sÃƒÂ£o anunciados e distinguem sessÃƒÂ£o ausente (`401`) de papel sem permissÃƒÂ£o (`403`); removida orientaÃƒÂ§ÃƒÂ£o falsa de que recarregar renova a sessÃƒÂ£o.
- **DÃƒÂ­vida registrada:** `GET /api/audit-logs` nÃƒÂ£o tem limite padrÃƒÂ£o e retorna todo o histÃƒÂ³rico ao admin; paginaÃƒÂ§ÃƒÂ£o/limite exige decisÃƒÂ£o de contrato e deve ser avaliada separadamente, sem ampliar a superfÃƒÂ­cie financeira de `finance_admin`. A regra de estados editÃƒÂ¡veis de campanhas continua duplicada entre cliente e domÃƒÂ­nio; nÃƒÂ£o havia divergÃƒÂªncia funcional demonstrada e nÃƒÂ£o foi criada nova abstraÃƒÂ§ÃƒÂ£o nesta onda.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ coerÃƒÂªncia de jornadas e contratos de estado

- **Atendimento:** a tela de contexto de pedido tambÃƒÂ©m orientava recarregar para renovar sessÃƒÂ£o e misturava `401`/`403`; agora distingue autenticaÃƒÂ§ÃƒÂ£o de permissÃƒÂ£o, anuncia erros, nomeia o campo de resposta e informa estado ocupado no botÃƒÂ£o. Sem mudanÃƒÂ§a de API ou persistÃƒÂªncia.
- **Fornecedor e produÃƒÂ§ÃƒÂ£o:** o dashboard prometia status de pagamento, gestÃƒÂ£o de devoluÃƒÂ§ÃƒÂµes e confirmaÃƒÂ§ÃƒÂ£o de entrega sem suporte nas pÃƒÂ¡ginas/rotas atuais. A descriÃƒÂ§ÃƒÂ£o agora corresponde ÃƒÂ  consulta operacional existente. O indicador Ã¢â‚¬Å“Capacidade AtualÃ¢â‚¬Â era `inProgress / jobs.length`; foi substituÃƒÂ­do pela contagem direta Ã¢â‚¬Å“Jobs em produÃƒÂ§ÃƒÂ£oÃ¢â‚¬Â, sem inferir capacidade inexistente.
- **MÃƒÂ¡quinas de estado:** cÃƒÂ³digo confirma que cliente responder a ticket `resolved` o reabre para `open`; `docs/STATE_MACHINES.md` agora registra a transiÃƒÂ§ÃƒÂ£o e remove a proibiÃƒÂ§ÃƒÂ£o contraditÃƒÂ³ria. A mÃƒÂ¡quina de catÃƒÂ¡logo agora inclui `pending_review` e sua transiÃƒÂ§ÃƒÂ£o para `ready`, validada contra criaÃƒÂ§ÃƒÂ£o, guard de revisÃƒÂ£o pendente/rejeitada e store.
- **Incompletudes sem mudanÃƒÂ§a de cÃƒÂ³digo:** a mÃƒÂ¡quina de obras documenta `archived` e reenvio que o tipo/rotas nÃƒÂ£o implementam. A produÃƒÂ§ÃƒÂ£o declara `ready_to_ship`, `issue_reported` e `cancelled`, mas nÃƒÂ£o oferece transiÃƒÂ§ÃƒÂµes/aÃƒÂ§ÃƒÂµes alcanÃƒÂ§ÃƒÂ¡veis; resolver exige decisÃƒÂ£o de produto e revisar integraÃƒÂ§ÃƒÂ£o com pedido/comissÃƒÂµes, portanto segue reservado atÃƒÂ© separar dependÃƒÂªncias de persistÃƒÂªncia/financeiras.
- **Visibilidade pÃƒÂºblica:** o usuÃƒÂ¡rio decidiu ocultar dados atÃƒÂ© a campanha estar ativa. A projeÃƒÂ§ÃƒÂ£o compartilhada agora retorna apenas `state` e mensagem genÃƒÂ©rica para campanha inativa; a pÃƒÂ¡gina pÃƒÂºblica nÃƒÂ£o mostra metadados, ÃƒÂ© `noindex,follow` e oferece sÃƒÂ³ um link ao catÃƒÂ¡logo geral. `GET /api/campaigns/:id/public` e o contrato foram alinhados. A pÃƒÂ¡gina pÃƒÂºblica ainda grava `campaign.public_viewed` no log por visita, dependÃƒÂªncia da trilha de auditoria/retensÃƒÂ£o reservada. The former generic route/noindex note is historical; user decision and current 404 behavior are recorded below.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## DecisÃƒÂ£o aplicada Ã¢â‚¬â€ metadados pÃƒÂºblicos de campanhas

- **DecisÃƒÂ£o do usuÃƒÂ¡rio:** campanhas nÃƒÂ£o ativas devem retornar somente estado e mensagem genÃƒÂ©rica atÃƒÂ© ficarem ativas.
- **ImplementaÃƒÂ§ÃƒÂ£o verificada:** `getPublicCampaignDetail()` agora usa uniÃƒÂ£o discriminada: `inactive` e `not_found` contÃƒÂªm somente estado/mensagem; somente `active` inclui resumo, vitrine e produtos. `/api/campaigns/:id/public` usa a projeÃƒÂ§ÃƒÂ£o compartilhada. A pÃƒÂ¡gina `/c/:campaignId` exibe conteÃƒÂºdo genÃƒÂ©rico e `noindex` nos estados nÃƒÂ£o ativos. `resolveShopCampaign()` tambÃƒÂ©m retorna `campaignSummary: null`, `campaignContext: null` e nÃƒÂ£o repassa o ID solicitado quando inativa; `/shop?campaignId=...` nÃƒÂ£o recebe nome, organizaÃƒÂ§ÃƒÂ£o, regra de preÃƒÂ§o nem contexto de campanha.
- **Contrato:** `docs/API_CONTRACTS.md` e `docs/API_ROUTE_CLASSIFICATION.md` foram alinhados ao comportamento confirmado.
- **Limite:** `/c/:campaignId` ainda registra visita no store de auditoria; a intenÃƒÂ§ÃƒÂ£o/retensÃƒÂ£o desse efeito segue registrada para a trilha de auditoria/persistÃƒÂªncia e nÃƒÂ£o foi alterada.
- **IntegraÃƒÂ§ÃƒÂµes nÃƒÂ£o financeiras:** o cliente Dimona agora valida a URL base: HTTPS ÃƒÂ© obrigatÃƒÂ³rio, exceto HTTP loopback local; URL com credenciais, query ou fragmento ÃƒÂ© rejeitada antes do envio da chave. O Google Analytics registra somente `pathname` na navegaÃƒÂ§ÃƒÂ£o SPA, sem query strings. O contrato de idempotÃƒÂªncia do provedor e os payloads pessoais gravados em logs/store permanecem para revisÃƒÂ£o conjunta da persistÃƒÂªncia.
- **ConteÃƒÂºdo editorial pendente:** `/journal` apresenta tÃƒÂ­tulos, trechos e tempo de leitura, mas nÃƒÂ£o existe rota nem conteÃƒÂºdo integral para abrir esses textos. NÃƒÂ£o inventei material editorial; definir autoria/conteÃƒÂºdo e se o produto serÃƒÂ¡ um journal de leitura ou uma pÃƒÂ¡gina de destaques antes de concluir essa jornada.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ prÃƒÂ©-requisitos ao vincular produtos em campanhas

- **Achado confirmado:** `POST /api/campaigns/:id/products` chamava a validaÃƒÂ§ÃƒÂ£o para `manage_campaign_products`, mas essa aÃƒÂ§ÃƒÂ£o nÃƒÂ£o tinha campos associados em `lib/registration-action-requirements.ts`; o fallback vazio permitia que `community_manager` sem `organizationName` ou `responsibleName` adicionasse produtos, contrariando o contrato jÃƒÂ¡ registrado.
- **CorreÃƒÂ§ÃƒÂ£o mÃƒÂ­nima:** a aÃƒÂ§ÃƒÂ£o agora exige os mesmos dois campos cadastrais jÃƒÂ¡ exigidos para criar/submeter campanha, alÃƒÂ©m do aceite `industry_base` validado pelo fluxo compartilhado. A remoÃƒÂ§ÃƒÂ£o de produto continua sem gate de aceite, conforme a regra de reduÃƒÂ§ÃƒÂ£o de atividade.
- **Limite:** sem mudanÃƒÂ§as em rotas, payloads, contratos externos ou persistÃƒÂªncia; a validaÃƒÂ§ÃƒÂ£o ainda depende da fonte de cadastro existente. Nenhum fluxo financeiro foi tocado.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ escopo de fornecedor e precisÃƒÂ£o de informaÃƒÂ§ÃƒÂµes operacionais

- **Fornecedor em pedidos compartilhados:** revisÃƒÂ£o independente confirmou que a lista de pedidos e o detalhe de status retornavam estados globais de pedido/produÃƒÂ§ÃƒÂ£o/envio embora filtrassem os itens para o fornecedor. Agora os estados agregados sÃƒÂ£o `null` quando o fornecedor nÃƒÂ£o possui todas as linhas; a carteira mantÃƒÂ©m somente suas linhas e informa que o status geral estÃƒÂ¡ oculto, enquanto a fila de expediÃƒÂ§ÃƒÂ£o exclui pedidos compartilhados sem estado atribuÃƒÂ­vel. O mesmo predicado estrito ÃƒÂ© usado pelo guard de operaÃƒÂ§ÃƒÂ£o de produÃƒÂ§ÃƒÂ£o. Nenhuma fonte de pedido/persistÃƒÂªncia foi alterada.
- **Contrato de campanhas:** a implementaÃƒÂ§ÃƒÂ£o jÃƒÂ¡ limitava POST e DELETE de vÃƒÂ­nculo a 32 KiB. `docs/API_CONTRACTS.md` agora registra `413` e os gates/erros observados; os campos de cadastro para vincular produto tambÃƒÂ©m foram corrigidos conforme a decisÃƒÂ£o por aÃƒÂ§ÃƒÂ£o.
- **InformaÃƒÂ§ÃƒÂ£o e interface operacionais:** a Central de Ajuda agora direciona a tÃƒÂ©cnica de estampa e os cuidados de lavagem ÃƒÂ  ficha especÃƒÂ­fica do produto, sem afirmar durabilidade genÃƒÂ©rica. A descriÃƒÂ§ÃƒÂ£o do dashboard de `production_operator` corresponde ÃƒÂ  fila, status e bloqueios existentes. Na fila, Ã¢â‚¬Å“Alertas de SincroniaÃ¢â‚¬Â virou Ã¢â‚¬Å“Resumo da filaÃ¢â‚¬Â e Ã¢â‚¬Å“Fulfillment AtivoÃ¢â‚¬Â virou Ã¢â‚¬Å“Fila de produÃƒÂ§ÃƒÂ£oÃ¢â‚¬Â, alinhando os rÃƒÂ³tulos aos dados efetivamente exibidos.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda Ã¢â‚¬â€ seguranca de origem e feedback verdadeiro de mutacoes

- **CSRF confirmado por revisao de codigo:** `SameSite=Lax` reduz CSRF cross-site, mas nao garante protecao contra origem same-site (por exemplo, subdominio controlado). `POST /api/campaigns/:id/close` altera campanha autenticada por cookie sem validar `Origin`/`Sec-Fetch-Site`; o risco real depende da configuracao de dominio/hosting.
- **Correcao:** helper `lib/csrf-protection.ts` agora rejeita mutacoes autenticadas por cookie quando `Origin` nao corresponde a origem da requisicao ou `Sec-Fetch-Site` presente nao e `same-origin`. Login/cadastro exigem `Origin` mesmo sem cookie anterior. A guarda foi aplicada explicitamente a 32 handlers nao financeiros de sessao/conta, termos, tickets, campanhas, obras, catalogo, producao e operacoes administrativas; nao foi adicionada ao guard compartilhado nem a handlers de checkout/pagamento/atribuicao.
- **Contrato:** `docs/API_CONTRACTS.md` registra o erro `403 csrf_rejected`, metodos/escopos protegidos e superficies excluidas desta fase.
- **Feedback e acessibilidade:** filas de curadoria, campanhas e producao anunciam erros com `role=alert`. Mutacao e recarga foram separadas: falha de GET posterior informa que a acao concluiu e a lista esta desatualizada. Falhas ambiguas de mutacao instruem conferir o estado antes de repetir; isso evita afirmar falha apos resultado incerto, especialmente no despacho de producao.
- **Escopo historico da onda de CSRF:** naquela onda a guarda nao cobriu auth elevations, afiliados/atribuicao, Impact Review, ops-alerts, pedidos/checkout nem endpoints financeiros. Ondas posteriores adicionaram guards isolados a Impact Review e auth/elevations; a semantica financeira dessas operacoes permanece fora. Um webhook de chargebacks sem verificacao de assinatura foi apontado anteriormente e segue reservado para fase financeira.
- **Premissa runtime pendente:** validar antes do deploy que a URL da requisicao preserva a origem pÃºblica atrÃ¡s do proxy/hosting e confirmar se hÃ¡ clientes legÃ­timos autenticados por cookie sem Origin; o helper rejeita essas mutaÃ§Ãµes por padrÃ£o.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - coerencia entre jornadas publicas e gates de validacao

- **Revalidacao busca/Guia, P2 condicional corrigido:** a busca ja usa o catalogo publicado, mas o Guia ainda escolhia `BRAND_PRODUCT_SEEDS` e oferecia CTA direto para `/product/:id`; essa rota retorna notFound se o ID nao existir ou nao estiver publicado. O Guia agora consulta a busca publica existente por nome e exige correspondencia exata de `catalogItemId` antes de habilitar a PDP. Fechar limpa a verificacao e aborta a consulta; reabrir exige nova confirmacao. Sem correspondencia/erro, rotula como inspiracao e oferece o catalogo geral. Nenhum endpoint, store, schema ou persistencia foi alterado. Revisao independente e `npm run check` passaram. Risco residual seguro: item publicado cujo nome divergiu do seed pode nao aparecer na busca e cair no catalogo geral; endpoint publico por ID poderia remover esse falso negativo.
- **Metodos:** tres revisoes independentes, somente leitura, cobrindo auth/RBAC nao financeiro, navegacao/conteudo publico e scripts/CI. Os agentes nao alteraram arquivos nem executaram testes.
- **Autorizacao mista, P2 adiado:** `finance_admin` pode consultar e atualizar alertas `impact_review_notify.*` em `/api/admin/ops-alerts` e recebe no cockpit metricas de campanhas, suporte, producao e fornecedores. A matriz de reviews ja limita esse papel a `payout_finance`, mas a resposta mistura dominios. O cockpit tambem le stores financeiros e operacionais. Como ambas as superficies cruzam persistencia e finanÃ§as, nao foram alteradas nesta fase; revalidar e separar para platform_admin (visao total) e finance_admin (somente financeiro) na fase reservada.
- **Busca e publicacao, achado historico revalidado abaixo:** a busca e o CTA transacional do Guia agora exigem itens/IDs do catalogo publicado; a consulta real permanece sujeita ao estado do catalogo em runtime. A verificacao por nome pode gerar fallback seguro se o item publicado tiver sido renomeado. Sitemap estatico `/product/1` continua separado e pendente da fase de dados/runtime.
- **Sitemap, P2 condicional:** `app/sitemap.ts` fixa `/product/1` e categorias sem consultar registros publicados; a rota de produto rejeita item ausente/nao publicado e categorias podem ficar vazias. Gerar URLs a partir do catalogo publico indexavel exige validar a fonte atual; adiado junto da verificacao de persistencia.
- **Journal, P2 de produto/editorial:** `/journal` mostra cards com titulo, trecho e tempo de leitura, mas nao ha rota de artigo nem links para abrir o conteudo. Nao criar texto ficticio: decidir se os cards sao artigos completos ou destaques estaticos e definir o destino editorial antes de corrigir.
- **Achados reprovados na integracao:** a suspeita de divergencia no filtro mobile de Acessorios nao se confirma na fonte UTF-8: `MobileMenu.tsx` codifica `AcessÃ³rios`, igual a `CATALOG_CATEGORIES`; nao alterar.
- **Gate de PR, bloqueio confirmado e mantido:** `premerge.mjs` executa `check -> pr:gate -> pr:impact`; `impact-check.mjs` exige `qa:coreops` para `orders_ops`, mas o alias exercita pedidos, checkout/webhook e persistencia. O gate fica fail-closed e a prova permanece para a fase final, sem executar QA de pedidos/pagamentos/persistencia.
- **Cobertura de validacao, P2 de governanca (estado revalidado em 2026-10-30):** o workflow executa cinco suites unitarias/contratuais, `check` em PR e push, build e quatro GETs de disponibilidade; nao invoca suites de mutacao/RBAC abrangentes. `impact-check` exige os checks-base para diff nao vazio e reporta `unmappedFiles`; `static_baseline_only` e somente baseline, nunca prova de cobertura funcional. Projetar matriz de gates por dominio sem ativar suites que cruzem pagamentos/persistencia. `git diff --check` permanece validacao local separada, nao etapa do workflow.
- **Compatibilidade de QA em POSIX (revalidada):** aliases QA que usam `set VAR=value&&` sao especificos de `cmd.exe` e nao recebem as variaveis esperadas se invocados por bash/Linux. O workflow versionado atual nao chama esses aliases; portanto, nao ha quebra ativa do CI confirmada por esse motivo. Muitos aliases incluem DB/pagamento e continuam fora de qualquer migracao nesta fase. Corrigir os runbooks para nao sugerirem portabilidade Linux; migracao futura exige classificar cada alias e seu dominio.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Correcao - rotulo do link de medidas no rodape

- **Achado confirmado:** o item "Medidas nos produtos" apontava para `/shop`, que nao oferece um guia de medidas; a informacao de tamanho e contextualizada na ficha individual do produto.
- **Correcao aplicada:** o rotulo foi alterado para "Explorar catalogo", mantendo `/shop` como destino; revisao independente confirmou que a rota apresenta produtos publicados e filtros de categoria/linha.
- **Escopo:** um texto no rodape; nenhuma mudanca em rotas, catalogo, dados, pagamentos ou persistencia. O diff do arquivo contem outras alteracoes anteriores desta auditoria, revisadas separadamente.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
## Onda - encerramento de sessao e medicao SPA

- **Logout P2 corrigido:** `UserContext.logout()` agora retorna sucesso apenas apos DELETE 2xx ou GET `/api/auth/session` confirmar explicitamente sessao ausente. Em falha/ambiguidade, preserva o estado conectado; `/account` e `/login` anunciam que a sessao pode continuar ativa e permitem retry. Revisor independente confirmou o fluxo e que nenhuma alteracao de persistencia foi introduzida.
- **Google Analytics corrigido:** o codigo inicializava a tag uma vez por script e novamente por pathname, podendo gerar page views repetidos. Agora configura uma vez com `send_page_view:false`, emite um evento inicial e eventos explicitos quando o pathname muda; `page_location` inclui somente origem + pathname, sem query/hash. Revisor independente confirmou a deduplicacao local no fluxo normal.
- **Dependencia externa GA4:** a configuracao da propriedade nao foi inspecionada. Se Enhanced Measurement estiver emitindo page views em mudancas do historico, pode duplicar os eventos SPA e enviar URL/referrer com query. Desativar history-based page views na propriedade quando usar a trilha manual e verificar um page_view por rota em DebugView/Network antes de depender dos dados.
- **Privacidade/consentimento GA:** o script e global quando `NEXT_PUBLIC_GA_ID` existe; requisito de consentimento e comportamento publicado nao foram verificados. Nao declarar conformidade/inconformidade legal sem regra da propriedade e ambiente.
- **Integracao Dimona, risco condicionado:** o endpoint base vem de configuracao de servidor, nao de input publico; o cliente atual exige HTTPS (exceto loopback local), rejeita credenciais/query/hash e aplica timeout de 15 s. Uma base externa privilegiada mal configurada pode direcionar chave e dados de pedido a outro host; fetch ainda segue redirects. Nao foi alterado sem confirmar o contrato oficial de hosts da API de pedidos. Verificar allowlist/base URL e comportamento de redirect na fase de integracoes operacionais, sem executar chamada externa nesta auditoria.
- **Role routes:** auditoria independente de layouts, namespace guards, dashboards e APIs nao financeiras nao encontrou acesso por papel indevido, loop de redirect ou destino interno negado no escopo conferido.
- **CSP:** ausencia de Content-Security-Policy e hardening futuro, nao vulnerabilidade exploravel demonstrada; implementar report-only requer inventario de scripts/hosts e validacao em staging.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.
- **Redirecionamentos internos:** auditoria independente nao encontrou open redirect nos destinos analisados. `isSafeInternalPath` rejeita URL externa, protocol-relative e barra invertida; login restringe `returnTo` a `/account` e descendentes; `/af/:slug` revalida o alvo persistido antes de redirecionar.
- **Host header condicionado:** o achado anterior citava `/af/:slug` e `/c/:campaignId/shop`. A rota `/af` foi corrigida antes; nesta onda `/c` tambem passou a emitir `Location` relativo. Configuracao de proxy/hosting segue sem validacao externa, portanto o risco de deploy nao foi confirmado.

## Correcao de continuidade - prioridade da auditoria sistÃªmica

- **Conflito confirmado:** `docs/ACTIVE_FRONT.md`, `docs/NEXT_SESSION_TRIGGER.md`, `.agents/session-state.json` e `docs/AI_AGENTS_ROUTING_MATRIX.md` ainda encaminhavam o trabalho para readiness de outbox/pagamento ou para uma frente de auditoria antiga. Isso contrariava a prioridade humana atual: auditar todo o projeto, deixando pagamentos e banco para a fase final.
- **Roteador:** o `audit_360` anterior incluia pagamento/webhook; `coherence_audit` tambem incluia dados/persistencia sem respeitar a reserva. O plano `systemic_nonpayment_audit` agora cobre brief e roteamento por pedido, com exclusoes explicitas de pagamento, banco, schema, migrations e detalhes de persistencia.
- **SincronizaÃ§Ã£o normativa:** `ACTIVE_FRONT.md`, `NEXT_SESSION_TRIGGER.md` e a leitura atual em `AI_AGENTS_ROUTING_MATRIX.md` agora indicam `FRONT_SYSTEMIC_AUDIT_NONFINANCIAL`; evidÃªncias de pagamento/outbox anteriores foram preservadas como histÃ³rico.
- **Espelho operacional:** a escrita inicial em `.agents/session-state.json` foi bloqueada pelo perfil padrao; apos revisao de acesso autorizada, o espelho foi sincronizado com `FRONT_SYSTEMIC_AUDIT_NONFINANCIAL`, preservando `completed` e historico de pagamento como evidencia anterior. JSON foi relido e parseado sem erro.
- **Validacao:** o roteador, executado sem --write-state, selecionou systemic_nonpayment_audit, listou as exclusoes e confirmou stateWritten=false; npm run check passou (ESLint + TypeScript) e git diff --check passou, com avisos informativos CRLF/LF. Nenhum teste foi executado.

## Onda - conta, cadastro e limites administrativos nao financeiros

> **Reconciliacao em 2026-10-30:** os tres achados abaixo sobre senha no PATCH, bloqueio de cliente e acesso ao perfil sao registros historicos, ja superados. O contrato de edicao nao recebe senha, a UI oferece `Meu perfil`/`Revisar meu perfil` e o aviso nao afirma bloqueio de checkout/suporte. Evidencia atual em `lib/registration-contract.ts`, `app/api/auth/registration/me/route.ts`, `app/register/page.tsx`, `app/account/layout.tsx` e `app/account/page.tsx`; a correcao esta registrada em `Correcao nao financeira - perfil e revisoes administrativas` abaixo. A lacuna do texto/versao dos termos continua pendente de conteudo aprovado; a falha parcial entre cadastro e aceite permanece reservada para a fase de persistencia.

- **Cadastro autenticado, P2 confirmado:** `/register` reusa o schema de criacao para PATCH, requer e envia `password` (`app/register/page.tsx:295-307`; `lib/registration-contract.ts:19-27`), mas `app/api/auth/registration/me/route.ts:65-100` nao atualiza credencial. Isso forca o usuario a enviar senha sem finalidade para editar perfil. Separar contrato de edicao do cadastro e manter troca de senha em fluxo proprio com verificacao.
- **Completude de cliente, P2 confirmado:** `app/account/page.tsx:132-135` afirma que cadastro incompleto pode bloquear checkout e suporte, mas `lib/registration-action-requirements.ts:6-16` define pre-requisitos por acao apenas para artista e community manager; nao foi localizado gate equivalente de customer/checkout/suporte. A mensagem tambem nao oferece link de correcao. Alinhar texto e CTA a pre-requisitos realmente aplicados.
- **Acesso ao perfil, P2 confirmado:** `/register` apresenta modo de edicao, mas `CUSTOMER_NAV_ITEMS` em `app/account/layout.tsx:12-17` nao inclui perfil; o aviso de incompletude tambem nao direciona para a tela. Adicionar caminho de navegacao claro.
- **Aceite de termos, lacuna confirmada:** cadastro/edicao aponta para `/policies`, enquanto a API grava tipo e versao de termo. O usuario nao ve o texto/versao efetivamente vinculados ao aceite. Complementa o achado legal existente; verificar fonte exibida e vinculacao de versao antes de declarar resolvido.
- **Reserva de persistencia:** PATCH grava cadastro antes de consultar/gravar aceite (`app/api/auth/registration/me/route.ts:91-120`). Falha entre essas operacoes pode deixar efeitos parciais; nao inspecionar stores nem alterar nesta fase. Reconciliar atomicidade/status de consentimento na fase final de persistencia.
- **Impact Review, achado historico superado:** a leitura do handler neste inventario antigo apontava ausÃªncia de guarda e limites. O estado atual foi corrigido posteriormente: `lib/admin-api/impact-reviews.ts:185-198,237-250` verifica origem antes de autenticar/ler corpo, limita JSON a 16 KiB e motivo a 4.000 caracteres; ver correÃ§Ã£o registrada abaixo. A validacao da origem efetivamente vista atras do proxy segue pendente de runtime.
- **Sem vazamento cross-role demonstrado:** revisao administrativa nao confirmou leaks nas superficies nao financeiras examinadas. O suposto bloqueio do curator em `/admin/catalog` foi refutado pela fonte atual: `lib/role-routing/access-routing.ts` permite explicitamente `/admin/catalog` e subrotas para curator; nao registrar como bug.
- **Pontos positivos verificados:** GET de cadastro usa sessao e projecao allowlist; PATCH valida origem, sessao, papel/persona e impede troca de email de login sem verificacao. Falha de hydration nao permite salvar dados desatualizados.
- **Metodo:** revisoes independentes read-only; sem testes, chamadas de API, runtime, banco ou alteracoes para esta onda.
## Correcao nao financeira - perfil e revisoes administrativas

- **PATCH de cadastro:** criado validador separado para edicao sem campo `password`; a tela omite o input e nao envia senha. O fluxo de completude considera credencial ja estabelecida pela sessao autenticada. Criacao de conta continua exigindo senha. E-mail de login permanece imutavel neste PATCH e requer verificacao separada.
- **Navegacao de perfil:** conta cliente ganhou item `Meu perfil` e o aviso de dados pendentes agora tem CTA `Revisar meu perfil`; a mensagem nao afirma bloqueios de checkout/suporte sem gate correspondente.
- **Impact Review:** mutacoes approve/reject agora validam mesma origem, limitam corpo JSON a 16 KiB e `reason` a 4.000 caracteres. Approve preserva corpo omitido opcional; JSON `null`, arrays e tipos invalidos retornam `422`. O contrato global e a secao de endpoint agora incluem a guarda, `401`, `403`, `413` e `422` coerentes.
- **Revisao independente:** revisora de seguranca confirmou a ordem da guarda, autenticacao/autorizacao, preservacao da opcionalidade, efeitos sobre store/audit/notificacao e correcao do caso null. A mutacao precede notificacao; falha de notificacao ainda pode retornar erro depois da decisao persistida, comportamento anterior nao alterado.
- **Nao alterado/adiado:** texto e versao legal exibidos ao usuario ainda precisam de fonte autoritativa de conteudo; status de cadastro continua sendo dica, enquanto a decisao humana anterior exige gates por acao. Possivel parcialidade entre salvar cadastro e aceite depende de persistencia e fica para a fase final. Nenhum pagamento, schema, migration ou store de banco foi modificado.
- **Validacao:** `npm run check` (ESLint + TypeScript) passou; `git diff --check` passou com avisos informativos de normalizacao CRLF/LF. Nenhum teste foi adicionado ou executado.
## Correcao nao financeira - filtros e navegacao da loja

- **Filtros combinados:** botao de segmento preserva agora `activeCategory` ao atualizar `segment`; filtros continuam combinados por AND e a escolha de categoria ja preservava o segmento. Corrige a assimetria em `components/shop/ShopPageView.tsx`.
- **Linha autoral consistente:** Footer agora rotula o atalho como `Linha autoral` e usa `segment=Customizada`, igual a Header desktop e menu mobile. A categoria independente `Autoral` continua disponivel no filtro da loja.
- **Achado descartado por evidencia:** a alegacao de que o link desktop `Acessorios` usava outro literal foi rejeitada. Leitura dos code points em UTF-8 confirma `Acessorios` com U+00F3 idÃªntico entre Header, MobileMenu, Footer e `CATALOG_CATEGORIES`; nao mudar a taxonomia.
- **Campanha:** links da vitrine levam ao contexto de campanha e limitam produtos aos itens publicados vinculados; nenhum mismatch de rota foi encontrado.
- **Breadcrumb PDP:** o breadcrumb `Colecoes` volta para `/shop` sem preservar filtro. Registro como P3/decisao de experiencia, nao corrigido: o destino pode intencionalmente representar catalogo geral; o botao Voltar do navegador preserva a navegacao/filtros conforme fluxo SPA observado no codigo.
- **Validacao desta correcao:** `npm run check` (ESLint + TypeScript) passou; `git diff --check` passou, com avisos informativos de normalizacao CRLF/LF. Sem testes, browser ou runtime.
## Onda - endurecimento isolado de elevacao de privilegio

- **Revisao de seguranca:** `POST /api/auth/elevations` aceitava mutacao autenticada por cookie sem validar origem e lia JSON sem limite. Revisao independente confirmou lacuna e ausencia de consumidor de interface identificado.
- **Correcao de transporte:** aplicados `sameOriginMutationErrorResponse` e leitor JSON limitado a 16 KiB. Sem cookie, o fallback de ator por header em dev/QA permanece compatÃ­vel; nenhuma regra de papel, risco, estado ou persistencia da elevacao foi alterada.
- **Validacao de contrato:** campos obrigatorios agora rejeitam strings vazias apos `trim`, incluindo `action` e `reason`, conforme os campos minimos da politica de elevacao. Mantidos os status `401`, `403`, `422`, `201` e `202`; adicionados `403 csrf_rejected` e `413 payload_too_large`.
- **Limite de escopo:** a elevacao e financeira-adjacente; esta intervencao se limita ao transporte e integridade dos campos minimos. Fluxos de payout/refund/chargeback, stores, banco, schema e migracoes permanecem reservados para a fase final.
- **Validacao:** `npm run check` e `git diff --check` executados apos a alteracao; sem testes automatizados ou runtime.

## Onda - consistencia de preco exibido e fila de cadastros

- **PDP, P2 corrigido:** `components/commerce/ProductInteractive.tsx` fabricava um preco riscado de `price * 1.4` e selo "Oferta atual" quando `perUnitDelta` era zero, embora o preco-base do catalogo seja igual ao preco atual. A PDP agora omite a comparacao e o selo sem desconto real; descontos progressivos continuam exibidos quando a composicao calcula delta positivo.
- **Filtro de papel, P2 corrigido:** listagem e exportacao de cadastros tinham parsers divergentes do tipo canonico e ignoravam filtros `curator` e `affiliate`. Ambos agora validam pelo type guard compartilhado `isUserRole`, cobrindo todo o enum sem duplicar a lista.
- **Mutacao de cadastro, P2/P3 corrigido:** `PATCH /api/admin/registrations/:userId/actions` tinha guarda de origem no wrapper, mas lia JSON sem teto e aceitava `reason` sem maximo. O handler agora limita corpo a 16 KiB e motivo a 4.000 caracteres; mantÃ©m minimo de 5 caracteres, RBAC, status e efeitos de negocio.
- **Contrato:** `docs/API_CONTRACTS.md` registra os filtros, limites e respostas `413/422`.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` apos as alteracoes; nenhum teste automatizado, browser ou runtime foi executado.

## Revisao de CSP e qualidade de entrega - evidencia atualizada

- **CSP, P2 hardening mantido em aberto:** `next.config.ts:48-60` define outros headers de seguranca, mas nao CSP. Inventario read-only confirmou scripts inline do Next/Google Analytics e JSON-LD (`components/analytics/GoogleAnalytics.tsx`, `components/home/HomePage.tsx`, `components/product/ProductPageView.tsx`, `app/category/[slug]/page.tsx`), alem de atributos style inline em componentes e uso de `motion`.
- **Estrategia candidata:** Next.js 15 documenta nonce por request no middleware, enviado em headers de requisicao e resposta e aplicado aos scripts do framework; a integracao precisaria passar nonce ao GA/JSON-LD quando aplicavel. A mesma documentacao informa que nonce torna paginas dinamicas e afeta otimizacao estatica/ISR/cache CDN. Portanto nao aplicar CSP bloqueante global sem teste em browser/staging e avaliacao do impacto de cache. Fonte oficial consultada: https://nextjs.org/docs/15/app/guides/content-security-policy
- **Estado/verificacao:** `next.config.ts` ja cobre nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy e HSTS em runtime production-like. Header efetivamente servido em hosting, origem do proxy/CDN e telemetria de violacoes CSP permanecem UNKNOWN. Nenhuma mudanca de CSP foi feita nesta onda.
- **Qualidade de entrega:** revisao independente confirmou que lacunas do `impact-check`, ausencia de testes comportamentais no workflow e comandos QA com sintaxe Windows em runner Ubuntu ja estao registradas nas secoes anteriores; nenhum novo item corrigivel sem dominios excluidos foi encontrado. Limpeza de credenciais no workflow foi verificada contra o comportamento documentado do actions/checkout v7.0.1.
- **Proximo passo:** preparar CSP Report-Only com coleta observavel e validar headers, scripts, estilos, imagens, Analytics, renderizacao estatica e cache em staging antes de promover politica bloqueante. Sem deploy/runtime nesta fase.

## Complemento de seguranca - decisoes de elevacao

- **Lacuna confirmada por leitura de codigo:** `POST /api/auth/elevations/:id/approve` e `POST /reject` nao verificavam origem em requests autenticadas por cookie e faziam `request.json()` sem limite. Isso deixava incompleto o hardening de transporte do endpoint de criacao da mesma familia.
- **Correcao restrita ao transporte/contrato:** aplicados guard de mesma origem e limite JSON de 16 KiB; `rationale` agora aceita apenas texto nao vazio apos `trim`, ate 4.000 caracteres. Mantidos papÃ©is, logica de decisao, transicoes, status de sucesso/conflito e chamadas de persistencia existentes.
- **Duplicacao evitada:** aprovacao e rejeicao compartilham `lib/privilege-elevation-contract.ts` para teto e validacao da justificativa.
- **Contrato:** `docs/API_CONTRACTS.md` documenta `403 csrf_rejected`, `413 payload_too_large`, `422 validation_error` e preservacao de `401/403/409/200`.
- **Revisao independente:** confirmou ordem CSRF/auth/body, compatibilidade do fallback header em dev/QA, preservacao de papeis/transicoes/status e ausencia de mudanca de dominio.
- **Limite de fase:** estas rotas podem habilitar privilegios financeiros, mas a alteracao nao muda payout, refund, pagamentos, regras de risco ou stores; somente reduz CSRF e abuso de corpo nas rotas de elevacao. A auditoria funcional/financeira continua reservada.
- **Validacao:** `npm run check` e `git diff --check` apos a alteracao; sem testes automatizados, browser, runtime ou inspeÃ§Ã£o de stores.

## Jornada PDP/carrinho - disponibilidade e identidade da variante

- **Achado P1/P2 confirmado por revisao de UI:** os dados do catalogo criam variantes com `variantId`, `label`, `price`, `image` e `inStock`; fixtures e bootstrap mostram rotulos combinados como cor/tamanho. A PDP escolhe um variantId inicial com estoque, mas apresenta seletores independentes a partir de `colorImages` e `sizeOptions`. Ao trocar a cor, atualiza imagem/especificacao visual sem atualizar variantId/label/preco; ao adicionar, o carrinho recebe ID de outra combinacao. A validacao de pedido recebe variantId e nao recebe a cor/tamanho selecionada, criando possibilidade de compra da variante divergente do que foi mostrado.
- **Evidencia:** `app/api/catalog-items/bootstrap/route.ts:76-81`; `lib/product-page-data.ts:33-48`; `components/product/ProductPageView.tsx:35-48,109-113`; `components/commerce/ProductInteractive.tsx:74-124,266-310`; fixtures de variantes em `scripts/qa/qa-catalog-curation-integration.mjs:116-139`.
- **Causa estrutural:** nao existe dimensao tipada que ligue `colorImages`/tamanho a cada variante; apenas `label` textual livre. A solucao completa exige contrato de variante e propagacao para pedido/producao, podendo envolver modelo persistido. Nao inferir e nao alterar essa fronteira na fase atual.
- **Estado:** aguardando decisao do produto sobre mitigacao temporaria; alternativas enviadas ao usuario. Pagamento e banco/persistencia nao foram inspecionados nem alterados. Marcar como bloqueador de coerencia comercial antes de confiar nos seletores atuais.
- **Validacao:** revisao estatica independente; sem teste, browser, endpoint financeiro, store ou banco.
- **Disponibilidade e reposicao (evidencia adicional):** `ProductPageModel` nao expoe `inStock`; o mapper seleciona a primeira variante disponivel ou, se nenhuma estiver disponivel, usa a primeira variante como fallback. Os CTAs de compra permanecem ativos e o JSON-LD declara `InStock` estaticamente. A PDP tambem descreve o produto como feito sob demanda, entao nao se pode inferir que falta de estoque fisico signifique indisponibilidade comercial.
- **Aviso de reposicao:** `components/commerce/BackInStock.tsx` exibe indisponibilidade, mas nao possui consumidor encontrado na PDP nem API de inscricao localizada. Logo, o componente nao constitui uma funcionalidade utilizavel; nao foi encontrada promessa ativa de cadastro de alerta na jornada inspecionada.
- **Decisao pendente:** o usuario ainda precisa definir se `inStock` governa venda ou apenas estoque fisico. Pergunta enviada com recomendacao de bloquear compra para variante indisponivel, mas manter PDP coerente com producao sob demanda exige confirmar a regra comercial. Nenhuma alteracao de codigo foi feita.
- **Limite:** inspecao restrita a modelo/projecao e UI; nao consultamos fonte de catalogo, stores, banco ou persistencia. Sem teste, browser ou runtime.

## Cache de dados de elevacao de privilegio

- **Achado P2 corrigido:** `GET /api/auth/elevations` retornava razoes, escopos e entidades do ator; `GET /api/admin/elevations` retornava fila cross-actor para aprovadores. Nenhuma resposta declarava politica de cache.
- **Correcao:** ambas as respostas de sucesso agora usam `PRIVATE_NO_STORE_HEADERS` (`Cache-Control: private, no-store`). Erros, autorizacao, payloads, expiracao e regras de decisao nao foram alterados.
- **Revisao independente:** confirmou a sensibilidade dos campos e a coerencia do header privado com outras APIs de sessao/cadastro.
- **Contrato:** `docs/API_CONTRACTS.md` e `docs/ROLE_ELEVATION_POLICY.md` foram alinhados.
- **Validacao:** `npm run check` e `git diff --check` apos a alteracao; sem testes ou runtime.

## Carrinho - isolamento de contexto de preÃ§o

- **Achado P2 confirmado:** os produtores de linha da PDP e do card usavam `lineId` sem incluir a campanha/regra progressiva. `CartContext.addToCart()` mesclava linhas pelo ID e aplicava o contexto da adicao mais recente a todas as unidades, podendo reprecificar itens adicionados em contexto geral ou outra campanha.
- **Correcao nao financeira:** a identidade e agora gerada centralmente pelo `CartContext` com produto, variante, especificacao, campanha e regra de preco. PDP e cards deixaram de montar identidades divergentes; a hidratacao recalcula IDs antigos a partir do contexto armazenado em cada item. Quantidade continua agrupada dentro do mesmo produto/variante/opcoes/campanha/regra.
- **Limite:** nao altera validacao autoritativa do pedido, contrato de checkout, pagamento ou persistencia no servidor; eventuais linhas antigas que ja foram mescladas nao podem ser desagregadas sem evidencia da origem de cada unidade.
- **Validacao:** `npm run check` e `git diff --check`; sem testes automatizados, browser ou runtime.

## Arquitetura de ambiente e bootstrap de catalogo

- **P1 condicional corrigido:** `VERCEL_ENV=preview` nao era classificado por `isProductionLikeEnvironment()`. A pagina admin permitia bootstrap seed, e `POST /api/catalog-items/bootstrap` bloqueava apenas ambientes production-like (com excecao do gate QA isolado); um deployment Preview sem outro marcador podia persistir catalogo demonstrativo no store configurado.
- **Correcao:** criado `isVercelPreviewEnvironment()` como predicado separado para nao alterar a classificacao compartilhada usada por stores/banco. UI oculta o bootstrap em Preview; endpoint bloqueia Preview e preserva somente a excecao QA isolada existente.
- **Acoplamento de modulo, P2 corrigido:** `session-token.ts`, admin layout, admin catalog page e bootstrap route importavam o classificador atraves de `mysql-runtime`, embora exista fonte propria em `runtime-environment.ts`. Sessao e esses consumidores agora importam diretamente a camada de ambiente. `isProductionLikeSessionEnvironment()` reutiliza o predicado Preview, preservando seu comportamento existente. Stores que tambem precisam do pool seguem dependentes de `mysql-runtime`.
- **Escopo de sessao corrigido:** `getSessionRoleScope()` e `assertRoleScopePolicy()` tambem usavam apenas o classificador base, permitindo `AUTH_ADMIN_FULL_SCOPE=true` em Preview quando esse fosse o unico marcador. Agora usam a mesma classificacao session-aware de RBAC/cookies; o layout administrativo tambem reporta Preview como ambiente publico quando falta RBAC.
- **Revisao independente:** confirmou que o bootstrap permanece bloqueado em Preview sem o gate de QA isolado, que o segredo/cookie preserva semantica e que `AUTH_ADMIN_FULL_SCOPE` nao amplia escopo em Preview. Revisora do carrinho confirmou a identidade centralizada e regeneracao de chaves na hidratacao.
- **Contrato sincronizado:** `docs/API_CONTRACTS.md` agora declara Preview protegido no bootstrap; `docs/ROLE_ELEVATION_POLICY.md` descreve Preview e escopo de sessao sem atribuir essa excecao ao classificador de stores.
- **Limite:** nao foram alterados `isProductionLikeEnvironment()`, conexoes, schema, stores ou dados; a configuracao real de Vercel Preview continua UNKNOWN sem validar o deploy.
- **Validacao:** `npm run check` e `git diff --check` apos as alteracoes; sem runtime, deploy ou testes automatizados.

## Acessibilidade â€” fechamento do carrinho

- **Achado independente P2/P3:** no fluxo de abertura do carrinho, o botÃ£o visual de fechar continha apenas o Ã­cone `X`, sem nome acessÃ­vel.
- **CorreÃ§Ã£o:** incluÃ­do `aria-label="Fechar carrinho"`; modal, fechamento por Escape, foco e comportamento visual permanecem inalterados.
- **RevisÃ£o independente:** auditoria de jornada confirmou o defeito e a independÃªncia de checkout, pagamentos e persistÃªncia.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) passou; `git diff --check` passou. Nenhum teste automatizado ou runtime foi executado.

## SEO de Ã¡reas autenticadas

- **Achado independente P2/P3:** `app/robots.ts` permite rastreamento geral e o sitemap omite rotas privadas, mas isso nÃ£o impede que URLs descobertas externamente sejam rastreadas; os layouts protegidos nÃ£o forneciam `noindex` comum Ã s Ã¡reas autenticadas. NÃ£o Ã© falha de autorizaÃ§Ã£o.
- **CorreÃ§Ã£o:** `next.config.ts` aplica `X-Robots-Tag: noindex, nofollow` a `/admin`, `/account`, `/artist`, `/community`, `/supplier`, `/curation`, `/support` e `/production`. Os caminhos pÃºblicos `/artista/:slug` e `/af/:slug` ficam fora.
- **Limite:** robots Ã© orientaÃ§Ã£o para crawlers e nÃ£o substitui sessÃ£o/autorizaÃ§Ã£o. NÃ£o validei headers em runtime/hosting. Rotas financeiras e de afiliado nÃ£o foram incluÃ­das nesta regra.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) passou; `git diff --check` passou. Sem build, testes ou validaÃ§Ã£o de headers no runtime/hosting.

## NavegaÃ§Ã£o â€” estado acessÃ­vel

- **Achados independentes P2/P3:** o item ativo da barra inferior era indicado apenas visualmente; os botÃµes de alternÃ¢ncia â€œShopâ€/â€œSobre nÃ³sâ€ nÃ£o anunciavam a seleÃ§Ã£o.
- **CorreÃ§Ã£o:** links da barra inferior expÃµem `aria-current="page"` quando correspondem Ã  rota atual; os botÃµes do menu mobile expÃµem `aria-pressed` conforme a seÃ§Ã£o visÃ­vel. O comportamento visual e a navegaÃ§Ã£o nÃ£o foram alterados.
- **RevisÃ£o independente:** confirmou os dois pontos e nÃ£o encontrou falha de fechamento do menu ou de role switcher.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste de teclado/leitor de tela.

## Redirect de afiliado â€” origem nÃ£o confiÃ¡vel

- **Achado condicional P2 (corrigido):** `GET /af/:slug` validava o destino como caminho interno, mas montava `Location` absoluto com a origem de `request.url`. A rota agora usa `Location` relativo; origem do proxy nao foi verificada.
- **Correcao:** `/af/:slug` e `/c/:campaignId/shop` agora usam `Location` relativo. Status 307 e cookies foram preservados; a rota `/af` continua revalidando alvo persistido com `isSafeInternalPath`.
- **Limite:** correÃ§Ã£o reduz dependÃªncia de `Host`/`forwarded-host`; nÃ£o valida o comportamento do proxy publicado nem altera stores ou atribuiÃ§Ã£o.
- **RevisÃ£o independente:** confirmou que `Location: /caminho` Ã© referÃªncia relativa vÃ¡lida, status 307/cookies foram preservados e `isSafeInternalPath` rejeita destinos externos e protocol-relative.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste de runtime/proxy.

## Dimona â€” redirect do provedor

- **Risco condicional registrado, sem alteraÃ§Ã£o:** `lib/dimona-client.ts` envia `api-key` e dados de pedido por `fetch` que segue redirects por padrÃ£o. O base URL vem de configuraÃ§Ã£o de servidor e aceita qualquer origem HTTPS; logo nÃ£o foi demonstrado controle por input pÃºblico. A implementaÃ§Ã£o local de Undici remove `Authorization` em redirect entre origens, mas mantÃ©m headers customizados como `api-key`; redirects 307/308 podem reenviar corpo.
- **DiscrepÃ¢ncia de host a confirmar:** o default local Ã© `https://admin.camisadimona.com.br`; a central oficial aponta a integraÃ§Ã£o direta por API para `https://api.camisadimona.com.br/`. A pÃ¡gina do host de API se identifica como â€œDimona API V2â€, mas seu conteÃºdo tÃ©cnico nÃ£o ficou legÃ­vel; nÃ£o hÃ¡ prova suficiente de que `POST /api/v2/order` esteja errado no host atual nem de qual host Ã© canÃ´nico para criar pedidos.
- **DependÃªncia externa:** a documentaÃ§Ã£o pÃºblica consultada nÃ£o especifica o endpoint `/api/v2/order` nem a polÃ­tica de redirects. NÃ£o foi feita chamada externa. Bloquear redirects ou trocar o host pode afetar o contrato do fornecedor; confirmar com documentaÃ§Ã£o tÃ©cnica autenticada/suporte antes de mudar.
- **Fontes oficiais:** https://suporte.camisadimona.com.br/hc/pt-br/articles/14329490636308-Como-posso-me-integrar-ao-Dropsimples ; https://suporte.camisadimona.com.br/hc/pt-br/articles/14329764530964-Como-%C3%A9-calculado-o-frete-dos-pedidos ; https://api.camisadimona.com.br/
- **Limite:** nenhum segredo, payload real, store ou banco foi lido/executado.

## Gate de PR â€” cobertura 360 das telas por papel

- **Achado P2 confirmado:** `scripts/gates/pr-role-360-gate.mjs` acionava o checklist 360 para todas as APIs e para telas em `app/account`/`app/admin`, mas nÃ£o para Ã¡reas privadas de artista, comunidade, curadoria, fornecedor, suporte ou produÃ§Ã£o. O arquivo de impacto reporta caminhos sem domÃ­nio, mas nÃ£o os bloqueia; isso nÃ£o equivale a validar comportamento.
- **CorreÃ§Ã£o:** o matcher 360 agora cobre essas rotas, componentes admin de catÃ¡logo/layout/cadastros/navegaÃ§Ã£o, routing, `Header`/`BottomNav`/seletor de papel e operaÃ§Ã£o de suporte/produÃ§Ã£o, alÃ©m de `lib/role-routing` e `lib/role-scope.ts`. A expansÃ£o nÃ£o adiciona componentes de pedidos, finanÃ§as ou pagamentos.
- **Limite:** o gate exige revisÃ£o declarativa no PR; nÃ£o Ã© teste de jornada nem autorizaÃ§Ã£o em runtime. Matchers preexistentes e inalterados para `app/api/**` e `app/admin/**` continuam abrangentes e tambÃ©m acionam checklist em mudanÃ§as desses namespaces, inclusive pedidos/Ã¡reas financeiras; separar esses critÃ©rios requer revisÃ£o prÃ³pria dos gates reservados. NÃ£o afirmar que a auditoria atual os excluiu integralmente.
- **RevisÃ£o independente:** confirmou a exclusÃ£o dos componentes admin de pedidos/pagamentos e recomendou incluir `navigation-config`, `Header` e `BottomNav`, cujas mudanÃ§as afetam visibilidade/destino por papel. Menu mobile nÃ£o tem dependÃªncia de papel alÃ©m do `RoleSwitcher` coberto.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Nenhum gate de PR ou teste foi executado.

## InventÃ¡rio de parsing de corpo em APIs

- **Varredura atual:** chamadas diretas a `request.json()`, `request.text()` ou `request.formData()` foram localizadas somente em chargebacks, pagamentos/webhooks, pedidos, payouts, reembolsos, afiliados e recipients de provedores.
- **SuperfÃ­cies nÃ£o financeiras verificadas:** autenticaÃ§Ã£o/registro, tickets, artwork, catÃ¡logo, campanhas e criaÃ§Ã£o/envio de jobs usam `readJsonRequest` com limites por domÃ­nio. NÃ£o foi confirmado novo handler nÃ£o financeiro fora do helper.
- **Limite de fase:** a busca de inventÃ¡rio identificou os caminhos, mas a revisÃ£o de comportamento e qualquer alteraÃ§Ã£o em handlers de pagamentos, pedidos, refunds, payouts, chargebacks, affiliate/commission e recipients ficam para a fase reservada. Nenhum store foi aberto e limites semÃ¢nticos nÃ£o foram reavaliados.
- **RevisÃ£o independente:** confirmou o inventÃ¡rio atual dos usos diretos.
- **ValidaÃ§Ã£o:** inspeÃ§Ã£o estÃ¡tica somente; nenhuma rota, teste ou chamada de API foi executada.

## RevisÃµes de impacto â€” projeÃ§Ã£o e inventÃ¡rio de leitura

- **Achado P2 de minimizaÃ§Ã£o confirmado:** `GET /api/admin/impact-reviews/notifications` filtrava registros pelo review/domÃ­nio permitido, mas devolvia `IntegrationLog` bruto. O produtor inclui `actorId`, `actorRole`, `entityId`, `reason` e `messageId`; a interface usa apenas `id`, `action`, `createdAt`, `headline` e `body`.
- **Achado P2 de cache confirmado:** os GETs da fila e das notificaÃ§Ãµes retornavam dados de governanÃ§a sem `Cache-Control: private, no-store` explÃ­cito.
- **CorreÃ§Ã£o:** ambas as leituras usam `PRIVATE_NO_STORE_HEADERS`; notificaÃ§Ãµes agora retornam apenas a allowlist consumida pela UI, mantendo filtro por domÃ­nio, limite e conteÃºdo exibido. O tipo da UI foi alinhado e deixou de exigir `provider`, removido da projeÃ§Ã£o.
- **Contrato validado contra o cÃ³digo:** documentado `GET /api/admin/impact-reviews/notifications`, query `limit`, resposta projetada, status de acesso e escopos. O inventÃ¡rio de rotas agora tambÃ©m lista as famÃ­lias de produÃ§Ã£o e elevaÃ§Ã£o anteriormente omitidas, sem alterar suas regras.
- **RevisÃ£o independente:** confirmou preservaÃ§Ã£o de filtro, limite, status e conteÃºdo de UI; payload interno nÃ£o chega ao DTO. 401/403/503 mantÃªm corpo/status e nÃ£o incluem dados confidenciais.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Nenhum teste ou runtime foi executado.

## Cliente de sessÃ£o â€” troca de papel e estado de cadastro

- **RevisÃ£o de seguranÃ§a:** nÃ£o confirmou bypass novo de assinatura/claims, fallback por headers, membership de papel ou logout. Tokens stateless copiados e revogaÃ§Ã£o somente apÃ³s expiraÃ§Ã£o seguem como riscos jÃ¡ registrados e dependentes de sessÃ£o/persistÃªncia.
- **Achado P2 de concorrÃªncia/UX confirmado:** mÃºltiplos seletor(es) de papel podiam disparar PATCHes simultÃ¢neos; nÃ£o havia bloqueio ou indicador de processamento.
- **CorreÃ§Ã£o:** a troca agora compartilha a Promise da operaÃ§Ã£o no `UserContext` (single-flight) para chamadas do mesmo papel; uma chamada concorrente para outro papel recebe `switch_in_progress` sem iniciar outro PATCH. Todos os seletores ficam desabilitados durante a operaÃ§Ã£o e anunciam o estado pendente. A resposta sÃ³ indica sucesso se a leitura seguinte confirmar o papel alvo; falha de refresh retorna erro. A autorizaÃ§Ã£o do servidor nÃ£o mudou.
- **Achado P2 de estado de interface confirmado:** falha de rede/HTTP ou resposta `authenticated:false` ao consultar cadastro era convertida em `null`, igual a uma ausÃªncia normal. Agora `registrationStatusUnavailable` distingue falha, com mensagem, retry e link ao perfil; o status ausente nÃ£o vira bloqueio.
- **Limpeza coerente:** removido o setter de papel client-only sem consumidores e as gravaÃ§Ãµes redundantes de `ruah_user_role`; permanece remoÃ§Ã£o da chave antiga no reset para limpar valores legados.
- **RevisÃ£o independente:** aprovou compartilhamento da operaÃ§Ã£o, confirmaÃ§Ã£o por refresh, compatibilidade dos consumidores e distinÃ§Ã£o dos estados de cadastro. Ressalvou corrida de baixo risco entre pedidos simultÃ¢neos de papÃ©is diferentes; corrigida com rejeiÃ§Ã£o `switch_in_progress`, sem PATCH adicional.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apÃ³s a implementaÃ§Ã£o atual. Nenhum teste de browser/runtime foi executado.

## Redirect publico da vitrine de campanha ? Host nao refletido no Location

- **Achado condicional P2 corrigido:** `app/c/[campaignId]/shop/route.ts` derivava a origem das URLs de redirect de `request.url`. Se a camada de hosting aceitar Host/forwarded-host nao confiavel, a autoridade poderia ser refletida em `Location`; a configuracao publicada nao foi verificada.
- **Correcao minima:** a rota agora gera `Location` path-relative (`/shop` ou `/shop?campaignId=...` com ID codificado), seguindo o padrao existente em `/af/:slug`. Preserva 307, query, cookies e textos de auditoria; a origem controlada pela requisicao deixou de ser usada.
- **Revisao independente:** confirmou consumidor em `lib/campaign-public.ts`, sem dependencia de URL absoluta, compatibilidade da referencia relativa, query, cookies e audit reasons. Nenhuma consulta a store/schema foi realizada na revisao.
- **Hardening adiado:** CSP continua ausente; HSTS em Preview depende dos marcadores efetivos do deploy. Nenhuma politica CSP ou configuracao de ambiente foi alterada; validar scripts/estilos/Analytics/cache em runtime de staging antes de CSP bloqueante. Itens de deploy permanecem UNKNOWN.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apos a alteracao. Nenhum teste/runtime foi executado.

## Busca de produto - somente itens publicados

- **Achado corrigido:** `SearchOverlay` usava `BRAND_PRODUCT_SEEDS` como resultados transacionais, embora loja, categoria e PDP dependam do catalogo publicado. Um seed poderia apontar para PDP inexistente/nao publicada; esse estado real nao foi consultado.
- **Decisao e correcao:** resultados digitados agora usam `GET /api/catalog-items?q=...`, que filtra somente itens publicados e retorna DTO reduzido. Seeds permanecem em sugestoes/banners editoriais, sem serem apresentados como produtos disponiveis nem ligados diretamente a PDP.
- **Contrato:** `q` normaliza acentos/caixa, busca nome/categoria/segmento/tags, retorna ate 8 resultados, exige ao menos 3 caracteres normalizados, limita a 80 caracteres e usa `private, no-store`; a lista sem `q` permanece inalterada. Documentado em `docs/API_CONTRACTS.md` e `docs/API_ROUTE_CLASSIFICATION.md`.
- **Limite:** a busca consulta o catalogo atual pela rota existente. Nenhum store, dado de runtime, schema, migration ou persistencia foi alterado ou inspecionado.
- **Revisao de produto:** confirmou que o CTA "Ver detalhes" promete item transacional; aprovou catalogo publicado como fonte, preservando seeds apenas como inspiracao e termos editoriais.
- **Revisao de contrato/seguranca:** confirmou que o GET publico filtra publicados, aplica allowlist, usa `private, no-store`, preserva a rota existente sem `q` e que o cliente aborta requisicoes obsoletas. O limite visual `maxLength={80}` foi alinhado ao contrato.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apos as alteracoes. Nenhum teste/runtime foi executado.

## Suporte e producao - estados e acoes sem fluxo completo

- **P1 ? resolucao de ticket sem transicao encontrada:** o tipo inclui `resolved`, mas os caminhos de criacao/resposta observados apenas iniciam `open`, movem resposta de suporte para `in_progress` e reabrem resposta de cliente de `resolved` para `open`. Nenhuma acao/API/UI de suporte para resolver foi encontrada. Evidencia: `lib/ticket-store.ts`, `app/api/tickets/route.ts`, `app/api/tickets/[id]/reply/route.ts`, `components/operations/support/SupportTicketsPage.tsx`, `app/account/page.tsx`.
- **P2 ? cliente nao consegue conversar pela UI (corrigido em onda posterior):** `/account/support` agora mostra toda a conversa e permite responder pelo endpoint do proprio ticket; a decisao humana de reabrir `resolved` foi preservada. O fluxo de suporte ainda nao tem acao de resolucao.
- **P2 ? estados de producao sem acoes correspondentes:** a interface anuncia `ready_to_ship`, `issue_reported` e `cancelled`, mas as acoes/endpoints observados cobrem `queued -> in_progress -> shipped`; nao foram encontradas transicoes para criar/recuperar/cancelar os demais estados.
- **Controles verificados:** cliente opera tickets do proprio pedido; suporte/admin leem/responde dentro do papel; fornecedor opera jobs de pedidos exclusivamente proprios; contexto de suporte projeta dados operacionais e exclui pagamento/auditoria. Nenhum bypass novo foi encontrado no recorte.
- **Limite/adiamento:** resolver tickets e mudar estados de jobs exige validar o contrato de dados persistido existente. Como esta fase reserva problemas de banco/persistencia, nao alterar API/store ou registros agora. Na fase apropriada, definir autoridade de resolucao, recuperacao de problema e cancelamento, preservando estados existentes sem migracao ate confirmar consumidores/registros.
- **Revisao independente:** confirmou os fluxos e gaps em `lib/ticket-store.ts:5-8,100-107,189`, `app/api/tickets/[id]/reply/route.ts:30-64`, `app/account/support/page.tsx:217-231`, `components/operations/support/SupportOrderContextPage.tsx:163`, `components/operations/production/ProductionJobsPage.tsx:10,229` e endpoints `production-jobs/[id]/start` e `ship`. Ownership e minimizacao em `lib/access-control.ts` e `app/api/support/orders/[orderId]/context/route.ts` foram confirmados.

## Revalidacao de rate limiting e cobertura documental de rotas

- **Rate limiting:** ausencia de mecanismo local confirmada por dois revisores; hosting/proxy nao pode ser identificado pelo workspace. Caps de corpo, autenticacao, CSRF e debounce reduzem vetores individuais, mas nao limitam volume agregado. Login/cadastro continuam dependentes de protecao de borda ou limiter compartilhado; a enumeracao por `409 email_already_exists` ja consta em achados anteriores. Nenhuma protecao de runtime/WAF foi presumida.
- **Contrato/handler:** nao foram confirmadas divergencias nas familias nao financeiras revisadas de tickets, campanhas, catalogo (incluindo `q`), obras, producao, suporte, auth/elevations e cadastros administrativos.
- **Lacunas de classificacao:** catalog bootstrap e decisions de impact-review tinham contratos/metodos ausentes do anexo parcial; links `GET/POST` de afiliado tambem estavam ausentes. A classificacao foi atualizada sem afirmar revisao de permissao/receita de afiliado nem de decisoes em dominio financeiro.
- **Superficies publicas:** revisao independente nao encontrou achado novo nos forms/CTAs examinados, alem de riscos ja registrados.
- **Resultado da revisao de afiliado:** ownership permaneceu coerente: afiliado le/cria somente sob o proprio ator; admin pode selecionar owner. Foi aplicada allowlist de resposta, `private, no-store`, protecao same-origin para mutacao autenticada, limite de corpo de 16 KiB e limites explicitos nos campos; destino usa o validador de caminho interno ja existente.
- **UX corrigida:** criacao e refresh agora tÃªm estados separados para nao reportar falha falsa apos POST concluido; conflito 409 atualiza a lista; falha de leitura nao se passa por lista vazia; formulario tem labels associados e comprimentos maximos alinhados ao servidor.
- **Limite de escopo:** nao revisados nem alterados conversoes, calculo de receita, comissoes, payout, stores, persistencia ou schema. As metricas que a interface ja consome foram preservadas sem ampliar a auditoria financeira.
- **Revisao independente da correcao:** confirmou ownership e protecoes; apontou que o resumo exibia zeros sem snapshot e o refresh manual podia concorrer com acao de status. Os dois pontos foram corrigidos com `â€”`/estado indisponivel e bloqueio do refresh durante a mutacao. O slug enviado agora deve ser nao vazio apos trim; store/persistencia nao foram examinados.
- **Decisao de campanha confirmada:** a resposta do usuario confirma a regra ja implementada em `GET /api/campaigns/:id/public`: campanha inativa retorna somente estado/mensagem generica. Nenhuma mudanca foi necessaria nesta resposta; a rota operacional privada e distinta.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram depois das correcoes. Sem testes de runtime/browser; nenhuma persistencia/store foi alterada.
- **Proximo foco:** continuar o inventario serial de superficies nao financeiras ainda sem cobertura suficiente, mantendo pagamentos e banco/persistencia reservados.

## Conversa de suporte na conta do cliente

- **Achado P2 confirmado no codigo:** `/account/support` permitia criar tickets e ver somente a ultima mensagem, apesar de `POST /api/tickets/:id/reply` ja aceitar resposta do cliente autenticado e devolver o ticket atualizado.
- **Correcao:** a tela agora exibe a thread completa e permite responder em cada ticket. Para tickets `resolved`, explica que a resposta reabre se o estado ainda estiver resolvido; confirmacao depende do status efetivamente retornado. O preflight calcula o tamanho exato do JSON UTF-8 para evitar corpo acima de 16 KiB. O alerta de falha de mutacao nao oferece um retry que apenas recarregaria dados.
- **FormulÃ¡rio de abertura alinhado:** assunto e mensagem sÃ£o obrigatÃ³rios na UI; valores sÃ£o aparados e validados antes do POST, e o tamanho do mesmo JSON enviado Ã© medido em UTF-8 contra o limite de 32 KiB jÃ¡ imposto pelo handler.
- **Seguranca/compatibilidade:** revisores independentes confirmaram uso do ID codificado do ticket visivel, ownership no endpoint, 404 uniforme fora do escopo e renderizacao de mensagens como texto React escapado. Nenhum store, modelo de dados ou estado persistido foi alterado.
- **Contrato:** atualizado para registrar limite, validacao e conversa retornada ao cliente autorizado; a decisao de reabertura permanece `resolved -> open`.
- **Limite:** sem implementar resolucao de ticket ou transicoes de producao; a autoridade de resolucao e acoes de jobs permanecem pendentes de decisao/validacao de dominio.
- **Validacao:** revisoes UX/acessibilidade e seguranca passaram; `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem testes de browser/runtime.

## SEO de workspace autenticado de afiliado

- **Achado confirmado:** `next.config.ts` aplicava `X-Robots-Tag: noindex, nofollow` aos namespaces privados listados, mas omitia `/affiliate`. `app/affiliate/layout.tsx` restringe o workspace a `affiliate` e `platform_admin`; a pagina inclui performance individualizada.
- **Correcao minima:** `/affiliate/:path*` foi adicionado ao mesmo matcher de headers privados. A rota publica `/af/:slug` permanece fora, assim como `/artista/:slug`.
- **Limite:** `X-Robots-Tag` orienta crawlers e nao substitui autenticacao/autorizacao. O header efetivamente servido por hosting/proxy continua sem verificacao de runtime.
- **Revisao independente:** confirmou que o padrao cobre `/affiliate` e suas subrotas, nao cobre o redirect publico `/af/:slug`, e mantem o redirect legado `/account/affiliate` protegido pelo matcher de `/account`.
- **Validacao:** revisao independente confirmou o matcher; `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem build ou verificacao de header no runtime/hosting.

## Revalidacao do produto editorial Journal

- **Evidencia atual:** existem somente `app/journal/page.tsx` e `app/journal/layout.tsx`; a pagina apresenta tres registros estaticos com titulo, resumo, autor e tempo de leitura, mas nenhum link de leitura, rota de artigo ou corpo integral existe. Home/category apontam para `/journal` como destino editorial.
- **Incoerencia:** metadados e microcopy prometem leituras, enquanto a implementacao funciona como vitrine de teasers. A pagina tambem se descreve como recorte editorial da marca, portanto a intencao final nao pode ser inferida com seguranca apenas do codigo.
- **Decisao pendente do usuario:** manter uma vitrine editorial identificada como destaques ou aprovar artigos completos para os tres temas atuais. Nao foi criado conteudo ou rota sem autoria/aprovacao.

## Revalidacao de portabilidade QA e cobertura do gate PR

- **Portabilidade confirmada, nao falha ativa de CI:** varios scripts npm iniciam com `set VAR=value&&`, que so exporta variaveis no `cmd.exe`; o workflow versionado atual em `ubuntu-latest` nao chama esses aliases. A divergencia afeta invocacao manual em POSIX, nao prova que o workflow atual esteja quebrado por esses comandos.
- **Revisao independente:** confirmou a classificacao acima. Aliases com runner HTTP, seed de identidade, isolamento DB, `PAYMENT_PERSISTENCE`, checkout, webhook, finance ou referral nao foram marcados como candidatos seguros para migracao.
- **Cobertura do gate:** `impact-check.mjs` mapeia quatro dominios e torna visivel `unmappedFiles`; quando apenas os checks base foram registrados, retorna `baseline_checks_satisfied_only`/`static_baseline_only`. Isso nao afirma validacao funcional, mas deixa superfÃ­cies sem gate de dominio; a matriz segura de cobertura segue aberta no registro anterior.
- **Decisao desta onda:** nenhuma migracao ampla de scripts nem alteracao do workflow foi justificada. O workflow tambem executa etapas reservadas de pagamento/checkout, que permanecem sem revisao ou mudanca nesta fase.
- **Validacao:** inspecao estatica e revisao independente; nenhum script QA, teste, build, workflow ou runtime foi executado.

## Navegacao mobile - estado ativo do Guia

- **Achado P3 confirmado por revisao independente:** o item "Guia" da BottomNav abre `StyleGuideAssistant` como dialog global, mas seu destaque visual dependia de `pathname === '/guide'`; a rota `/guide` nao existe, entao o indicador ativo era inalcanÃ§avel enquanto o dialog estivesse aberto.
- **Correcao minima:** `StyleGuideContext` agora expoe `isStyleGuideOpen`; a BottomNav usa esse estado para o destaque visual do item Guia e para `aria-expanded`, mantendo o dialog e as rotas existentes. O botao X recebeu `aria-label="Fechar guia de estilo"`.
- **Revisao independente:** confirmou que Header e BottomNav compartilham a fonte booleana do dialog, que os caminhos conhecidos de fechamento atualizam o estado, e que links/`aria-current` permanecem coerentes. Sem risco novo de estado stale; nome acessivel do botao X confirmado.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem testes, browser, leitor de tela ou runtime.

## Central de Ajuda - preferencia de movimento reduzido

- **Achado P2/P3 confirmado por revisao independente:** a FAQ animava altura/opacidade ao expandir respostas e rotacionava a chevron, sem tratamento local para `prefers-reduced-motion`; nao foi encontrado tratamento global equivalente em CSS/React no codigo consultado.
- **Correcao inicial:** a pagina usou `useReducedMotion` local para zerar a duracao Motion e reduzir a chevron. Essa implementacao local foi substituida pela politica compartilhada abaixo; a FAQ nao duplica a logica do provider.
- **Copy operacional revisada:** a FAQ perguntava se a loja entregava em todos os estados e afirmava uso de parceiros homologados sem evidencia no projeto. `ProductFAQ` diz que prazo logistico depende do endereco e o carrinho condiciona frete/entrega a confirmacao operacional. A pergunta agora e "Como confirmo a disponibilidade e o prazo de entrega?" e a resposta limita-se a esses fatores ja apresentados na UI. Revisoes independentes confirmaram a incoerencia e recomendaram retirar a pergunta binaria; a mudanca nao afirma que cobertura nacional seja falsa, apenas remove garantia nao comprovada.
- **Limite:** cobertura real por estado e homologacao de parceiros continuam UNKNOWN. Microtransicoes de cor/borda e pequenos deslocamentos das setas CTA permanecem decorativos e curtos, sem evidencia visual de impacto significativo.
- **Revisao independente da correcao local:** confirmou compatibilidade com a dependencia `motion` e identificou o estado inicial `null`; o provider posterior removeu essa logica da pagina.
- **Validacao:** `npm run check` (ESLint + TypeScript) passou. Sem browser, leitor de tela, teste funcional ou runtime.

## Politica global de movimento reduzido

- **Achado sistemico P2/P3:** o levantamento de superfÃ­cies nao financeiras encontrou `motion/react` em paginas/componentes de Hero, transicao de pagina, FAQ, busca, menus, loja, autenticacao e outras; antes da correcao, a FAQ da Central era a unica com tratamento especifico, sem politica compartilhada em `app/layout.tsx` ou `app/globals.css`.
- **Correcao de plataforma:** `components/providers/MotionPreferenceProvider.tsx` usa `useReducedMotion` para passar `skipAnimations` ao `MotionConfig` raiz, tornando instantaneas as animacoes geridas pelo Motion quando a preferencia esta ativa; `reducedMotion="user"` preserva a semantica de reducao posicional da biblioteca. `@media (prefers-reduced-motion: reduce)` em `app/globals.css` encurta animacoes/transicoes CSS, remove repeticao e desativa scroll suave. A FAQ nao precisa mais de hook local.
- **Blast radius:** a regra CSS e global e tambem encurta transicoes visuais em superfÃ­cies financeiras quando a preferencia esta ativa; nenhuma logica, meio de pagamento ou fluxo de checkout foi alterado ou auditado nesta onda.
- **Limites:** o provider usa o hook instalado, que captura a preferencia inicial sem assinatura reativa; mudar a configuracao do SO durante a sessao nao atualiza elementos Motion ja montados. No SSR a preferencia e `null`, entao `skipAnimations` e falso; no cliente pode resolver para verdadeiro durante hidratacao. Validar primeiro paint/hidratacao e preferencia ligada/desligada no navegador antes de alegar cobertura visual completa.
- **Revisao independente:** dois revisores confirmaram `skipAnimations` como API publica do runtime instalado, composicao Client Component sob o RootLayout server, cobertura ampla e limites acima. A revisao recomendou verificacao visual de hidratacao.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste browser/runtime.

## Trilha de auditoria desta onda - itens sem mudanca

- **Headers/CSP:** revisao estatica confirmou ausencia de CSP no codigo; Google Analytics e scripts inline/JSON-LD sao dependencias concretas. CSP Report-Only precisa de staging, coleta de violacoes e validacao de cache/CDN antes de qualquer politica bloqueante. Headers realmente servidos e protecao de borda permanecem UNKNOWN.
- **API de aceite de termos:** revisao do `POST /api/terms/accept` confirmou autenticacao da sessao, same-origin, allowlist de papeis e alinhamento do status 201 com contrato e UI. Conteudo/versao legal consultavel segue pendente de fonte aprovada; nao houve leitura de store/persistencia.
- **Escopo:** nenhum meio de pagamento, fluxo financeiro, banco, store, schema, migration, workflow/CI ou runtime foi investigado/executado nesta onda.

## Foto de perfil - fluxo local e ciclo de vida

- **Achado confirmado:** `Header` renderizava `ProfilePhotoModal` com estado inicial fechado, sem nenhum acionador para abrir. A UI aceitava imagem e criava `blob:`; cancelar/fechar nao limpava previa/erro, selecoes repetidas nao revogavam URLs e um rascunho podia sobreviver a logout. `UserContext` apagava a string da foto no logout sem revogar a URL.
- **Correcao:** um `ProfilePhotoControl` autenticado conecta o botao de camera ao modal; seu estado e desmontado no logout, retornando fechado na nova sessao. O modal possui e revoga somente URL de rascunho ao substituir, remover, rejeitar arquivo, cancelar/fechar ou desmontar. Salvar envia o `File` apenas para o `UserContext`, que cria e possui a URL ativa, revogando-a ao trocar/remover foto, encerrar sessao ou desmontar. Remocao so aplica ao salvar; cancelamento restaura a foto atual.
- **UX e seguranca:** tentativa invalida limpa rascunho anterior e desabilita salvar; controles de trocar/remover ficam visiveis. O `File` nunca e enviado por rede; a foto segue temporaria em memoria da sessao, conforme copy existente.
- **Revisao independente:** UX confirmou acionador, estados de cancelamento/erro/reabertura/logout e acessibilidade basica; revisao de lifecycle confirmou ownership separada dos blobs. URLs ativas antigas entram numa fila e sao revogadas apos o commit do novo estado; reset e desmontagem tambem drenam a fila e liberam a ativa. Trocas rapidas, remocao e logout nao mostraram vazamento ou revogacao duplicada na leitura do codigo.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem browser/leitor de tela ou teste automatizado. Validar toque/foco, preview de `blob:` e logout visual antes de alegar UX em runtime.
- **Limite de fase:** nenhuma store, persistencia, upload, endpoint, banco ou pagamento foi consultado/alterado.

## Arvore de rotas e destinos de navegacao

- **Auditoria independente:** comparou paginas/layouts reais, `next.config.ts`, guardas por papel, navegaÃ§Ãµes e `docs/ROUTES.md`/`docs/CODEBASE_MAP.md`; pagamento, checkout, financeiro e persistencia ficaram fora da analise.
- **P2 confirmado â€” estado ativo perde contexto em subrotas:** BottomNav e menu lateral do cliente comparavam somente igualdade exata. Agora a BottomNav acompanha a rota base e subrotas do papel, e trata produto/categoria/campanha/perfil publico de artista como parte da descoberta da loja; menu lateral reconhece detalhes aninhados de pedidos/suporte/endereco e anuncia a rota ativa com `aria-current`.
- **P2 confirmado â€” mapas tecnicos desatualizados:** `CODEBASE_MAP.md` apontava a pagina publica `/c/[campaignId]` como `route.ts` e omitia paginas reais de workspaces/conta e descoberta publica. Corrigidos caminhos e acrescentado inventario dos principais destinos.
- **Duplicidade confirmada â€” aliases legados:** `LEGACY_ROUTE_REDIRECTS` em `lib/role-routing/role-namespaces.ts` nao tinha consumidores e repetia a configuracao de `next.config.ts`. A lista morta foi removida; `/support/escalations` continua sendo excecao real implementada por pagina com `redirect()`, agora explicitada em `ROUTES.md`.
- **Revisao da aparente falha do perfil:** `/register` e uma tela compartilhada: para sessao autenticada carrega e atualiza o cadastro existente, e a UI a apresenta como edicao de dados de perfil. Nao foi criada outra tela/rota para evitar duplicar o fluxo; a semantica atual do menu foi mantida.
- **Confirmacoes positivas:** os filtros `category`/`segment` da loja sao consumidos por `ShopPageView`; paginas e aliases descritos nos destinos conferidos existem; as homes canonicas de `ROUTES.md` coincidem com `ROLE_HOME_ROUTES`; `/admin` aplica guarda de papel e filtragem por dominio.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste automatizado, navegador ou leitor de tela.
- **Limite:** nao foi feita auditoria de paginas/APIs financeiras, checkout, pagamentos, banco, stores ou persistencia. `/account/orders` continua exigindo sessao customer; a expectativa/copy de rastreio para visitantes merece decisao de produto em uma onda futura.

## Ponteiro para fase final â€” contrato cross-domain de protecao de origem

- **Ponteiro historico superado:** a classificacao de rotas dizia que `impact-reviews` nao tinha protecao de origem, em conflito com o contrato. A comparacao direta confirmou que as duas mutacoes chamam `sameOriginMutationErrorResponse` antes de auth/body e aplicam limites de 16 KiB/4.000 caracteres; `API_ROUTE_CLASSIFICATION.md` foi reconciliado com o handler.
- A familia inclui `Payout`, `Refund` e `Chargeback`. Apenas a fronteira de transporte foi confirmada; regras de decisao, stores e efeitos financeiros/persistidos continuam reservados para a fase final. A origem atras do proxy ainda requer prova em runtime.

## Dashboards de papel â€” links para diretrizes inexistentes

- **Achado P2, confianÃ§a alta:** os dashboards de curadoria e afiliacao (`lib/role-routing/role-dashboard-config.ts`) e as telas de portfolio do artista (`app/artist/portfolio/page.tsx`) e afiliado (`app/affiliate/page.tsx`) prometiam criterios editoriais ou regras de divulgacao, mas levavam a `/policies`, cujo conteudo trata de compra, trocas/devolucoes e reembolsos.
- **Verificacao de destino:** `RoleDashboardPage` consome a configuracao compartilhada; a fila editorial permite revisar/aprovar/rejeitar, mas nao apresenta guia. Busca por copy/pagina de criterios editoriais e divulgacao em `app`, `components` e `lib` nao encontrou outra superficie.
- **Correcao minima:** removidos os cards/links que prometiam politicas inexistentes. As politicas publicas da loja permanecem inalteradas e acessiveis pelos destinos de cliente. Nenhuma regra editorial ou de afiliacao foi inventada.
- **Ajuste de apresentacao:** `RoleDashboardPage` agora usa duas colunas para papeis com dois cards, uma coluna/max-width para um card e tres colunas XL para tres ou mais; evita deixar uma terceira coluna vazia apos retirar CTA invalido.
- **Limite/decisao pendente:** publicar criterios editoriais e regras de divulgacao requer conteudo e aprovacao de produto; criar pagina sem autoridade seria uma falsa solucao. Metricas, conversoes e atribuicao financeira do afiliado nao foram auditadas nesta onda.
- **Revisao independente:** auditor de jornadas confirmou os tres consumidores, aprovou a remocao e verificou os breakpoints do grid; revisao de seguranca confirmou que a remocao nao altera guards, APIs ou dados e que os papeis mantem destinos funcionais.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apos a remocao; sem browser ou teste automatizado.

## SeguranÃ§a de deploy e cobertura funcional â€” limites confirmados

- **Configuracao comprovada:** `next.config.ts` define `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` e HSTS condicional; nao declara CSP nem rate limiting local. Nao foi localizado middleware/proxy nem manifesto versionado de hosting/CDN/WAF. Headers realmente servidos, rate limiting distribuido e cadeia de proxy confiavel seguem UNKNOWN.
- **Metadado de IP:** `app/api/auth/register/route.ts:85`, `app/api/auth/registration/me/route.ts:117` e `app/api/terms/accept/route.ts:32` repassam `x-forwarded-for` como `ipAddress`. Sem verificar a cadeia de proxies, esse valor nao e IP verificado; deve continuar sendo tratado apenas como metadado nao autoritativo. Nenhum store/consumidor/persistencia foi aberto nem alterado.
- **Decisao desta onda:** sem evidÃªncia do hosting, adicionar CSP bloqueante, confiar em `x-forwarded-for` ou introduzir limiter local compartilhado seria prematuro. Validar no staging a borda, headers servidos e proxy confiavel; preparar CSP Report-Only com observabilidade antes de bloquear. CSP/rate-limit ja tinham apontadores anteriores no registro.
- **Cobertura de jornadas:** `scripts/qa/qa-role-authenticated-journeys.mjs` inclui `finance_admin`; o workflow `quality-and-smoke.yml` nao invoca essa jornada. `impact-check.mjs` mapeia `auth_rbac`, pagamentos, pedidos/operacoes e frontend core, e um resultado base pode ser `baseline_checks_satisfied_only`. Isto confirma a lacuna ja registrada: nao existe evidÃªncia de gate funcional isolado para todas as jornadas nao financeiras. Decomposicao segura da suite e matriz por dominio ficam como trabalho de qualidade futuro; nenhum teste/gate foi criado ou executado.
- **Auditoria SEO publica:** revisao estatica nao encontrou defeito novo nas rotas publicas examinadas. `/product/1` no sitemap e o inventario de campanhas dinamicas continuam dependendo da fonte do catalogo; ja estao registrados e nao foram reabertos por exigirem leitura de dados/store.
- **Exclusoes:** nao foram consultados pagamentos, checkout, financeiro, banco/schema, stores, migrations, configuracao secreta, runtime de deploy, navegador, workflow ou testes.

## Referencia visual na fila de curadoria â€” correcao e limites

- **Achado P2 funcional:** o artista envia `sourceAsset` e a tela diz que a curadoria deve validar o asset antes da aprovacao, mas a fila recebia o campo de `GET /api/artworks` e nao o apresentava.
- **Correcao:** formulario, API e fila compartilham parser para URL HTTPS absoluta, sem credenciais, com no maximo 2.048 caracteres, hostname pontuado e sem IP literal/sufixos locais comuns. A API mantem `422 validation_error` e nao busca/baixa o destino. A fila abre o link somente por acao explicita, em nova aba com `noopener noreferrer`/`no-referrer`, mostra host/porta e diz que o link foi informado pelo artista e nao verificado pela loja.
- **Fixtures:** tres roteiros QA ativos nao financeiros que criavam artworks passaram a usar `https://artwork.test.invalid/...`; nenhum deles foi executado. O roteiro `qa-role-closure` permanece quarantined por misturar pagamento/financeiro e nao foi alterado.
- **Limite de seguranca:** bloquear IPs literais e sufixos locais comuns reduz destinos obviamente internos, mas nao verifica DNS, split-horizon/rebinding nem redirects; um dominio com ponto ainda pode resolver/apontar para rede interna. A navegacao continua manual pelo curador e o host e exibido; isso nao prova que o link seja externo/confiavel. Nenhum fetch/SSRF server-side ocorre.
- **Limite de conteudo/estado:** nao ha upload, preview remoto ou validacao de existencia/arquivo; a UI permite inspecao manual, mas nao prova que o destino seja a obra submetida. Registros antigos fora do contrato nao foram migrados nem bloqueados de aprovacao; sua existencia/semantica requer revisar dados na fase de persistencia.
- **Revisao independente:** UX confirmou a lacuna e os estados de URL valida/invalida; seguranca confirmou protocolo/credenciais, protecoes de nova aba e fixtures, e classificou a mitigacao de destinos locais como parcial devido a DNS/redirects.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passam. Sem testes automatizados, QA de API ou navegador.

## Guarda de origem em ops-alerts â€” correcao de fronteira

- **Evidencia:** `PATCH /api/admin/ops-alerts/:id` delegava diretamente ao handler sem `sameOriginMutationErrorResponse`. O handler atualiza workflow/log de alertas agregados de `impact_review_notify.*`, `payout_batch_settlement.alert.at_risk` e `ops_alerts.alert.overdue`; por isso, a leitura e as regras mistas de dominio permanecem reservadas.
- **Correcao minima:** a rota PATCH agora aplica a guarda comum antes de delegar. Para sessao por cookie, origem ausente/diferente ou `Sec-Fetch-Site` diferente de `same-origin` retorna `403 csrf_rejected`. A autorizacao de papel, payload, estado e persistencia nao foram alterados.
- **Revisao independente:** agentes read-only nao encontraram lacunas equivalentes nas familias de auth/catalogo/artworks/campanhas e suporte/producao/fornecedor cobertas. A rota `ops-alerts` foi verificada diretamente no handler e classificada como superficie mista; a mudanca limita-se ao transporte.
- **Contrato/documentacao:** `API_CONTRACTS.md` e `API_ROUTE_CLASSIFICATION.md` agora distinguem o PATCH protegido da leitura e da logica de dominio ainda adiadas.
- **Validacao:** nenhuma suite, teste, QA ou runtime foi executado; verificar diffs e sintaxe estaticamente sem executar workflows. A confianca em `request.url` atras do proxy permanece UNKNOWN e exige evidencia de staging.
- **Escopo excluido:** nenhum store, banco, pagamento, fluxo de payout ou regra financeira foi inspecionado ou modificado.

## Campanhas publicas inativas â€” verificacao da regra de ocultacao

- **Decisao do usuario:** ocultar dados da campanha ate que esteja ativa.
- **Evidencia no codigo:** `getPublicCampaignDetail` retorna a variante `inactive` contendo somente estado e mensagem genÃ©rica antes de montar resumo, regra de preÃ§o, datas, storefront e produtos. A API pÃºblica repassa essa projeÃ§Ã£o. A pÃ¡gina `/c/:campaignId` usa metadados e conteÃºdo genÃ©ricos/noindex para estados nÃ£o ativos e sÃ³ renderiza dados quando `state === 'active'`.
- **Loja:** `resolveShopCampaign` retorna estado/mensagem sem resumo ou contexto para campanha inativa; `getPublishedShopProducts` devolve lista vazia. `ShopPageView` apresenta estado indisponÃ­vel e mensagem genÃ©rica, sem nome, organizaÃ§Ã£o, regra de preÃ§o ou identificador solicitado nesse estado. A campanha inexistente tem ramo separado, sem metadados da campanha.
- **RevisÃ£o independente:** auditor de seguranÃ§a/privacidade confirmou API, pÃ¡gina SSR/metadados e consulta da loja; nenhum vazamento de detalhes inativos foi encontrado no escopo.
- **Status:** a decisÃ£o jÃ¡ estÃ¡ refletida no cÃ³digo e no contrato; nenhuma alteraÃ§Ã£o foi necessÃ¡ria nesta onda.
- **Limite:** inspeÃ§Ã£o estÃ¡tica, sem teste, runtime ou validaÃ§Ã£o de stores/banco. A rota diferencia `inactive` de `not_found` conforme a decisÃ£o de contrato atual; ocultaÃ§Ã£o de detalhes nÃ£o equivale a ocultaÃ§Ã£o da existÃªncia da campanha.

## Livro de endereÃ§os â€” isolamento de sessÃ£o e remoÃ§Ã£o acessÃ­vel

- **DecisÃ£o do usuÃ¡rio:** endereÃ§os manuais permanecem no navegador atÃ© exclusÃ£o explÃ­cita; nÃ£o apagar no logout.
- **EvidÃªncia inicial:** `lib/address-book.ts` particiona armazenamento por `ruah_address_book:${userId}`. `app/account/addresses/page.tsx` lÃª e grava sob o `userId` da sessÃ£o, mantÃ©m dados apÃ³s logout, informa armazenamento local e oferece exclusÃ£o apenas para entradas salvas manualmente.
- **Achado de privacidade, confianÃ§a mÃ©dia:** se a pÃ¡gina permanecesse montada durante mudanÃ§a de `userId`, a lista antiga e o formulÃ¡rio de ediÃ§Ã£o podiam continuar na UI enquanto a nova consulta a pedidos nÃ£o terminasse. Mensagens de sucesso tambÃ©m podiam reaparecer para a prÃ³xima conta.
- **CorreÃ§Ã£o mÃ­nima:** a tela sÃ³ expÃµe endereÃ§os/formulÃ¡rio/ediÃ§Ã£o/erros quando o owner corresponde ao usuÃ¡rio atual; carregamento deriva da divergÃªncia de owner, ocultando a lista jÃ¡ no primeiro render da nova identidade. Mensagens acessÃ­veis tambÃ©m guardam o `userId` que as gerou. A limpeza de sessÃ£o e a retenÃ§Ã£o das chaves de endereÃ§o no logout permanecem inalteradas.
- **Acessibilidade/clareza:** botÃµes de editar, definir principal e remover identificam o apelido; carregamento e feedback de aÃ§Ãµes usam regiÃµes `role=status`/`aria-live`. O vazio distingue endereÃ§os manuais de endereÃ§os derivados de pedidos, sem afirmar ausÃªncia de histÃ³ricos quando a consulta falha.
- **RevisÃ£o independente:** seguranÃ§a confirmou isolamento do conteÃºdo, formulÃ¡rio e status por usuÃ¡rio e cancelamento de resposta assÃ­ncrona antiga; UX confirmou nomes de aÃ§Ãµes e anÃºncios. NÃ£o foi demonstrada troca de usuÃ¡rio sem reload em runtime; a proteÃ§Ã£o Ã© defensiva e cobre esse cenÃ¡rio caso ocorra.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) passou apÃ³s correÃ§Ãµes de identidade/status; `git diff --check` passou. Nenhum teste ou browser foi executado.
- **Limite:** armazenamento continua em texto legÃ­vel no `localStorage`, especÃ­fico deste navegador/dispositivo; proteÃ§Ã£o contra acesso ao dispositivo ou script na mesma origem nÃ£o Ã© oferecida. SincronizaÃ§Ã£o e persistÃªncia no servidor ficam para fase posterior.

## VerificaÃ§Ã£o do escopo de GET /api/audit-logs

- **DecisÃ£o aprovada pelo usuÃ¡rio:** logs gerais sÃ£o exclusivos de `platform_admin`; `finance_admin` recebe somente registros financeiros por domÃ­nio.
- **CÃ³digo confirmado:** `app/api/audit-logs/route.ts` nega ator ausente (`401`) e papÃ©is fora de `platform_admin`/`canManageFinancialOperations` (`403`). Para `finance_admin`, aplica allowlist de `entity_type` (`Chargeback`, `Payment`, `PaymentConnector`, `Payout`, `Refund`) antes dos filtros query; filtros por tipo, entidade, ator, aÃ§Ã£o, data ou limite nÃ£o podem adicionar registros fora dessa allowlist. A resposta de sucesso usa `PRIVATE_NO_STORE_HEADERS`.
- **DocumentaÃ§Ã£o:** o contrato jÃ¡ correspondia ao handler. Corrigi a classificaÃ§Ã£o parcial para incluir o escopo e marquei como superado o apontador histÃ³rico que afirmava acesso amplo de finanÃ§as.
- **RevisÃ£o independente:** confirmou autorizaÃ§Ã£o, ordem do recorte, filtros nÃ£o ampliadores e ausÃªncia de necessidade de mudanÃ§a no handler.
- **DÃ­vida adiada:** `limit` ausente/zero retorna todo o histÃ³rico autorizado. PaginaÃ§Ã£o/limite padrÃ£o exige decisÃ£o de contrato e pode afetar logs financeiros; permanece para fase posterior, sem alteraÃ§Ã£o nesta onda.
- **Limite:** nÃ£o abri `audit-log-store`, nenhum produtor de evento nem implementaÃ§Ã£o de persistÃªncia; confirmaÃ§Ã£o somente no Route Handler, permission helper, contrato e registro. Nenhum teste ou runtime executado.

## Cache privado para inteligÃªncia de fornecedores

- **EvidÃªncia:** `GET /api/admin/suppliers/intelligence` retorna mÃ©tricas financeiras para `finance_admin` e mÃ©tricas financeiras/operacionais para `platform_admin`. O handler atual nÃ£o definia `Cache-Control` na resposta de sucesso nem na negaÃ§Ã£o de acesso.
- **CorreÃ§Ã£o mÃ­nima:** as respostas agora usam `PRIVATE_NO_STORE_HEADERS`; autorizaÃ§Ã£o, projeÃ§Ãµes por papel, query, cÃ¡lculos e fonte dos dados permanecem inalterados.
- **Contrato:** `API_CONTRACTS.md` e `API_ROUTE_CLASSIFICATION.md` declaram a polÃ­tica de cache alinhada ao handler.
- **RevisÃ£o independente:** confirmou sensibilidade da projeÃ§Ã£o, ausÃªncia anterior de header e independÃªncia da mudanÃ§a em relaÃ§Ã£o a cÃ¡lculo/persistÃªncia. Nenhum consumidor de UI foi localizado; a rota segue disponÃ­vel conforme seu propÃ³sito atual.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apÃ³s a validaÃ§Ã£o final desta onda; nenhum teste ou runtime foi executado.
- **Limite:** nÃ£o foram abertos stores, queries, schema, banco ou dados; nÃ£o houve alteraÃ§Ã£o de mÃ©tricas, receitas, pagamentos ou persistÃªncia.

## Cache da resposta de criaÃ§Ã£o de ticket

- **Achado P2 de hardening:** `POST /api/tickets` retornava `201` com o ticket recÃ©m-criado, incluindo assunto e conteÃºdo das mensagens via `toTicketApiView`, sem `Cache-Control` explÃ­cito. GET da lista, GET por ID e POST reply jÃ¡ aplicavam `PRIVATE_NO_STORE_HEADERS`.
- **CorreÃ§Ã£o mÃ­nima:** o `201` de criaÃ§Ã£o agora usa `PRIVATE_NO_STORE_HEADERS`; autenticaÃ§Ã£o, ownership do pedido, validaÃ§Ã£o, payload e estado do ticket permanecem inalterados.
- **Contrato:** `API_CONTRACTS.md` agora especifica `private, no-store` para a resposta de sucesso da criaÃ§Ã£o.
- **RevisÃ£o independente:** confirmou a sensibilidade da projeÃ§Ã£o, a lacuna isolada no POST de criaÃ§Ã£o e que respostas de erro nÃ£o incluem conteÃºdo do ticket.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram apÃ³s a correÃ§Ã£o; nenhum teste ou runtime foi executado.
- **Limite:** nenhum store, pedido, banco ou lÃ³gica de pagamento foi inspecionado/alterado.

## FormulÃ¡rios de autenticaÃ§Ã£o â€” ergonomia e resiliÃªncia

- **Auditoria independente de login:** campos tinham rÃ³tulos associados, mas sem `name`/`autoComplete`, e o formulÃ¡rio nÃ£o anunciava estado ocupado. Adicionados `name=email/password`, `username/current-password` e `aria-busy`; a validaÃ§Ã£o de credenciais, o envio e a mensagem de erro permanecem iguais.
- **Auditoria independente de cadastro:** a troca de etapas desmontava o conteÃºdo sem mover o foco; a senha nova nÃ£o declarava `new-password`; acesso indisponÃ­vel a `localStorage` podia lanÃ§ar durante a renderizaÃ§Ã£o ou o efeito. O foco agora acompanha navegaÃ§Ã£o manual entre as etapas e conclusÃ£o; senha declara `name`/`autoComplete`; leitura e gravaÃ§Ã£o do progresso tornam-se best-effort. O storage continua contendo apenas persona/etapa, nunca campos pessoais ou senha.
- **Escopo:** nenhuma regra de autenticaÃ§Ã£o, payload, endpoint, sessÃ£o, polÃ­tica de senha, conteÃºdo de consentimento ou persistÃªncia server-side foi modificada. A restauraÃ§Ã£o progressiva sÃ³ mantÃ©m a persona/etapa; os campos continuam em memÃ³ria.
- **RevisÃ£o independente do patch:** confirmou autocomplete/`aria-busy` no login, foco na etapa correta apÃ³s `AnimatePresence`, foco estÃ¡vel durante digitaÃ§Ã£o em hidrataÃ§Ã£o automÃ¡tica, retry explÃ­cito e degradaÃ§Ã£o best-effort do storage. O limite `minLength=4` existente no login coincide com a validaÃ§Ã£o do handler (`app/api/auth/login/route.ts`); nÃ£o foi alterado.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram; nenhum teste de browser/runtime foi executado.

## Sincronizacao do cadastro publico com a sessao

- **Achado:** `/api/auth/register` cria a conta e define cookie de sessao, mas a pagina avancava para sucesso sem atualizar o `UserContext`. Na navegacao SPA, cabecalho, conta e rotas protegidas podiam continuar percebendo visitante ate recarga.
- **Correcao:** apos o POST bem-sucedido, a tela chama `refreshSession()` antes da confirmacao. Se a leitura retornar `null`, o cadastro continua confirmado e uma mensagem acessivel orienta recarregar; o POST nao e repetido.
- **Revisao independente:** confirmou que `refreshSession()` captura falhas e retorna `null`, e que a tela nao transforma a falha secundaria em erro do cadastro nem oferece reenvio.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Nenhum teste ou browser/runtime executado.
- **Limite:** a falha de sincronizacao ainda exige recarga manual; nao foi alterado o contrato nem a implementacao server-side de sessao.

## Guarda same-origin para ativar/pausar links de afiliado

- **Achado:** os `POST /api/affiliate/links/:id/activate|pause` autenticavam via cookie e alteravam estado sem a guarda same-origin usada no `POST /api/affiliate/links`.
- **CorreÃ§Ã£o:** ambas as rotas aplicam `sameOriginMutationErrorResponse` antes de autenticaÃ§Ã£o e leitura do link. O erro `403 csrf_rejected` nÃ£o muda papel, ownership, transiÃ§Ã£o, idempotÃªncia, audit log ou atribuiÃ§Ã£o. A tela distingue `csrf_rejected` de `403 forbidden` em criaÃ§Ã£o, ativaÃ§Ã£o e pausa.
- **RevisÃ£o independente:** confirmou que a proteÃ§Ã£o Ã© de transporte e a semÃ¢ntica de afiliado permaneceu intacta; consumidor usa POST relativo same-origin. Contratos e classificaÃ§Ã£o foram atualizados sem marcar o domÃ­nio affiliate inteiro como revisado.
- **ValidaÃ§Ã£o:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram; sem testes/browser/runtime.
- **Limite:** origem percebida atrÃ¡s do proxy/hosting precisa validaÃ§Ã£o em staging. ConversÃ£o, atribuiÃ§Ã£o, comissÃµes, receita e persistÃªncia permanecem fora do escopo.

## Deduplicacao dos titulos SEO

- **Achado:** o template em `app/layout.tsx` aplica `%s | UseRuah`; os metadados de produto (ambos os ramos), campanha indisponivel e sobre-nos incluÃ­am a marca manualmente e geravam repeticao no titulo da pagina.
- **Evidencia:** o resolver de metadata da versao instalada do Next aplica template herdado a titulo string. `createPublicPageMetadata` devolve titulo string e compoe Open Graph/Twitter a partir do input.
- **Correcao:** os titulos de rota removem sufixos manuais. O input de sobre-nos passa a `Quem somos: a marca`; a saida de pagina e a saida social ficam `Quem somos: a marca | UseRuah`, sem repeticao.
- **Revisao independente:** verificacao do resolver/types do Next confirmou aplicacao do template, o conjunto minimo de rotas e a correcao de titulo sem alterar imagem ou outras propriedades sociais. A reducao do nome duplicado no Open Graph/Twitter de sobre-nos e intencional.
- **Validacao:** `npm run check` e `git diff --check` passaram apos a alteracao SEO. Sem runtime.

## Sitemap de catalogo dinamico â€” adiado

- **Achado:** `app/sitemap.ts` contem apenas `/product/1` como URL de produto; nao ha evidencia local de que exista/publicado e os produtos sao dinamicos.
- **Acao adiada:** gerar sitemap dos produtos publicados exige selecionar e validar uma fonte de leitura de catalogo, que pode tocar persistencia. Nao abrir stores/banco nem inferir que o ID 1 e valido nesta fase.

## Reconciliacao do limite de cadastro e esquema de draft

- **Contradicao documental corrigida:** o item historico de limites afirmava que o cadastro aceitava corpo sem teto, embora `POST /api/auth/register` e `PATCH /api/auth/registration/me` usem `MAX_REGISTRATION_BODY_BYTES` de 16 KiB. `readJsonRequest` tambem conta bytes do stream e cancela ao ultrapassar o limite; o contrato ja declarava o teto e `413`.
- **Estado por campo:** `isValidRegistrationFields` valida persona, nome, email, booleano de consentimento e que `draft` seja objeto nao-array; nao valida chaves, tipos ou tamanhos internos do draft. A UI mascara CPF/CNPJ/telefone, mas isso nao e validacao do servidor.
- **Decisao desta fase:** nenhum limite arbitrario por campo foi criado. Esquema e tamanhos de `draft` requerem contrato por persona e verificacao de compatibilidade; qualquer efeito de persistencia continua reservado.
- **Revisao independente:** dois auditores confirmaram teto total, limites do envelope e lacuna interna do `draft`; nenhum store/banco foi aberto. Nenhum teste foi executado nesta reconciliacao.

## Reconciliacao dos limites de tickets e artworks

- **Evidencia de codigo:** tickets limitam corpo total a 32 KiB na criacao e 16 KiB na resposta; campos de texto exigem apenas nao-vazio. Artwork limita criacao a 128 KiB, rejeicao a 16 KiB e `sourceAsset` a 2.048 caracteres; demais campos/tags/arrays nao tem maximos semanticos individuais. Os limites de cadastro foram reconciliados na secao anterior.
- **Correcao contratual:** `API_CONTRACTS.md` agora declara `413 payload_too_large` somente para `/api/artworks/:id/reject` na tabela de transicoes compartilhada, pois `start-review` e `/approve` nao leem corpo.
- **Revisao independente:** auditores de suporte e artwork confirmaram tetos globais, lacunas por campo e correspondencia do erro 413 ao handler de rejeicao. Nenhum store/banco/pagamento foi aberto.
- **Limite:** limites por campo/quantidade seguem pendentes de contrato de produto; nenhum valor foi inventado. Somente documentacao alterada; sem testes.

## Analytics private-route exclusion - application guard implemented; GA4 settings partly user-confirmed

- **Finding:** the globally mounted Google Analytics component emitted initial and SPA page views on private routes; `trackEvent` also had no route guard. The root path list included private identifiers such as order/campaign IDs.
- **Decision:** the user chose to stop measurement on private routes while retaining public measurement. This does not decide the applicable consent/legal policy or verify the deployed GA property.
- **Correction:** added `isPrivateRoleNamespacePath`, deriving roots from canonical `ROLE_HOME_ROUTES` and matching decoded path segments fail-closed; it includes account, artist, community, affiliate, supplier, curation, support, production, finance and admin. Analytics scripts are not rendered on an initially private route. The initial page view now waits for the inline GA bootstrap and rechecks `window.location.pathname`; SPA page views and `trackEvent` also recheck the current path. GA config disables automatic page views and uses the initial public path rather than a later private URL.
- **Security review:** the reviewer found an initial-pageview race in the first patch; it was removed by moving emission to the readiness-gated effect. The reviewer also identified over-encoded/malformed paths; the classifier now decodes to stability with a bounded fail-closed fallback and treats malformed escapes as private.
- **Validation:** `npm run test:access-control-policies` passed 6/6, including root/descendant, public near-match, encoded separator, deep encoding, malformed encoding and backslash cases. `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/network/GA runtime test was run.
- **User confirmation (not independently verified):** the property's “Page changes based on browser history events” setting and all automatic event detections are reported disabled. Google documents that browser-history pageviews have a property-level control independent of `send_page_view: false`; see [Google Analytics: Measure pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views?technology=websites).
- **Open unknowns:** the property and DebugView/Network behavior were not accessible in this execution. The user's report covers automatic detection settings, but Google distinguishes configurable Enhanced Measurement events from automatically collected events; for example, `session_start` and `first_visit` are automatically generated, and engagement time can be sent with later events. The report alone does not prove these are suppressed on private routes or that no event accompanies a private transition. Verify runtime behavior via DebugView/Network when browser/property access is available; see [automatically collected events](https://support.google.com/analytics/answer/9234069?hl=en) and [user engagement](https://support.google.com/analytics/answer/11109416?hl=en). Legal consent requirements also remain UNKNOWN.

## Inventario de guardas de mutacao e cache privado â€” sem nova lacuna elegivel

- **MutaÃ§Ãµes HTTP:** varredura de 58 arquivos Route Handler em `app/api` comparada com `sameOriginMutationErrorResponse` e classificaÃ§Ã£o atual; nÃ£o foi confirmada lacuna same-origin nova fora do escopo. Rotas sem guarda ainda visÃ­veis pertencem a pagamentos/payout/refund/pedidos, recipients de provider ou conversÃµes de afiliado, mantidas para a Ãºltima fase por serem financeiras/mistas.
- **GETs privados:** revisÃ£o das respostas de tickets, sessÃ£o/cadastro, artworks, links de afiliado, jobs/fulfillment, contexto de suporte, catÃ¡logo, campanhas, impact reviews, audit logs, elevations, registrations, matrix audit e supplier intelligence nÃ£o encontrou nova resposta de sucesso sensÃ­vel sem `PRIVATE_NO_STORE_HEADERS` no escopo.
- **ExclusÃµes e limites:** `GET /api/orders` pode retornar dados pessoais e nÃ£o declara no-store, mas estÃ¡ explicitamente fora desta fase como superfÃ­cie de pedidos mista/financeira. Respostas genÃ©ricas de erro/403/503 nÃ£o retornam os dados projetados; nÃ£o foi identificada lacuna material de cache neste passe. ConfiguraÃ§Ã£o efetiva de CDN/hosting nÃ£o foi verificada.
- **RevisÃ£o independente:** dois auditores confirmaram a triagem de CSRF e cache; nenhum cÃ³digo/store/banco foi alterado ou inspecionado nesta rodada. Sem testes/runtime.

## Revalidacao Dimona â€” host publico e encaminhamento de credencial

- **CÃ³digo/runtime instalado:** `lib/dimona-client.ts` inclui o header customizado `api-key` e nÃ£o define `redirect`, portanto o fetch segue redirects. O POST de ordem inclui dados de cliente e endereÃ§o. Node local Ã© v24; a dependÃªncia Undici instalada preserva headers customizados em redirects entre origens, e 307/308 podem repetir o corpo. O cenÃ¡rio de vazamento depende de resposta/configuraÃ§Ã£o; nÃ£o houve chamada ao provedor.
- **Fonte oficial pÃºblica:** o artigo [Como posso me integrar ao Dropsimples?](https://suporte.camisadimona.com.br/hc/pt-br/articles/14329490636308-Como-posso-me-integrar-ao-Dropsimples) apresenta â€œIntegraÃ§Ã£o direta por APIâ€ e liga para `api.camisadimona.com.br`; a [FAQ de cÃ¡lculo de frete](https://suporte.camisadimona.com.br/hc/pt-br/articles/14329764530964-Como-%C3%A9-calculado-o-frete-dos-pedidos) tambÃ©m aponta esse host para consulta via API. O conteÃºdo pÃºblico nÃ£o especifica o endpoint de criaÃ§Ã£o `/api/v2/order`, autenticaÃ§Ã£o, nem polÃ­tica de redirects. O host default local `admin.camisadimona.com.br` diverge do host publicamente apontado, sem prova suficiente para declarar o default incorreto para criaÃ§Ã£o de pedidos.
- **DecisÃ£o de seguranÃ§a:** `redirect: 'error'` Ã© a mitigaÃ§Ã£o mÃ­nima, porÃ©m pode interromper chamadas caso redirects faÃ§am parte do contrato. NÃ£o permitir destinos HTTPS arbitrÃ¡rios nem trocar host/path por inferÃªncia. A alternativa futura Ã© confirmar endpoint e aplicar redirect manual com destino/origem e semÃ¢ntica explicitamente aprovados.
- **DependÃªncia:** especificaÃ§Ã£o tÃ©cnica solicitada ao usuÃ¡rio; nenhuma chamada externa, segredo, payload real, store ou banco foi acessado.
- **RevisÃ£o independente:** dois auditores confirmaram o risco de header/body e a insuficiÃªncia das fontes pÃºblicas para o endpoint de criaÃ§Ã£o/redirect.

## Auditoria complementar de sinks XSS e navegacao

- **Renderizacao:** busca no codigo de `app`, `components` e `lib` encontrou somente tres usos de `dangerouslySetInnerHTML` para JSON-LD e um para Google Analytics. JSON-LD passa por `serializeJsonLd` (escapa `<`); GA usa literal JSON com escape de `<` e URL codificada para `NEXT_PUBLIC_GA_ID`. Nenhum `innerHTML`, `outerHTML`, `eval`, `Function`, `document.write` ou renderer Markdown adicional foi localizado.
- **Navegacao:** destinos dinamicos revisados montam rotas locais; o redirect da PDP em `lib/product-page-query.ts` produz `/shop?campaignId=` com ID codificado. Login/afiliado usam `isSafeInternalPath`; link externo de artwork valida HTTPS e abre com `noopener noreferrer` e `no-referrer`.
- **Resultado/revisao independente:** dois auditores nÃ£o confirmaram sink XSS ou open redirect novo no escopo. Fontes de dados persistidas, stores e fluxos financeiros nÃ£o foram reabertos.
- **Validacao:** inspeÃ§Ã£o estÃ¡tica read-only; sem mudanÃ§as de cÃ³digo, testes ou browser/runtime.

## Cadastro incompleto: cobertura por aÃ§Ã£o revalidada

- **EvidÃªncia:** inventÃ¡rio e revisÃ£o independente localizaram os gates em `POST /api/artworks`, `POST /api/campaigns`, `POST /api/campaigns/:id/products` e `POST /api/campaigns/:id/submit`; cada um verifica os requisitos correspondentes Ã  role/aÃ§Ã£o, incluindo campos e aceite vigente quando aplicÃ¡vel.
- **ExceÃ§Ãµes coerentes:** remover vÃ­nculo de produto e fechar campanha permanecem sem gate de aceite como aÃ§Ãµes de desescalada. `POST /api/catalog-items` Ã© limitado por RBAC a curator/platform_admin, portanto o probe de perfil supplier nÃ£o permite que supplier contorne os requisitos.
- **Resultado:** nenhuma mutation elegÃ­vel sem gate foi identificada nesta varredura. A anotaÃ§Ã£o histÃ³rica de que a lista de aÃ§Ãµes precisava ser ampliada fica superada por este inventÃ¡rio; novas aÃ§Ãµes devem ser verificadas ao serem introduzidas.
- **Limite:** enforcement efetivo de `blocked` e `paused` depende de estado autoritativo persistido e permanece reservado Ã  fase final. InspeÃ§Ã£o read-only; sem mudanÃ§a de cÃ³digo ou testes.

## ResiliÃªncia de rede na tela de catÃ¡logo administrativo

- **Achado P2 confirmado:** `components/admin/catalog/AdminCatalogPage.tsx` nÃ£o tratava rejeiÃ§Ãµes de `fetch`/JSON em `load`, `runCatalogAction` e `seedCatalog`. O console podia ficar preso em loading ou manter a aÃ§Ã£o da linha desabilitada; uma resposta perdida apÃ³s publicaÃ§Ã£o tambÃ©m deixava o resultado ambÃ­guo e permitia retry sem reconciliaÃ§Ã£o.
- **CorreÃ§Ã£o mÃ­nima:** `try/catch/finally` libera os estados em todos os caminhos; erros de comunicaÃ§Ã£o e 5xx orientam atualizar a lista antes de tentar novamente. A leitura valida o envelope e os campos mÃ­nimos usados na renderizaÃ§Ã£o; a lista dos cinco status de domÃ­nio nÃ£o aceita o filtro UI `all` como status de item.
- **RevisÃ£o independente:** auditor UI/API confirmou os estados de loading e a orientaÃ§Ã£o de reconciliaÃ§Ã£o; identificou inicialmente que `all` vazava para a enumeraÃ§Ã£o dos estados, corrigido com `CATALOG_STATUSES` separado e confirmado em nova revisÃ£o.
- **ValidaÃ§Ã£o e limite:** `npm run check` passou apÃ³s a correÃ§Ã£o final; `git diff --check` passou. Nenhum teste comportamental/browser foi executado. Sem mudanÃ§a de contrato, regra de negÃ³cio ou store; a API e qualquer persistÃªncia nÃ£o foram modificadas.

## ELIV: protÃ³tipo legado e incompleto

- **EvidÃªncia:** `app/admin/eliv/page.tsx` declara tÃ­tulo Legacy / Experimental e `noindex`; `components/admin/eliv/ElivDashboardPage.tsx` usa sÃ©ries vazias, indicadores sem fonte conectada e aÃ§Ãµes desativadas, alÃ©m de informar que nÃ£o representa fatos operacionais. A rota nÃ£o aparece na navegaÃ§Ã£o administrativa.
- **ClassificaÃ§Ã£o:** incompletude explÃ­cita de protÃ³tipo legado, nÃ£o funcionalidade operacional nem bug novo. A rota Ã© permitida somente para `platform_admin`; a polÃ­tica do shell esconde destinos nÃ£o permitidos. NÃ£o foi comprovada exposiÃ§Ã£o sensÃ­vel no conteÃºdo estÃ¡tico atual.
- **PrÃ³ximo passo:** manter isolado atÃ© decisÃ£o de produto, critÃ©rio de aceite e fontes autorizadas. EvoluÃ§Ã£o exige dados de pedidos/produÃ§Ã£o/custos e pode cruzar financeiro/persistÃªncia; permanece fora desta fase.
- **RevisÃ£o independente:** auditor de produto/arquitetura confirmou a classificaÃ§Ã£o e os limites. InspeÃ§Ã£o estÃ¡tica; sem cÃ³digo, teste ou runtime.

## Contrato e mass assignment de cadastro

- **Achado P2 confirmado por revisÃµes independentes:** `draft` aceitava qualquer chave/tipo e era encaminhado inteiro como metadata por `POST /api/auth/register` e `PATCH /api/auth/registration/me`. Isso permitia enviar `draft.password` e sobrescrever campos `lastAction*`/`lastReminder*` que a fila administrativa interpreta como histÃ³rico; nÃ£o foi provada exposiÃ§Ã£o do segredo por GET, mas a entrada arbitrÃ¡ria na metadata era comprovada pelo handler. O `termsAccepted` nested tambÃ©m podia divergir do valor top-level usado para o status/aceite e depois ser projetado de volta no perfil.
- **CorreÃ§Ã£o:** envelope top-level agora Ã© allowlisted; `draft` aceita as 14 strings usadas no formulÃ¡rio e `termsAccepted` booleano, rejeitando outros campos/tipos com `422`. A lista Ã© compartilhada com a projeÃ§Ã£o GET; aceite armazenado Ã© canonicalizado pelo campo top-level. O PATCH rejeita `password` tambÃ©m no nÃ­vel superior. Allowlist global preserva o formato atual, que envia campos de todas as personas no mesmo objeto.
- **Cobertura permanente:** `tests/registration-contract.test.mjs` fixa explicitamente os 14 nomes e cobre compatibilidade do formulÃ¡rio, password/metadados administrativos, tipos invÃ¡lidos, campos top-level inesperados e canonicalizaÃ§Ã£o. `test:registration-contract` foi incluÃ­do no workflow geral.
- **ValidaÃ§Ã£o:** `npm run test:registration-contract` passou (6 casos); `npm run check` e `git diff --check` passaram. Um primeiro invÃ³lucro `node --test` falhou com `spawn EPERM` no runner Windows antes de executar casos; o script foi ajustado ao padrÃ£o existente de execuÃ§Ã£o direta e a suÃ­te entÃ£o passou. RevisÃµes independentes confirmaram o contrato final.
- **Limites/adiamentos:** nÃ£o foram inventados mÃ¡ximos por campo, nem validados formatos semÃ¢nticos de CPF/CNPJ/telefone/URL nesta correÃ§Ã£o. Nenhuma implementaÃ§Ã£o de store, banco ou dado persistido foi consultada/alterada; a existÃªncia de metadata histÃ³rica forjada, se houver, nÃ£o foi investigada e requer avaliaÃ§Ã£o na fase autorizada de persistÃªncia.
- **ReconciliaÃ§Ã£o de registros anteriores:** as observaÃ§Ãµes histÃ³ricas em torno das seÃ§Ãµes 377, 555 e 1367 descrevem o estado anterior ao contrato allowlisted e estÃ£o superadas quanto Ã  aceitaÃ§Ã£o de chaves/tipos arbitrÃ¡rios; seguem vÃ¡lidas apenas as lacunas explÃ­citas de formatos semÃ¢nticos e limites por campo.

## Validacao de formatos do cadastro por persona

- **Estado anterior superado:** a secao `Contrato e mass assignment de cadastro` registrava que formatos semanticos ainda nao eram validados. Agora POST/PATCH verificam os formatos dos campos da persona atual no contrato compartilhado; campos vazios continuam permitidos para preservar cadastro incompleto.
- **Regras implementadas:** e-mails validos ate 254 caracteres; telefone/WhatsApp com 10–11 digitos; CPF com 11 digitos e CNPJ preenchido com 14 digitos, sem checksum nem verificacao de titularidade; portfolio preenchido como URL HTTP(S), com hostname e sem credenciais. A UI alinha a faixa de digitos de telefone/WhatsApp com o servidor.
- **Evidencia e limites:** `tests/registration-contract.test.mjs` cobre fronteiras e formatos. `npm run test:registration-contract` passou (8 casos), `npm run check` passou e o diff-check sera registrado apos a reconciliacao final. Nao foram definidos maximos semanticos gerais nem enums para `interest`/`communitySize`; nao houve acesso a stores, banco ou dados persistidos.

## Vinculo de organizacao em criacao de campanha — pendente de verificacao do modelo

- `POST /api/campaigns` aceita `organizationId` nao vazio do payload e o encaminha ao registro da campanha; a role `community_manager` pode criar campanhas. A UI deixa o valor editavel e apresenta `org-community-main` como default.
- Isso e um **risco candidato, nao uma falha confirmada**: a auditoria desta fase nao consultou fontes de persistencia nem encontrou um contrato verificavel de membership/ownership entre usuario e organizacao. Acesso subsequente por `createdBy` nao prova nem refuta a regra de tenant.
- **Adiamento explicito:** na fase final, conferir o modelo organizacional e as regras de ownership antes de decidir se o servidor deve derivar, validar ou restringir `organizationId`. Nao inventar regra nem alterar agora.
- Revisao read-only independente; sem teste ou mudanca de codigo.

## Revisao independente de seguranca runtime e pipeline

- A configuracao local declara headers de base e HSTS condicional; CSP e rate limit locais nao foram encontrados. Sem evidencias de staging/hosting, nao se conclui ausencia de protecao externa e nao se recomenda inserir CSP/limitador local nesta onda.
- A revisao read-only do workflow, scripts de build e gates nao confirmou um novo defeito elegivel. QA wrappers Windows-only e cobertura financeira de papeis ja constam como riscos conhecidos; nao foram reabertos.
- Sem alteracoes ou testes nesta revisao.

## UI de suporte e fronteira de escopo das elevacoes

- **Correção de fluxo confirmada:** abertura e resposta de tickets retornam `403 csrf_rejected` antes da autorização quando a origem falha; a UI de suporte tratava todo `403` como falta de permissão. `app/account/support/page.tsx` agora diferencia `csrf_rejected` de `forbidden` nas duas mutações. Contrato da API atualizado. `npm run check` (ESLint + TypeScript) passou; sem teste de browser.
- **Risco de acesso confirmado, correção adiada:** `/api/admin/elevations` concede a `finance_admin` a fila completa; aprovar/rejeitar também só verifica a role financeira/admin e o ID, sem validar o domínio da solicitação. A política de elevação inclui ações não financeiras de alto risco, como bloquear usuários e alterar permissões. Isso diverge da decisão aprovada de restringir visibilidade por domínio.
- **Dependência/limite:** para filtrar com segurança e impedir decisão por ID fora do domínio, é preciso validar a classificação de cada registro de elevação na fonte persistida. Como isso toca persistência, a correção fica reservada à fase final; não substituir por bloqueio geral sem confirmar fluxos financeiros que dependem de elevação.
- **Revisões:** agentes independentes de suporte, campanhas e escopo admin. Campanhas e pipeline/runtime não renderam correção nova elegível; o risco de `organizationId` continua UNKNOWN e adiado como registrado acima. Sem alteração em persistência ou execução de testes nesta revisão.

## Links de afiliado — ownership, validação e guarda

- **Ownership verificado:** em RBAC ativo, GET e POST exigem actor e role `affiliate` ou `platform_admin`; afiliados leem/criam sob o próprio `actorId`, e apenas `platform_admin` pode escolher `ownerId` alternativo. `targetPath` usa `isSafeInternalPath`; a resposta é projetada por allowlist. Nenhum bypass confirmado nesta inspeção.
- **Defeito corrigido:** a API validava `label`/`channel` usando `trim()` para detectar vazio/comprimento, mas encaminhava os valores originais ao criador. Agora envia ambos aparados, alinhando a entrada direta com a UI.
- **Reconciliação documental:** o resumo global da proteção same-origin afirmava que somente ativação/pausa dos links tinha guarda, embora `POST /api/affiliate/links` já chamasse o mesmo helper. Corrigido o resumo; a seção específica já documentava a guarda de criação.
- **Escopo e validação:** fora da análise ficaram conversões, atribuição, receita/comissões, payouts e store/persistência. `npm run check` e `git diff --check` passaram; nenhum teste funcional/browser executado.

## Navegação de categorias da loja

- **Comportamento confirmado no código:** `Linha autoral` usa `segment=Customizada`; Campanhas, Fardamento e Acessórios usam categorias da taxonomia compartilhada. Header desktop, menu mobile e rodapé apontam para esses filtros.
- `/shop` aceita somente categorias/segmentos da taxonomia, combina os dois filtros e mantém parâmetros não relacionados na URL; valores desconhecidos não são aplicados e resultam no catálogo geral.
- **Ajuste mínimo:** rótulo do atalho mobile foi corrigido de “Acessorios” para “Acessórios”. Sem mudança de regra, catálogo ou dado. Dois revisores independentes não encontraram divergência funcional; sem browser e sem prova da disponibilidade real dos produtos.
- `npm run check` (ESLint + TypeScript) passou após a alteração de copy.

## Mudanças de sessão cross-tab e acesso indisponível a localStorage

- **Achados confirmados:** (1) logout só atualizava o `UserContext` da aba atual, permitindo que outra aba mantivesse dados privados em estado React; (2) a troca de papel ativo atualizava o cookie compartilhado e apenas o contexto da aba iniciadora, deixando outras abas com role/UI obsoletas; (3) limpeza direta de chaves legadas podia lançar se `localStorage` estivesse indisponível, inclusive no efeito que agenda a leitura inicial da sessão.
- **Correção:** chaves legadas são removidas via helper best-effort; a falha de storage não impede inicialização nem logout. Logout e troca de papel confirmados emitem eventos tipados via `BroadcastChannel`, com `storage` event como fallback. Abas receptoras de logout limpam estado e vão para login; troca de papel recarrega a rota para revalidar a role do cookie.
- **Revisão independente:** auditoria de armazenamento não encontrou PII adicional persistida fora das superfícies excluídas; revisão do lifecycle cross-tab pediu valor único para fallback, implementado como timestamp + valor aleatório. Revisão da extensão de troca de papel confirmou o descompasso e aprovou a propagação; a navegação de logout e reload de role evita o estado visitante transitório.
- **Limites/validação:** address book foi excluído (retenção manual aprovada), assim como cart/checkout/pedidos e persistência. `npm run check` (ESLint + TypeScript) passou após incluir troca de papel; sem teste real de browser/multiaba. Se `BroadcastChannel` e storage estiverem indisponíveis, não há garantia de sincronização entre abas.

## Expiração da sessão e aba em primeiro plano

- **Achado confirmado por revisões independentes:** token assinado expira em sete dias e o servidor o rejeita, mas uma aba já aberta só consultava a sessão no mount/troca de papel. Sem navegação ou chamada de API, contexto autenticado e conteúdo privado já carregado permaneciam visíveis além do TTL.
- **Correção:** `GET /api/auth/session` expõe o tempo restante derivado do `expiresAt` assinado como `expiresInSeconds`. `UserContext` agenda uma revalidação no prazo e verifica de novo ao retomar uma aba após o prazo; em chamadas de expiração, não atualiza registro/cadastro. Sessão inválida limpa o estado e encaminha ao login. Campo aditivo, consumers antigos ignoram-no.
- **Limite arquitetural:** token é stateless; revogação remota antes do prazo não é suportada/provada nesta mudança. A revalidação cobre expiração TTL; eventos explícitos de logout/troca de role são cobertos pelo canal cross-tab já descrito.
- **Validação:** dois revisores independentes aprovaram a compatibilidade do campo aditivo e o ciclo timer/visibility. `npm run check` passou; `npm run test:session-token` passou (11/11); `git diff --check` será registrado após a revisão final. Sem browser/espera de sete dias. Nenhuma store, banco ou rota financeira foi acessada.
- **Limite de precisão:** API fornece segundos restantes inteiros; deadline do cliente inclui pequena margem para não encerrar antes do servidor, então conteúdo pode permanecer visível por um intervalo curto na fronteira. Autorização do backend continua rejeitando o token expirado.

## Busca guiada: retry, mobile e acessibilidade

- **Achados:** estado vazio bem-sucedido usava título que sugeria falta de conexão; erro instruía tentar novamente sem oferecer ação; sugestões e tendências eram ocultadas em telas pequenas; estados de carregamento/resultado não eram anunciados por tecnologia assistiva. `autoFocus` e a ordem de foco do hook deixavam o fechamento/restauração do foco dependente do elemento interno que desaparecia. A função inline de Escape também reinicializava o efeito do trap após renders. A revisão independente detectou que a lista estática de foco permitia escapar com Tab após mudanças dinâmicas nos resultados.
- **Correção:** título distingue vazio de erro; botão executa nova busca com a consulta atual; sugestões aparecem também no mobile; região `aria-live` anuncia estados resumidos. O foco inicia no input e retorna ao botão de busca; hook mantém o callback Escape atualizado sem reinstalar o trap a cada render e recalcula limites de foco em cada tecla Tab.
- **Validação/limites:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram após a correção. Revisão independente confirmou os demais itens, apontou os casos de foco dinâmico e aprovou o ciclo final. Sem validação com navegador, teclado ou leitor de tela. Sem consultas a stores, banco, pagamento ou persistência.

## Acessibilidade da home e integridade da navegação por papel

- **Achados P2 confirmados:** controles anterior/próximo do carrossel de leituras não tinham nome acessível; o FAQ da home não anunciava estado aberto/fechado nem associava o botão ao painel. O FAQ da Central de Ajuda já fornece padrão equivalente.
- **Correções:** botões do carrossel agora têm `aria-label` e `type="button"`; cada pergunta declara `aria-expanded` e, quando aberto, `aria-controls` apontando para o painel montado. Revisão independente confirmou nomes e associação sem regressão.
- **Auditoria negativa:** navegação dos painéis por papel, namespaces e links administrativos de suporte/produção foi confrontada com páginas e guards; nenhum destino divergente foi confirmado. Rotas de finanças tiveram somente existência conferida, sem auditoria de lógica.
- **Validação/limites:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Não houve teste com navegador/leitor de tela; nenhum dado, store, banco ou superfície financeira foi acessado.

## Coerência de helpers compartilhados e taxonomia de catálogo

- **Helpers revisados sem ação:** `isSafeInternalPath`, `readJsonRequest`, `sameOriginMutationErrorResponse`, `PRIVATE_NO_STORE_HEADERS` e `getCampaignEligibilityErrorMessage` têm consumidores reais e fronteiras distintas. Cache `no-store` em fetch do cliente e header de resposta protegem direções diferentes. Não criar abstração para duas funções locais de redirect de poucas linhas sem reuso suficiente.
- **Exclusão explícita:** a rota de `ops-alerts` contém parsing JSON direto, mas mistura risco financeiro; não foi examinada. Nenhuma conclusão sobre payload/segurança dessa rota.
- **P2 corrigido — taxonomia duplicada:** `BrandCatalogCategory`, `PublicCampaignProduct.category/segment` e `CATEGORY_LABELS` repetiam valores da taxonomia canônica. Os tipos agora derivam de `CatalogCategory`/`CatalogSegment`; slug permitido e rótulo são calculados de `CATALOG_CATEGORIES`. Revisão independente não encontrou consumidor esquecido ou mudança observável para os valores atuais; `categoryFilters` é editorial e permanece separado.
- **P3 arquitetural corrigido — tipo de persona na fronteira store:** `RegistrationPersona` agora tem uma única definição em `registration-persona.ts`, consumida por contrato, fluxo, rotas e store; o store reexporta o tipo para compatibilidade. O antigo acoplamento era type-only e não alterava runtime, mas invertia conceitualmente o contrato de domínio. Nenhuma query, serialização, schema ou comportamento de store mudou. Revisor de arquitetura aprovou a extração como independente da persistência.
- **Validação:** `test:registration-draft-progress` passou 2/2, `test:registration-contract` 11/11, `npm run check` passou ESLint e TypeScript e `git diff --check` passou. A validação não executou database, runtime, browser ou CI remoto.
- **Validação:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram após a consolidação. Nenhum teste runtime foi executado; nenhuma store foi lida e nenhuma mudança de banco/pagamento foi feita.

## Allowlist estrita nos contratos de criação de catálogo e obra

- **Achado confirmado:** os dois handlers validavam tipos/campos conhecidos, mas aceitavam chaves extras. Em catálogo, o payload raiz era espalhado para `createCatalogItem`; em artwork, o objeto `metadata` era repassado integralmente para `createArtwork`. O impacto de persistência não foi examinado e não é afirmado como exploit.
- **Correção:** `hasOnlyKeys` compartilhado é usado no contrato de cadastro, no catálogo e em artwork. Catálogo rejeita extras no objeto raiz, imagens detalhadas/mockups, variantes e política de preço; o mapa `colorImages` mantém chaves dinâmicas e exige valores string não vazios. Artwork rejeita extras no objeto raiz, metadata e applicability. Payload malformado segue `422 validation_error`; parser mantém teto existente de 128 KiB/413.
- **Compatibilidade:** revisão independente comparou formulário do artista e fixtures QA: todos usam campos permitidos. Não há UI interna localizada que crie catalog item via POST base; admin usa bootstrap/transições. Risco residual: automações/clientes externos não inventariados podem depender do comportamento permissivo, pois o endpoint não tem versionamento explícito.
- **Contrato:** `docs/API_CONTRACTS.md` agora explicita campos permitidos e rejeição de chaves extras.
- **Validação/limites:** `npm run check` (ESLint + TypeScript), `git diff --check` e `npm run test:registration-contract` (8/8) passaram. O runner foi atualizado para resolver o helper compartilhado em módulo `data:`; teste confirma que a extração preserva o contrato de cadastro, mas não é teste direto das allowlists dos endpoints. Gates de integração que usam banco não foram executados; nenhuma store foi lida ou alterada.

## Cabeçalhos HTTP e indexação de áreas privadas

- **Evidência local:** `next.config.ts` aplica `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, Permissions-Policy e HSTS condicional (`max-age=31536000` quando `isProductionLikeEnvironment()`); não define CSP. Não foram encontrados `middleware.ts`/`proxy.ts` locais nem outra declaração de CSP no código fora de documentação.
- **Classificação:** ausência de CSP na configuração versionada é um gap de defesa em profundidade P2 no repositório, mas não comprova ausência no navegador: CDN/hosting pode injetá-la. CSP entregue permanece UNKNOWN até inspeção de staging. Nenhuma política foi inventada/ativada sem conhecer headers efetivos e compatibilidade com scripts/recursos.
- **HSTS:** configuração compila o header apenas quando variáveis classificam ambiente como production-like; domínio/ambiente efetivo não foi consultado. Não adicionar `includeSubDomains` ou `preload` sem evidência de HTTPS universal para subdomínios.
- **Indexation (revalidated 2026-10-30):** `next.config.ts` now derives `X-Robots-Tag: noindex, nofollow` matchers from canonical `ROLE_HOME_ROUTES`, covering all private role roots, including `/finance`. Legacy redirect response headers remain unverified at runtime. This reconciles an earlier explicit finance-content exclusion: the financial domain was excluded from content review, but its private namespace still receives the anti-indexing header. Hosting/CDN delivery remains UNKNOWN; noindex is not authorization.
- **Limites/validação:** auditorias independentes de segurança HTTP e cobertura de indexação; sem build, deploy, inspeção de hosting/CDN ou teste de staging. Nenhum código alterado nesta onda.

## Limitação de frequência e abuso de APIs não financeiras

- **Achado confirmado no repositório (P2):** handlers de login, cadastro, criação/resposta de ticket, busca pública de catálogo e submissão de artwork não implementam rate limit, cooldown, contador de tentativas, `429`/`Retry-After`, CAPTCHA ou gate de bot. Há autenticação/escopo, validação e limites de bytes/query, que não limitam frequência.
- **Configuração local:** busca em `app/api`, helpers, `config`, `infra`, `.github/workflows` e `docker-compose.yml` não encontrou limiter ou WAF versionado; compose contém somente MySQL/Adminer e não configura proxy web. Confirma somente ausência visível no repositório.
- **Risco e próximo passo:** login pode receber tentativas repetidas; cadastro e tickets podem ser abusados; search e artwork podem ser chamados em alta frequência. Defesa em CDN/hosting permanece UNKNOWN. Confirmar plataforma e staging antes de projetar teste operacional e política distribuída por IP/conta/ator; não substituir por limiter em memória de processo.
- **Validação/limites:** dois revisores independentes cobriram aplicação e configuração de deploy sem ler stores, usar rede, editar arquivos ou executar testes. Rotas financeiras excluídas. Resposta do usuário com URL/plataforma de staging solicitada para a próxima verificação.

## Limites de entrada do cadastro

- **Achado:** o formulário e o contrato validavam limites diferentes: os nomes do formulário não tinham validação visível consistente; o endpoint limita `fullName` principal a 3–200 e a senha a 6–1024, mas drafts podiam trazer nomes muito longos. Campos textuais adicionais não tinham limites individuais definidos.
- **Correção:** constantes compartilhadas documentam limite do nome e senha; a interface valida os campos de nome requeridos por persona e limita os quatro inputs pertinentes; o contrato HTTP impõe até 200 caracteres a cada um dos três campos de nome presentes no draft, aceitando vazio para preservar perfis incompletos. A allowlist de campos existente permanece.
- **Limites:** teto agregado de body 16 KiB permanece. Nenhum novo limite de negócio foi inventado para manifesto, interesse ou outros textos. Não foram lidas stores nem alterada persistência/banco. Pagamentos e problemas de banco permanecem adiados conforme prioridade acordada.
- **Validação:** revisão independente do contrato/UI; `npm run test:registration-contract` 10/10; `npm run check` (ESLint + TypeScript); `git diff --check` sem erros.

## Jornada de envio de obra — validação coerente com API

- **Achado P2 confirmado:** o formulário de `/artist/portfolio` permitia enviar tema e categoria vazios, enquanto `POST /api/artworks` exige ambos como texto não vazio após `trim`. A resposta `422` era genérica e só ocorria depois do envio.
- **Correção mínima:** tema e categoria são obrigatórios na interface; validação explícita de `trim` bloqueia texto composto por espaços, associa mensagens aos campos com `aria-invalid`/`aria-describedby` e limpa o erro daquele campo durante a edição. A guarda do servidor permanece como autoridade para clientes diretos.
- **Contrato:** `docs/API_CONTRACTS.md` agora declara o requisito desses campos e a regra de tags observada no handler; lista vazia de tags continua aceita.
- **Revisão independente:** confirmou o caminho formulário/API e que erros inline são acessíveis e não ficam obsoletos. Campos vazios ainda usam a validação nativa do navegador por causa do atributo `required`; valores de espaços usam a mensagem inline.
- **Validação/limites:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem browser/runtime e sem leitura ou alteração de store, banco, pagamento ou persistência.

## Matriz de jornadas — gates QA desatualizados

- **Contradição confirmada:** `docs/JOURNEY_MATRIX_BY_ROLE.md` recomendava `qa:role:closure` e `qa:base:roles` como evidência ativa, mas `package.json` os marca como quarentena/fail-fast. A mesma matriz ainda recomendava `qa:role:journeys` sem registrar que a suite inclui `finance_admin`, impedindo seu uso isolado na auditoria não financeira.
- **Correção documental:** a matriz agora distingue objetivos de jornada dos gates atuais e exige evidência decomposta por domínio e papel; os gates em quarentena não são propostos como prova.
- **Limite:** mudança apenas documental, baseada nos scripts versionados e no escopo vigente; nenhum gate foi executado. Pagamentos, banco e persistência continuam fora.

## Pista reservada — conversao de afiliado

- Uma revisao read-only e limitada sinalizou `POST` de conversao de afiliado como possivel superficie de entrada/CSRF sem contrato explicitamente confirmado. A rota cruza atribuicao/referral e pode afetar apuracoes financeiras; **nao classificado como falha confirmada**.
- **Adiamento:** nao reabrir nem alterar a rota nesta frente. Na fase final, verificar contrato, autenticacao, origem, idempotencia e impacto em atribuicao/financeiro com contexto apropriado. O handler foi apenas apontado na triagem e nao foi auditado; nenhuma falha esta confirmada.

## Criacao de campanha — campos obrigatorios alinhados com API

- **Achado P2 confirmado por dois revisores:** o formulario permitia enviar `organizationId`, `name`, `description` e `progressivePriceRule` vazios ou com espacos; o handler `POST /api/campaigns` rejeita cada campo quando `trim()` fica vazio, mas a UI so apresentava erro generico apos `422`.
- **Correcao:** os quatro campos agora sao requeridos na interface e validados por `trim()` antes do POST. Mensagens acessiveis sao associadas individualmente; editar um campo limpa apenas seu erro. O default atual de `organizationId` permanece e nenhuma regra de ownership foi inferida.
- **Revisao independente:** revisor de contrato confirmou a divergencia UI/API; revisor de UX aprovou o diff, fluxo de erro, nomes acessiveis e limpeza dos erros.
- **Validacao/limites:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste de browser/runtime. Nenhum store, modelo organizacional, banco, payment ou persistencia foi aberto ou alterado. A verificacao de pertencimento de `organizationId` permanece adiada conforme registrado na secao propria.

## Contrato de entrada do login e conflito de cadastro duplicado

- **P3 corrigido:** o navegador validava o formato do e-mail, mas `POST /api/auth/login` aceitava qualquer string com comprimento suficiente e encaminhava-a à autenticação. O handler agora reutiliza `isValidEmail` do contrato de cadastro, preserva a faixa 4–254 após trim e passa o e-mail aparado à autenticação. Não altera senha, casing, sessão nem fluxo de identidade.
- **Teste:** `tests/registration-contract.test.mjs` acrescentou casos para e-mail válido, inválido e espaços externos; `npm run test:registration-contract` passou 11/11. Revisão independente confirmou que o import do helper não carrega store/database em runtime e aprovou o `trim()` final. `npm run check` e `git diff --check` passaram.
- **Decisão sobre 409:** `POST /api/auth/register` continua retornando `409 email_already_exists`; a interface informa o conflito e oferece link direto para `/login`. A resposta é funcionalmente honesta no ambiente atual. Torná-la genérica sem confirmação/recuperação verificada não oferece caminho para recuperar a conta e ainda pode ser inferida por diferenças de status/cookie.
- **Risco residual:** o 409 público confirma que o e-mail está cadastrado (account enumeration). Manter explícito neste ciclo por coerência com o fluxo disponível, sem afirmar mitigação. Reavaliar antes de produção junto com confirmação/recuperação de e-mail e controles efetivos contra abuso; configuração de rate limit/CDN segue UNKNOWN.
- **Limites:** auditoria estática; nenhuma store, fonte de identidade, banco, persistência ou autenticação real foi aberta/executada. Nenhuma alteração em meios de pagamento.

## Central de Ajuda — reauditoria de destinos e estados acessiveis

- **Revisoes independentes:** os CTAs examinados apontam para rotas existentes (`/account`, `/account/orders`, `/account/support`, `/policies`); a busca cobre as categorias e expõe estado vazio por `role=status`; categorias usam `aria-pressed` e acordeoes comunicam `aria-expanded`/painel. Nenhuma falha nova corrigivel foi confirmada.
- **Conteudo operacional:** prazos, elegibilidade de troca e cobertura logistica nao foram validados contra fonte operacional/legal aprovada. Permanecem UNKNOWN; nao inferir veracidade nem editar politica com base apenas na copy da propria pagina.
- **Limite:** revisao estatica de UI/layout; sem browser/runtime, stores, pedidos, persistencia, banco ou financeiro. Nenhum codigo alterado.

## Integridade estatica de ativos visuais locais

- **Verificacao de referencias literais:** varredura de strings `/assets/...` e `/brand/...` em `app`, `components` e `lib` encontrou 93 caminhos unicos. O verificador sensivel a caixa encontrou quatro alvos JPG ausentes em `lib/product-artwork.ts`, mas sao chaves de compatibilidade, nao destinos: `normalizeEditorialCatalogAssetPath()` as converte para quatro SVGs existentes. Os outros 89 caminhos literais resolveram para arquivos com grafia exata em `public/`.
- **Caminhos de mockup derivados:** 96 PNGs sob `public/assets/products/mockups` foram comparados com seus destinos SVG derivados em `public/assets/editorial/catalog`; nenhum destino faltou. As quatro chaves legadas tambem resolveram para destinos existentes.
- **Entrega visual:** revisor independente nao encontrou problema concreto de `priority`, `sizes`, lazy loading, dimensoes ou fallback em `AppImage`, hero da home, destaque de produto ou Journal. Leitura estatica, sem medicao de navegador/Core Web Vitals. Descricoes de alt nao foram julgadas sem inspeção visual das imagens.
- **Limites:** referencias construidas a partir de slugs/valores de runtime e ativos servidos fora destas pastas nao foram exaustivamente validados. Nenhum codigo foi alterado; nenhuma store, banco, pagamento ou persistencia foi acessada.

## Texto alternativo do hero da home

- **Achado P2 de acessibilidade:** as tres imagens informativas do hero usavam `alt` de baixa informacao (`Fé 1/2/3`). Isso nao identificava produto nem conteúdo editorial.
- **Correção:** os alts agora descrevem o mockup frontal da camiseta e as mensagens editoriais realmente presentes nos SVGs: direcao/colecao e manifesto. A revisao independente considerou cada imagem informativa, nao puramente decorativa.
- **Evidencia/limite:** propostas baseadas no texto e nos metadados dos SVGs e aprovadas por revisao independente; os SVGs nao foram renderizados para avaliacao visual. `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem browser/leitor de tela.

## Auditoria de alt text editorial — rodada atual

- Revisão por SVG e contexto encontrou rótulos genéricos ou divergentes em mosaico UGC, Ruah TV, faixa editorial, artes de marca, seção sobre nós, arte da categoria e Estúdio AI. Os alts agora descrevem o texto/conceito específico de cada asset; repetição de SVG no mosaico mantém alt correspondente. A arte de fundo do manifesto em `/quem-somos` continua com alt descritivo porque não replica o título HTML e transmite uma mensagem complementar.
- Escopo: conteúdo editorial público. Nenhuma alteração em lojas, pagamentos, banco ou persistência.
- **Revisão independente:** aprovada quanto à semântica e extensão. As duas repetições visuais no mosaico agora têm `alt=""`, pois o mesmo conteúdo já é anunciado na primeira ocorrência; o revisor independente confirmou que não há conteúdo exclusivo nas cópias.
- **Validação:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram (exit 0). As mensagens de CRLF do Git se referem ao estado de vários arquivos previamente modificados; nenhuma ação foi feita em `.agents/session-state.json` nesta onda.

## Sessão autenticada — respostas de sessão sem política explícita de cache

- **Achado P2 de hardening, sem exposição confirmada:** login (`app/api/auth/login/route.ts`), cadastro (`app/api/auth/register/route.ts`) e troca de papel (`app/api/auth/session/active-role/route.ts`) retornam `AuthSession` no JSON, mas não definiam `Cache-Control`. Endpoints adjacentes `GET /api/auth/session` e `GET /api/auth/registration/me` já usam `PRIVATE_NO_STORE_HEADERS` (`lib/http-cache.ts`). A ausência não prova armazenamento indevido, mas tornava inconsistente a proteção de respostas autenticadas.
- **Correção:** aplicado `private, no-store` aos sucessos de login, cadastro e aos dois ramos de sucesso da troca de papel. Payload, status, validações, autorização e cookies foram preservados. `docs/API_CONTRACTS.md` agora registra a política dos três contratos.
- **Revisão independente:** confirmou os quatro ramos, preservação de JSON/status/cookies e correspondência entre handlers e contratos. Não leu stores nem executou testes.
- **Validação:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram (exit 0). Nenhum teste/runtime executado.

## Lacuna de cobertura QA não financeira

- **FACT:** o workflow `.github/workflows/quality-and-smoke.yml` executa teste de token de sessão, contrato de cadastro, governança PR, build e smoke HTTP de `/`, `/shop`, `/product/1` e `/checkout`; não executa gates runtime de rotas/RBAC. O smoke de checkout está fora da fase atual e os smokes públicos só atestam HTTP bem-sucedido.
- **FACT:** `qa:role:journeys` inclui `finance_admin`, pedidos, afiliados e produção; o runner recompila e apaga `.next`. `qa:auth:cookie` também inclui `/api/orders`. Nenhum dos dois é seguro como evidência desta fase e não foram executados.
- **FACT:** `qa:routes` é estático, não roda no workflow e não comprova autenticação/autorização em runtime. Não foi confirmado bypass nas famílias de rotas não financeiras revisadas nesta onda.
- **QA estático executado:** `npm run qa:routes` passou (`ROUTES-01` a `ROUTES-06`), verificando canonicalização e destinos legados selecionados. Não comprova autorização em runtime nem elimina a lacuna de cobertura por papel.
- **Próxima ação recomendada (INFERENCE):** mapear estaticamente autorização server-side das APIs usadas pelos namespaces não financeiros, antes de qualquer proposta de gate runtime isolado. Não criar suite redundante nem executar runner amplo.
- **Contradição documental resolvida por hierarquia:** `docs/EXECUTION_TRACKING.md` ainda registrava em snapshot de 2026-08 uma frente de payment/outbox como ativa. `docs/README_DOCS_HIERARCHY.md` define `ACTIVE_FRONT` como dona da frente atual e `EXECUTION_TRACKING` como snapshot sem autorização isolada. Adicionado aviso de snapshot histórico para evitar reabertura durante esta fase.
- **Limites:** investigação estática; pagamentos, checkout/pedidos, finanças, referral/attribution, stores, banco, schema, migrations e persistência ficaram excluídos. CSP/rate limit/proxy continuam dependendo de evidência de staging.

## Mapa estático de acesso por namespace e navegação

- **Divergência documental P2 corrigida:** antes da edição, `docs/WORKFLOW_RBAC_ACCESS_MATRIX.md` liberava `/account/*` para todos os papéis; o guard em `app/account/layout.tsx` permite somente `customer` e redireciona os demais para a home própria. `docs/ROUTES.md` também define `/account/*` como jornada do cliente e proíbe dashboards não-customer de apontarem para lá. A matriz agora reflete `customer` permitido e os demais bloqueados. Nenhuma regra de runtime foi alterada.
- **Revisão independente:** confirmou coerência da matriz corrigida com o guard e `ROUTES.md`; `/register` é uma superfície separada de perfil autenticado, não altera a regra de `/account/*`. Definir a matriz completa de acesso de `/register` permanece fora desta correção.
- **Inventário de navegação:** destinos de dashboard verificados para artist, community_manager, supplier, affiliate, curator, support_agent e production_operator existem e correspondem aos guards revisados. Nenhum link órfão/mismatch não financeiro confirmado. A revisão verificou existência e guard, não o conteúdo funcional das telas nem as APIs acionadas.
- **Limite arquitetural:** `RoleNamespaceGuard` é client-side; ocultar/redirecionar tela não substitui autorização server-side. Esta onda não verificou a totalidade das APIs de cada papel.
- **Validação:** a alteração da matriz é documental; `npm run qa:routes` passou após o alinhamento. Sem app, navegador ou teste de autorização runtime.

## Consentimento de artista sem texto/versionamento visível

- **GAP confirmado — prioridade alta antes de exigir este aceite:** `app/artist/portfolio/page.tsx` mostra somente “Aceitar termo base” e envia `{}` para `POST /api/terms/accept`; não apresenta texto, versão ou link ao instrumento nem informa sucesso após a resposta. A página `/policies` inspecionada contém políticas operacionais da loja, sem o termo específico de artista.
- **Código observado:** o handler deriva `artist_base` do papel ativo e calcula a versão pelo servidor (`TERM_VERSION_ARTIST_BASE` ou fallback `v1` em `lib/term-version.ts`); não há endpoint de leitura do texto/versionamento identificado neste recorte. Cadastro separado usa checkbox e aponta para `/policies`, mas não demonstra que o termo de artista mostrado ali corresponda a `artist_base`.
- **Risco/limite:** isso confirma uma lacuna de informação/feedback no fluxo, não uma conclusão jurídica de não conformidade. Se repetição do POST cria registro duplicado ou reconcilia aceite anterior é UNKNOWN; o store não foi aberto.
- **Revisão independente:** confirmou a lacuna de informação e a ausência de conteúdo acessível antes do POST; recomendou não habilitar o aceite até haver texto aprovado, fonte/versionamento compartilhados com o servidor e estado de sucesso visível.
- **Decisão implementada:** o usuário autorizou suspender o aceite até que o instrumento aprovado e versionado esteja disponível para leitura. A suspensão server-side/UI está registrada na seção “Artist base-term suspension” abaixo; reativação continua dependendo da publicação da fonte oficial.
- **Escopo:** nenhuma store, banco ou persistência foi inspecionada; sem execução de app/teste. Pagamentos não envolvidos.

## Hardening de contrato e cache — termos e campanhas

- **Termos:** `POST /api/terms/accept` já recebe `{}` do cliente e deriva ator, tipo de termo e versão do servidor. O handler agora autentica antes de ler o corpo, limita o JSON a 2 KiB, exige objeto vazio e responde `413 payload_too_large` ou `422 validation_error` conforme o caso. Sucesso `201` inclui `Cache-Control: private, no-store`. A semântica e a persistência do aceite não foram alteradas.
- **Campanhas:** respostas bem-sucedidas que retornam dados em criação, mutações de estado e operações de vínculo de produto agora usam `private, no-store`, alinhando-as aos GETs autenticados. O contrato foi atualizado.
- **Classificação:** hardening de contrato/cache; não foi demonstrado abuso de payload, cache compartilhado ou exposição de dados. Sem mudança de regra de negócio.
- **Limites:** não inspecionados stores, banco, migrations ou persistência. Não executado teste de app/browser. Termo aprovado e versão jurídica ainda dependem da decisão humana já registrada acima.

## Autorização server-side e consistência de cache — catálogo, artes e operações

- **Cobertura estática independente:** curadoria/admin têm autorização de catálogo e revisão; submissão de arte exige ator e papel permitido; artistas/gestores veem apenas suas obras; tickets e contexto de suporte aplicam papéis e escopos observáveis nos handlers. Não foi confirmado bypass em RBAC ativo nos recortes revisados. Isso não substitui validação runtime nem auditoria de stores.
- **Hardening aplicado:** criação/revisão de obras e criação/reuso de item de catálogo agora retornam `Cache-Control: private, no-store`, consistente com as leituras privadas e com a sensibilidade da resposta autenticada. Contrato sincronizado; não foi demonstrado cache ou exposição indevida anterior.
- **Lacuna de interface a validar:** a busca de consumidores em `app`/`components` encontrou listagem, transições e bootstrap de catálogo no painel admin, mas nenhum consumidor para `POST /api/catalog-items`. O endpoint está autorizado para curator/admin; não assumir que sua ausência de UI é intencional nem criar fluxo sem definir o ator e o trabalho esperado.
- **Conflito funcional corrigido:** `POST /api/catalog-items` autoriza somente `curator`/`platform_admin`; foi removido o gate `industry_base`, que esses papéis não conseguem aceitar pelo endpoint de termos. As exigencias de `industry_base` continuam em acoes de campanha de `community_manager`. Revisoes independentes confirmaram o bloqueio quando `TERMS_ENFORCE_INDUSTRY=true`, sem bypass de RBAC.
- **Riscos diferidos:** vínculo real de `organizationId` com o ator depende de registro/persistência. Rotas de produção/envio cruzam pedido e reconciliação financeira; não foram alteradas nem concluídas nesta fase. Dados de pedido e stores ficaram fora do escopo. Alterações de banco, migrations e pagamentos continuam reservadas para a última fase.

## HTTP headers and public surfaces - static review

- Confirmed in next.config.ts: global nosniff, strict-origin-when-cross-origin, X-Frame-Options SAMEORIGIN, and Permissions-Policy disabling camera/microphone/geolocation. HSTS max-age=31536000 is added when the build classifies the environment as production, staging/homologation, preview, or external HTTPS URL.
- P2 hardening gap: no Content-Security-Policy was found in repository configuration. The app uses remote and inline Google Analytics scripts, inline JSON-LD, and HTTPS images from variable origins. A strict policy needs source inventory plus nonce/hash strategy and compatibility validation; no permissive policy was added blindly.
- Public surfaces reviewed: catalog listing projects published items only; search caps q at 80 characters and returns up to 8 results. Public campaign details are exposed only when active; inactive campaigns return generic state/message. No private-data leak was confirmed in reviewed code. Public catalog/campaign responses lack explicit cache policy; stale behavior depends on framework/deployment and needs runtime verification.
- Rate limiting/proxy: no app-level login/registration rate limit was found. This does not prove absence in WAF/proxy. Effective headers, rate limit, CSP, and proxy behavior require staging/deploy evidence and remain deferred.
- Limits: static review only, without browser/staging/proxy/runtime. No changes in this area. Payments and database/persistence inspection excluded.

## Administrative registration privacy - independent cross-check

A read-only review confirmed GET list/export and PATCH status/reminder actions are restricted to platform_admin under active RBAC; finance_admin, curator, and support_agent are denied. List/export declare no-store, list metadata uses an allowlist, CSV columns are explicit, and status activation checks completeness/current consent. No actionable authorization gap was confirmed. A support_agent-specific customer filter branch exists but is unreachable under active RBAC; do not remove as opportunistic cleanup without confirming local QA use.

## Elevation queue - phase boundary clarified

The current `requireElevationIfNeeded` callers found are payout/refund routes only, which are reserved for the final finance phase. `GET /api/admin/elevations` and approve/reject currently allow finance_admin to read/decide by arbitrary request ID; the request API accepts free-form action/entity/scope strings, so requester-provided scope cannot safely classify records. No nonfinancial elevation consumer was found in the application UI. Defer all elevation visibility/decision changes until the finance phase can define a server-owned action/entity allowlist and preserve active payment workflows. Do not modify stores/schema now. The earlier domain-scope decision remains frozen for Impact Reviews and audit logs; extension to elevation queues requires explicit scope confirmation.

## PDP variant and availability consistency - updated 2026-10-31

- [FACT] CatalogItem variants expose an ID, free-form label, image, price, and inStock flag, but no structured color/size dimensions. PDP and ProductCard previously submitted a default/display variant independently of the selected color and size.
- [DECISION] The user chose to suspend purchase until color/size can be mapped to a verifiable SKU, and to retain the existing server rejection for inStock=false.
- [IMPLEMENTED] A shared readiness constant closes purchase actions for the product page, mobile sticky CTA, shared cards used on home/shop/category, cart page/drawer checkout CTAs, and direct rendering of the checkout steps. Cart contents remain visible/editable and receive an explanatory message; checkout's step 3 success rendering remains available. Product JSON-LD omits Offer while purchase is unavailable.
- [VALIDATION] Independent security review previously found and helped close the ProductCard quick-add bypass. This wave's independent UI review confirmed empty/legacy cart behavior, direct `/checkout` blocking, return navigation, accessible message association, and success-state exception. `npm run check` and scoped `git diff --check` passed. No browser/runtime validation was performed.
- [LIMIT] This is a presentation-level gate, not a security boundary. Order API/server acceptance was not inspected or changed in this wave; verify authoritative color/size-to-SKU enforcement in the reserved order/payment phase before reopening purchases, without weakening the `inStock=false` rejection. No schema, database, payment-provider or payment-method behavior changed.
- [DEFERRED PAYMENT-ADJACENT UI] Independent review observed that after successful checkout clears the cart, the success view may still render `CheckoutOrderSummary` with a zero total. This is a post-payment result presentation and was not changed in this phase; reconcile it with the authoritative order/payment result in the reserved final phase.

## Decisao aprovada - escopo de elevacoes

O usuario confirmou: platform_admin tem acesso total; finance_admin somente a elevacoes financeiras; curadoria/suporte nao ganham decisao por esta rota sem processo proprio. Implementar a regra junto da ultima fase financeira: os consumidores atuais de `requireElevationIfNeeded` sao payout/refund, e a classificacao precisa usar acao/entidade definida no servidor, nunca `scope` livre enviado pelo solicitante. Preservar fila e mutacoes financeiras existentes; sem alterar agora.

## Public API cache policy - dynamic publication state

- Changed `GET /api/catalog-items` public listing and `GET /api/campaigns/:id/public` (including not_found) to send `Cache-Control: no-store`; synchronized `API_CONTRACTS.md`. Publish/unpublish and active/paused transitions can change the fields that should be visible; explicit response policy avoids stale intermediary/browser copies. Public search and admin catalog responses retain their existing private,no-store policy.
- Version evidence: repository uses Next 15.5.x. Official Next.js 15 docs state GET Route Handlers are not cached by default; this correction sets the HTTP response policy for downstream caches and does not assert effective CDN behavior.
- Validation and limits: static handler/consumer review plus independent review; `npm run check` and `git diff --check` to be recorded after final patch. No browser/deploy/CDN test; upstream cache overrides remain UNKNOWN.

Validation update for public cache policy: independent reviewer approved explicit `no-store` on public catalog list and public campaign response (all states/statuses), matching the stale-publication risk and Next 15 behavior. `npm run check` and `git diff --check` passed. Hosting/CDN response still requires staging verification.

## Journal - deeper static revalidation and visual-audit blocker

- Independent UX/route reviews confirmed `/journal` is a real, indexable route with three static snippets and no article body, slug, target link, detail route, or navigable read action. The featured card and list items are static `article` elements. The page labels these as `Destaques editoriais`, counts `Destaques`, and no longer shows reading-time estimates after the user chose the showcase direction. No full editorial content was invented.
- Superseded by the homepage editorial media correction below: the weekly-reading placeholder was rewritten as a description of editorial highlights, and the visual now links to `/journal` without claiming a video or full article.
- Visual audit was not completed: CUA reported browser access host unavailable and no browser inventory, so no valid screenshot could be captured. Findings above are source-level only, not visual/accessibility validation. User-context preflight returned no saved Product Design context.

## Impact Reviews - resposta privada em decisões

- **Inventário:** revisão estática de handlers de mutação comparada com `sameOriginMutationErrorResponse`; os endpoints restantes sem chamada direta são wrappers ou domínios financeiros, de pedidos, afiliados e integrações, que ficam para a fase final.
- **Achado P2 de hardening:** `approve` e `reject` já protegiam origem, autorização e payload; faltava política explícita de cache nos dois JSONs de sucesso, que incluem o registro de revisão decidido.
- **Correção:** ambas as respostas usam `PRIVATE_NO_STORE_HEADERS`. Payload e status permanecem iguais. `API_CONTRACTS.md` foi alinhado.
- **Revisão independente:** confirmou que ambos os ramos mantêm o payload e status 200 e adicionam somente os headers privados; contrato alinhado. O revisor também identificou BOM acidental no início de `API_CONTRACTS.md`, removido após comparação com `HEAD`.
- **Validação:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Nenhum teste/runtime foi executado.

## Catalog transitions - private cache policy

- Finding: authenticated `publish`, `ready`, `unpublish` and `reopen` responses return `CatalogItem` JSON without an explicit cache policy. This is hardening; absence of a header does not prove improper caching.
- Minimal fix: all four handlers now apply `PRIVATE_NO_STORE_HEADERS` to every success, including idempotent publish/ready. Payload, status, guards, transition logic, audit events and persistence are unchanged.
- Contract: `API_CONTRACTS.md` documents `private, no-store` for all four routes and the idempotent cases.
- Independent review confirmed every success path is covered and response semantics are unchanged.
- Validation: `npm run check` (ESLint + TypeScript) and `git diff --check` passed. No test/runtime ran; CDN/hosting behavior remains unverified.
## Acessibilidade - descricao do manifesto artistico

- Finding verified in `app/register/page.tsx`: the visible note explaining that the manifesto is optional at registration but required for artwork submission was not programmatically associated with its textarea.
- Minimal correction: the note now has `id=register-manifesto-help`, referenced by `aria-describedby` on `register-manifesto`. Field label, optionality, validation and submitted value are unchanged.
- Independent review confirmed that the textarea references the visible instruction and its label remains associated; requiredness, validation and value behavior are unchanged.
- Validation: `npm run check` (ESLint + TypeScript) and `git diff --check` passed. No browser/screen-reader runtime validation.

## Janela de disponibilidade de campanhas

- **Decisao do usuario:** `startsAt` e `endsAt` governam a disponibilidade publica; ambas as datas sao inclusivas no fuso operacional do Brasil. Limites ausentes deixam a janela aberta naquele lado.
- **Fuso aplicado:** `America/Fortaleza`, inferido do fuso configurado no ambiente da tarefa. A implementacao centraliza o identificador em `lib/campaign-availability.ts` para permitir ajuste se o fuso oficial de operacao for diferente.
- **Formatos observados (somente serializacao):** respostas do dev store preservam `YYYY-MM-DD`; respostas MySQL do adapter podem ser ISO timestamps. O helper valida a data e compara o dia de calendario sem converter `YYYY-MM-DD` por timezone local. Nenhum schema, query ou dado persistido foi alterado.
- **Superficies cobertas:** detalhe publico/API/metadata, `/shop?campaignId`, contexto de PDP via query/cookie, redirect `/c/:id/shop`, readiness de detalhe, CTA/mensagens/atalhos de gestao. O SSR de `/c/:id` e `/shop` tambem recebe `Cache-Control: no-store`; status continua sendo administrativamente `active`, disponibilidade publica requer status ativo e janela aberta.
- **Coerencia de data e acessibilidade:** a vitrine preserva o dia calendario ao exibir valores date-only/ISO, sem deslocamento de fuso; os campos de inicio/fim agora têm rotulos e instrução inclusiva associada.
- **Risco explicitamente adiado:** cart persiste contexto da campanha e `POST /api/orders` ainda aceita campanha pelo status `active`, sem validar a janela. Como o handler de pedido cruza mutacao/persistencia e regras de preco, nao foi alterado nesta fase. A janela ainda nao pode ser declarada respeitada ponta a ponta; incluir validacao autoritativa de campanha e preco na fase final de pedido/pagamento/persistencia.
- **Revisao independente:** confirmou cobertura dos consumidores publicos, formatos date-only/ISO, limite inclusivo, bloqueio fail-closed, CTA/readiness, headers Next.js 15.5.19 e nenhuma alteracao em cart/order/store/schema. A revisao encontrou e os documentos agora reconciliam o contrato antigo de autoridade de distribuicao.
- **Validacao:** `npm run test:campaign-availability` passou 4/4; `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem runtime, leitor de tela ou validacao do adapter em base isolada.
- **Riscos residuais:** o adapter MySQL pode converter DATETIME via `Date.toISOString()` sem timezone explicitamente declarado; a preservacao da data deve ser comprovada na fase de persistencia. O comportamento de cache em CDN/hosting ainda requer resposta de staging; o cache de navegacao pode reapresentar conteudo ja carregado ao voltar pelo historico. A janela no cart/pedido continua intencionalmente nao aplicada nesta fase.

## Portfolio artistico - erro HTTPS associado ao campo

- **Achado:** `type=url` aceita uma URL sintaticamente valida com `http://`, mas `parseHttpsArtworkAssetUrl` exige HTTPS e recusava a submissao. O erro global nao identificava `sourceAsset`, apesar de tema/categoria ja usarem erro inline acessivel.
- **Correcao:** a rejeicao agora marca o campo com `aria-invalid`, associa ajuda e erro por `aria-describedby`, limpa o erro ao editar e explica as restricoes existentes do parser. Nenhum contrato/API, regra de aceite ou persistencia mudou.
- **Revisao independente:** confirmou associacao de erro/ajuda e preservacao do parser/submissao.
- **Validacao:** `npm run check` (ESLint + TypeScript) e `git diff --check` passaram. Sem teste de navegador/leitor de tela.

## Projecoes de catalogo - variante e preco de apresentacao

- **Achado:** PDP e loja selecionavam primeira variante em estoque, com fallback para primeira variante e depois preco base; recomendacoes e campanha publica pulavam o fallback para a primeira variante e podiam exibir preco diferente no estado sem variantes em estoque.
- **Correcao:** `lib/catalog-presentation.ts` centraliza seletor/preco apenas para apresentacao e as quatro projecoes compartilham a mesma regra. Sem variantes retorna o preco base; as telas PDP/loja preservam o fallback atual. `inStock`, carrinho, selecao da variante comprada, precificacao de pedido e persistencia nao mudaram.
- **Revisao independente:** aprovou alinhamento e limite de escopo.
- **Validacao:** `npm run test:catalog-presentation` passou 3/3; `npm run check` e `git diff --check` passaram. A semantica comercial de `inStock` continua pendente.

## Canonical term version resolution

- **Confirmed duplication:** `lib/registration-flow.ts` and `lib/terms-enforcement.ts` independently resolved the current version for each `TermType`, including environment variable names and the `v1` fallback. Their behavior matched at inspection time, but separate implementations could drift and make recorded acceptance versions differ from enforcement versions.
- **Correction:** resolution now lives in `lib/term-version.ts`. Registration flows re-export the same function for compatibility; action enforcement imports the canonical function. Request/response contracts, acceptance rules and persistence are unchanged.
- **Validation:** `npm run check` (ESLint and TypeScript) passed; `git diff --check` passed. No database/store implementation was inspected.
- **Re-enable condition:** publish the approved artist instrument with a visible version/source and success feedback before reopening acceptance. The temporary suspension is already implemented below.

## Artist base-term suspension

- **Decision:** user authorized suspending artist-term acceptance until an approved, versioned text is published for reading.
- **Change:** the server now keeps `artist_base` unpublished in a centralized publication registry. `POST /api/terms/accept` returns `409 term_not_published`; registration/profile update do not create a new `artist_base` acceptance; all artist action-eligibility checks treat even legacy acceptances as insufficient while the instrument remains unpublished. The existing registration checkbox is explicitly described as general store-policy consent, not the artist instrument. Artist portfolio explains the suspension and no longer presents an acceptance CTA.
- **Boundary:** signup and profile correction remain available. New artwork submission and admin activation requiring current artist-term consent stay blocked. No payment, database schema, store implementation, or persistence logic was changed.
- **Re-enable condition:** publish an approved, versioned artist-term document and expose its source in the user flow; then update the centralized publication registry and validate acceptance/version behavior before reopening submissions.
- **Validation:** `npm run check` (ESLint + TypeScript) and `git diff --check` passed; no runtime/browser flow was exercised.

- **Correction to this register:** the user has since authorized suspension; the earlier request for a decision in the consent-gap section is superseded. Registration may still report `active` based on the general registration matrix, but that status does not confer artist submission eligibility while `artist_base` is unpublished. This naming distinction remains a UX/product clarity risk, not an authorization bypass.


## Validation - catalog creation term-gate correction

- `npm run check` passed (ESLint and TypeScript), and `git diff --check` passed after removing the unreachable `industry_base` gate from `POST /api/catalog-items`.
- An independent security reviewer confirmed the role guard and approved-artwork requirement remain intact. No interface consumer for the general create endpoint was found; this change does not add one. No runtime/browser tests were run.

## Editorial showcase decision and curation queue resilience

- **Decision and implementation:** the user chose to keep `/journal` as an editorial showcase. The UI now calls them “Destaques editoriais,” changes the count from “Leituras” to “Destaques,” and removes reading-time estimates. Do not imply full articles/read destinations or invent article text. Independent source review found no new issue; no browser visual audit was run.
- **Finding and correction:** the artwork curation queue previously displayed “no works yet” after a failed initial GET and offered no retry. The page now shows an error-specific retry/update control and only shows the empty state after a successful empty response. A read-only reviewer also found that failed post-mutation reconciliation needed a refresh action; the same update control now remains available after prior successful loads.
- **Scope:** UI state only; no API, RBAC, store, database, persistence, or payment changes.
- **Validation:** `npm run check` (ESLint + TypeScript) and `git diff --check` passed. No browser/runtime test was run.

## UI consumers aligned with projections and ambiguous actions

- **Campaign access projection:** code review confirmed the campaign list/detail APIs omit `budget` and `attributionSummary` for curators while retaining them for owners and `platform_admin`. Both campaign UI consumers now treat these fields as optional, omit financial cards/attribution for absent projections, and exclude unavailable values from the aggregate. No API, permission, store, payment or persistence behavior changed. Independent review approved the projection/UI alignment.
- **Support duplicate-send risk:** for ticket creation/reply network failures or 5xx responses, the UI now blocks re-send until ticket-list refresh succeeds and tells the customer to inspect whether the action appeared. Drafts remain intact. Known client/auth failures, including `401`, keep specific messages. This is a UI mitigation; server-side idempotency/deduplication remains unverified and deferred if it requires persistence.
- **Ops-alert interface:** GET now handles network/JSON failures and validates the response shape consumed by the page; PATCH saving state clears in `finally`, and 5xx failures explicitly require refresh before retry. The return link resolves to the active role home, and page copy includes overdue operational alerts. No handler/store authorization changed.
- **Explicit deferral:** `/api/admin/ops-alerts` is still a mixed authorization/projection surface combining impact-review events, payout-risk events and overdue operational alerts, with broad log payloads. Do not infer domain permissions from UI labels; reclassify and filter at the server boundary in the final finance/persistence phase. Campaign organization ownership and membership semantics also remain deferred.
- **Validation:** final `npm run check` (ESLint + TypeScript) and `git diff --check` passed. No browser/runtime or store review was performed.

## Production workflow delta - cache and UI reliability

- **Prior coverage preserved:** independent source review rechecked role guards, supplier ownership, address purpose, and response projection. No new bypass was confirmed; no store implementation was opened. Supplier access to mixed-supplier orders remains denied, as the approved item-level model cannot be implemented without revisiting fulfillment/persistence.
- **Cache finding:** create/reuse, start, and ship mutation successes return authenticated job/shipment/dispatch data without an explicit private cache policy; the blocking `502 supplier_dispatch_failed` also returns a dispatch summary. These responses now use `Cache-Control: private, no-store`; `API_CONTRACTS.md` documents the exact cases. No status, payload, role, or transition changed.
- **UI corrections:** production queue and supplier shipment screens now offer retry after load errors; queue mutation reconciliation uses the same refresh action. The operator screen differentiates `401`, `403`, `csrf_rejected`, `409` and `502 supplier_dispatch_failed`. Confirmed start/ship results are announced via `role=status`/`aria-live`; supplier shipment no longer displays order status as if it were production status when the latter is absent.
- **Deferred:** `ready_to_ship`, `issue_reported`, and `cancelled` still have no complete operational transition/interface; do not infer their domain rules. Job/order/shipment/commission multi-step atomicity is persistence-dependent and was not examined. `GET /api/orders` remains a mixed order surface outside this wave.
- **Validation:** final `npm run check` (ESLint + TypeScript) and `git diff --check` passed. No browser/runtime, store, database, or payment test was run.

## Support-agent ticket search - UI states and contract detail

- **UI finding:** the support-agent search showed the empty-ticket result before any query; editing the order ID left the prior results/links active; loading and result counts were not announced to assistive technology. The page now shows an initial search instruction, clears old results/errors when the query changes, prevents editing during the request, and announces loading, match count, and successful empty results. No access, ticket transition, or persistence behavior changed.
- **API security review:** no new authorization, projection, same-origin, validation, or cache delta was found in the ticket GET/reply handlers. Existing unpaginated collection behavior, role projections, private cache, and customer reply reopening are already recorded; do not repeat those as new findings.
- **Contract correction:** `API_CONTRACTS.md` now reflects the actual `{ok, tickets}` and `{ok, ticket}` GET envelopes and the projected ticket/message fields. It states that `platform_admin` receives the full internal record while customer/support receive the minimised projection, and that GET collection pagination is absent. This updates documentation to match code without changing it.
- **Deferred:** support-agent ticket resolution still lacks an API/action and requires an explicit domain transition decision. Collection pagination/volume remains a persistence-boundary issue already deferred; no store was inspected.
- **Validation:** final `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/screen-reader/runtime or store test was run.

## Community campaign queue - stale linked products and failed-load state

- **Finding:** switching the selected campaign could leave the prior campaign's linked products visible under the new campaign; asynchronous responses could overwrite the active selection, making a remove action target the wrong campaign context. The UI now clears links on selection changes and commits product/link loading results only for the current request and selection. A separate selection generation also suppresses errors from an obsolete open/close/reopen cycle of the same campaign. Catalog-option responses and loading state are guarded by their own request generation.
- **Finding:** an initial campaign-list failure could render both an error and the successful-empty message, without a retry action. The empty state is now suppressed when list loading failed, and a retry control has its own in-progress/disabled state. Successful reload clears the load-error marker.
- **Independent review:** the campaign UI reviewer confirmed cross-campaign and retry behavior and caught the same-campaign reopen stale-error race; that race was fixed with a selection-generation check. Follow-up review confirmed data/loading isolation for links and catalog options and distinct errors when either request fails. The API/contract reviewer found no new authorization, projection, cache, or request-contract issue in the consumed campaign endpoints. Existing omitted financial projections remain handled as optional fields from the prior wave.
- **Boundary:** UI state only; no API, role policy, campaign transition, store, database, persistence, or payment behavior changed. Wishlist was also compared with its existing record: it remains an explicitly static placeholder with no route consumer; making it functional requires a storage/synchronization decision and remains deferred.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed after the UI changes. No runtime/browser/screen-reader test was run.

## Affiliate link management - private cache and ambiguous create

- **Finding and correction:** activation/pause success responses, including idempotent `reused` responses, returned authenticated link data without an explicit private cache policy. Both handlers now send `Cache-Control: private, no-store` on those success branches; `API_CONTRACTS.md` reflects the observed behavior. Guards, ownership, transitions and payloads were not changed.
- **UI finding and correction:** a network failure, timeout, or server error after create may leave the outcome unknown. The form now keeps its draft, blocks another create until a successful list refresh started after the uncertain result, and prevents create/list/status operations from overlapping. A GET already in flight cannot clear a later uncertainty marker. Known authorization/validation failures retain specific messaging.
- **Accessibility:** list loading and in-progress create/status labels are announced; existing final success and error announcements remain.
- **Independent reviews:** API reviewer confirmed private no-store is present for normal and reused activate/pause successes and contract wording matches. UI reviewer found and helped close a stale-refresh race; final review confirmed the uncertainty gate, concurrency exclusion and ARIA feedback. Ownership, safe target path and same-origin behavior are prior findings, not new findings here.
- **Boundary:** conversion/attribution/revenue, payout, payment and store/database/persistence implementations were excluded. The server-side idempotency/uniqueness behavior for ambiguous create was not inspected; UI mitigation does not prove duplicate prevention.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/runtime/screen-reader or persistence test was run.

## Help Center - return wording, route promise and accent-insensitive search

- **Content mismatch:** the FAQ described seven days as the deadline to request an exchange, while the published policy labels that period as the right of regret and does not apply that deadline to size/color exchange. The FAQ now makes that distinction and refers the customer to the published conditions and authenticated support. No legal or commercial deadline was invented; validity of the underlying policy remains unverified.
- **Flow mismatch:** the “Pedidos & Trocas” card promised starting an online exchange request but linked to `/account`; the actual account returns page says the online request is unavailable and directs people to policy/support. The card now links to public `/returns` and describes the available options without promising online initiation.
- **Search:** FAQ matching now normalizes Unicode diacritics in query, questions and answers, so unaccented queries can match Portuguese terms with accents. Existing category selection, no-results status and question disclosure semantics remain.
- **Independent review:** two reviewers confirmed the copy/route mismatch against the rendered policy and returns flows, and verified the new destination. Follow-up UI review is recorded after the final diff review.
- **Boundary:** no order, refund, payment, persistence, store or policy-rule implementation changed; this corrects only the help interface and local search.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/screen-reader test was run.

## Quem Somos - unsupported operational metrics and page landmarks

- **Unsupported claims removed:** the static “100% Sob demanda”, “1 Catálogo público coerente” and “0% Estoque ocioso” figures had no data source or metric calculation in the audited UI/API evidence. They are replaced with qualitative copy about the visible public catalog, editorial direction, product-specific information and account support paths. This avoids presenting unverified numbers as operational KPIs.
- **Copy precision:** the FAQ now says the store *presents* the model as made-to-order and points customers to the estimated production time shown per product; it no longer claims that this reduces idle stock. “Compra simples e atendimento rastreável” was also replaced with literal references to the purchase flow and account support channels.
- **Operational unknown:** whether all products/orders are actually made only after purchase and whether idle inventory is zero is not proven by storefront copy. The public variant `inStock` value does not establish this either. Verification of real fulfillment/stock semantics remains deferred to the operational and persistence phase. The separate FAQ claim about payment operation was not evaluated in this wave.
- **Accessibility correction:** `<Header>` and `<Footer>` now sit outside the page’s single `<main>` landmark. The operational section uses an `<h2>` in the page heading hierarchy; the orphan `<h3>` is gone. Existing FAQ disclosure states and reduced-motion support were rechecked and remain.
- **Independent review:** content reviewer confirmed the removed numbers lacked evidence, the revised copy is grounded in visible UI, and the production truth remains unverified. Accessibility reviewer confirmed the top-level header/main/footer landmarks and coherent h1/h2 outline.
- **Boundary:** no payment, production, inventory, API, store, database or persistence logic changed. No legal or operational policy was created.
- **Validation:** final `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/screen-reader test was run.

## App error boundary - browser-console data minimization

- **Finding:** `app/error.tsx` sent the complete `Error` object to the browser console. No actual PII disclosure was established, but a client exception could include internal message/stack details. The boundary now logs only `error.digest` when it is 1–64 ASCII alphanumeric/underscore/hyphen characters; otherwise it emits a fixed generic marker. User-visible copy and reset/home recovery remain unchanged.
- **Positive controls:** both boundaries provide generic user-facing recovery and a retry/home path. The root `global-error.tsx` includes required `<html>`/`<body>` and renders its digest as escaped text. Independent security review confirmed the `Error` object, message and stack are no longer passed to console.
- **Boundary:** no telemetry service, route, auth, payment, database, store or persistence code changed. No confirmed exploit was established; this is data minimization/hardening.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No runtime/browser error injection test was run.

## Cross-page landmark structure - global header/footer outside main

- **Finding:** a repository-wide JSX inventory found pages rendering the global `<Header>` landmark inside `<main>`, which can hide its page-level banner semantics from landmark navigation. Several public pages also nested `<Footer>` (contentinfo) inside `<main>`. The wrapper structure is now consistent across journal, 404, category, public artist, returns, public campaign (active/inactive), community campaign list/detail, affiliate dashboard/link list, cart, artist portfolio and success pages. Existing page content remains in the same single `<main>`; the fixed-header `page-header-offset` remains on it.
- **Independent review:** public-page, community-page and remaining-page reviewers checked every changed surface after the edits. They confirmed the header is a sibling before main, existing footers are siblings after main, one main remains per page, heading/content structure was preserved, and offset classes remain. Journal and 404 had no local footer before and none was invented.
- **Boundary:** structural JSX only. No link destination, page copy, data, API, order/cart behavior, financial logic, payment method, database or persistence behavior changed. Other private pages whose header is supplied by a parent layout and pages without a global header were not modified.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed (exit 0; Git reported informational CRLF/LF notices). No browser/screen-reader test was run.

## Supplier order projection and mixed-order shipment boundary

- **Current code confirmed:** `GET /api/orders` filters supplier-visible `items` to the current `supplierId`; it exposes aggregate order/production/shipment status only when the order has one supplier. `GET /api/orders/:orderId/status` likewise returns only that supplier's lines. The supplier order and shipment UIs show those returned item fields, not other suppliers' products, customer identity or address. This supersedes the older candidate item-metadata exposure note above.
- **Open fulfillment rule:** `GET /api/shipments/:orderId` denies a supplier when the order contains multiple supplier IDs, even though the supplier can read their own item lines. It returns tracking code, carrier and creation time for allowed orders, not the customer address. The supplier order and shipment pages currently have no address field. It is unknown whether a supplier is responsible for dispatch on shared orders; the user's approved address policy is conditional on the supplier shipping to the customer. Do not add address exposure or relax shipment access until fulfillment ownership/dispatch responsibility is established.
- **Independent reviews:** API security and supplier UI reviewers confirmed line-item projection and the stricter mixed-order shipment boundary. Neither opened stores/database or payment status. UI review also confirmed shared-order status is hidden and no address/PII appears in these two surfaces.
- **Boundary:** no route, access rule or customer data was changed in this wave. Payment-status sharing, store/persistence semantics and fulfillment responsibility remain deferred/unknown.

## Homepage editorial media - approved showcase semantics

- **Decision applied:** the user chose `/journal` as a static editorial showcase. The homepage's Ruah TV tile previously implied a 4:20 documentary through its alt text and SVG (video title, play icon and duration), despite having no media or destination. It now identifies as an editorial highlight, removes the video affordance, and links to `/journal`.
- **Content correction:** the generic "Leitura da semana" card now describes editorial highlights rather than placeholder strategy copy. Internal implementation disclaimers in this media section were rewritten as customer-facing brand descriptions. Music/track cues were removed where the interface had no playable media; the product collection link remains intact.
- **Independent review:** confirmed no video, article body or media destination existed, and approved linking the highlight to `/journal` under the user's showcase decision. No editorial content was invented.
- **Boundary:** homepage presentation and two SVG text/shape assets only. No route, article content, API, product data, payment, database, store or persistence behavior changed.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` recorded after the final patch; no browser or screen-reader visual check was available.

## Role dashboard landmarks - shared role home

- **Finding:** `RoleDashboardPage` rendered the global `<Header>` inside the page's only `<main>`. The shared component serves the artist, community, supplier, production, curation, support-agent and finance-admin home routes, so this escaped the prior page-by-page landmark inventory.
- **Correction:** the header now precedes the unique `<main>` in a fragment; `page-header-offset`, the page heading, cards and link targets remain. This changes only landmark structure, including on the finance-admin dashboard; no financial behavior was inspected or changed.
- **Independent review:** confirmed all seven consumers use the shared component, their layouts do not add another Header, and no card labels, destinations or behavior changed. The responsive card-grid calculation visible in the dirty worktree predated this landmark correction and was retained.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` recorded after the patch. No browser or screen-reader test was run.

## Public storefront landmarks - shared view components

- **Finding:** a component-level JSX inventory found `<Header>` inside `<main>` in `HomePage`, `ShopPageView` and `ProductPageView`; `HomePage` and `ProductPageView` also rendered the global `<Footer>` inside `<main>`. The route pages and root layout do not add duplicate headers or mains around these views.
- **Correction:** each view now renders the existing header before its single main and, where already present, the existing footer after it. `page-header-offset` remains on each main. Home/product JSON-LD and the product's sticky controls remain in the same component context; shop/product/cart interactions and route behavior were not changed.
- **Independent review:** confirmed the three components have one render branch each, their route parents do not add another Header/main, and the product route's notFound/redirect exits occur before the view. No checkout or payment code was reviewed.
- **Boundary:** structural JSX only. No catalog data, filter, campaign, price, variant, cart, checkout, payment, API, database or persistence behavior changed. The separate admin shell's nested main is excluded because it wraps payment connectors; defer its shared structural change to the final payment phase.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` recorded after the patch. No browser or screen-reader test was run.

## Help and policy header clearance - static check

- **Question checked:** `/help-center` and `/policies` have a `<main>` without `page-header-offset`. Their outer wrappers do carry the offset; the first sections also use `pt-28 lg:pt-36`. Since the shared Header is fixed at the top, static source does not establish content overlap.
- **Result and limit:** no code change is justified from this evidence. The wrapper offset plus section padding may produce excess vertical space, but visual impact remains unverified without a browser review.

## Dimona outbound redirects - runtime and credential boundary

- **Code evidence:** `lib/dimona-client.ts` calls global `fetch` without a `redirect` policy and adds the custom `api-key` header. The create-order request may carry customer name, email and shipping address. It accepts an HTTPS base URL from server environment configuration; redirect behavior from that host has not been observed.
- **Runtime evidence:** `package.json` requires Node `>=24 <25`; the local runtime is Node 24.18.0 and reports embedded Undici 7.28.0. The lockfile's `undici@6.27.0` is a dev dependency and is not imported by this client. Node's version-matched documentation confirms global `fetch` uses bundled Undici and `process.versions.undici` reports that version: https://nodejs.org/download/release/v24.18.0/docs/api/globals.html#fetch.
- **Security finding:** in Node v24.18.0's Undici source, cross-origin redirect processing strips standard authorization/cookie/host headers but not custom `api-key`; 307/308 preserve method and body. Source: https://github.com/nodejs/node/blob/v24.18.0/deps/undici/src/lib/web/fetch/index.js#L1180-L1215. A cross-origin redirect from order creation could therefore forward both the credential and personal/order payload. **Severity P2 conditional:** no redirect by Dimona was demonstrated, and the deployed Node patch/runtime is unknown.
- **Recommended gate:** confirm the official create-order host and redirect contract. If it guarantees no redirect, `redirect: 'error'` is the smallest mitigation. If redirects are required, confirm exact destinations and allow only verified origins; do not forward credentials or payload to arbitrary origins. Do not replace `admin.camisadimona.com.br` with another host by inference.
- **Official documentation check (2026-10-30):** Dimona's [support article on integration options](https://suporte.camisadimona.com.br/hc/pt-br/articles/14329490636308-Como-posso-me-integrar-ao-Dropsimples) confirms direct API integration is an offered option and links to API V2, but does not specify the create-order host or redirect behavior; the linked landing page yielded no readable contract. No API request, environment value, secret, store, or database was accessed. The redirect contract therefore remains UNKNOWN.
- **Independent security review:** verified version distinction, request headers/body boundary and conditional redirect behavior against local runtime and version-matched upstream source. No code changed. This item remains pending an authoritative provider contract and separate persistence/privacy review.

## Shop footer omission - payment-coupled shared content

- **Finding:** `/shop`'s `ShopPageView` ends after its main and neither the route nor root layout supplies `Footer`. Home, category and product views render the shared Footer after main. The Header still provides help and policy destinations, so this is a P2 consistency/navigation omission, not loss of all access to those destinations.
- **Scope constraint:** the shared Footer also displays payment-provider/method names and claims that payment/navigation are protected; those statements have not been audited against the active connector configuration. Adding it to `/shop` now would expand payment-content exposure. Do not duplicate only navigation or create a second footer variant as a drive-by fix.
- **Decision:** record for the final payment phase, when Footer payment claims and actual methods are reconciled. Then add the shared footer to `/shop` or define a coherent shared presentation without duplicating navigation. No code changed in this wave.
- **Independent review:** confirmed no route/layout supplies Footer, compared current public shop/category/product consumers, and verified help/policy remain available in the Header. No payment implementation or store was inspected.

## PDP delivery duration - unsupported fixed estimate removed

- **Finding:** the product summary showed `Entrega (2d)` for every item. The nearby FAQ already says the logistical timeframe depends on delivery address; no matching product or address-derived delivery estimate was present in this component.
- **Correction:** the fixed duration now reads `Entrega: depende do endereço`, matching the PDP FAQ. No freight calculation, production estimate, price, cart payload or checkout behavior changed.
- **Independent review:** confirmed this was a text-only change, that no other fixed two-day claim appears in this surface, and that `productionDays` is untouched.
- **Historical residual, superseded:** at the time of this review `productionDays` defaulted to seven without a product record. The user later approved "Prazo sob consulta" for missing values and the current correction is recorded in "Product production timing - absent merchandising value" below. Operational truth for explicit merchandising values remains a separate question; no stores or order/persistence code were opened.
- **Independent follow-up:** `findBrandProductMerchandising` resolves static seed data only; absent IDs previously became `productionDays = 7`. The PDP and checkout displayed the number as a customer-facing duration; the order API request does not include it. The user chose "Prazo sob consulta" when no product-specific merchandising value exists, keeping purchase enabled. Implementation is recorded below.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` recorded after the patch. No browser/runtime test was run.

## Product sticky CTA and global mobile navigation

- **Finding confirmed independently:** below 768px, the PDP purchase bar and global `BottomNav` were both fixed at `bottom-0` with the same z-index; `BottomNav` is rendered later and obscured the product CTA. The shared shell reserved only the nav height, leaving the product bar without coordinated stacking or content clearance.
- **Correction:** the PDP bar now sits above the 4rem navigation plus the device safe area below 768px, returns to `bottom-0` from 768px where BottomNav is hidden, and remains hidden from 1024px. The PDP main reserves 6rem for the product bar through the mobile/tablet range so final content can scroll clear of it; the root shell continues reserving the global nav space.
- **Boundary:** layout classes only. Product price, cart action, payment, data, APIs and persistence did not change.
- **Follow-up review:** the Tailwind `calc()` value was corrected to encode required whitespace around `+`; `npm run check` and targeted `git diff --check` passed. No browser/device visual check was run.

## Public call-to-action and route integrity sweep

- **Scope:** public non-checkout links and calls to action were compared with app routes and actual handlers. Help, policy, returns, registration, shop, categories and campaign destinations exist; authenticated account links are labeled for account/order/ticket contexts. The nav fallback `href="#"` is not used for Guide or Cart, which have dedicated handlers.
- **Result:** independent review found no clearly dead public CTA or link to a missing route in the scoped surfaces. This is static route/consumer evidence only; it does not prove every route succeeds at runtime. Checkout, payment and persistence were excluded.


## Public artist slug and verified identity - decision applied

- **Historical code evidence:** the route formerly derived a displayed name and metadata from any slug, without identity lookup. It was absent from the sitemap and had no internal `/artista/:slug` links; an old smoke URL proved rendering only, not profile existence.
- **User decision:** only verified artist profiles should resolve; unknown/unverified slugs return 404.
- **Correction:** because no verified profile source exists in the route/app surface, the route calls Next `notFound()` unconditionally and no longer reads the slug or generates derived artist metadata. BottomNav no longer treats this unavailable route as an active Shop page. The shared not-found page provides navigation recovery.
- **Risk addressed:** arbitrary slugs no longer render as real artists. No profile source was invented and no store/database was inspected.
- **Boundary:** reopening requires an authoritative verified-profile source and explicit route resolution; no persistence work is included in this phase.
- **Independent review:** confirmed all slugs reach the 404 surface, no artist-derived identity/metadata is generated, no internal destination is broken, and Shop is not marked active on the 404 path. No stores/database or payments were inspected; no tests were run by the reviewer.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/runtime test was run.

## Address book retention and account isolation - policy revalidated

- **Frozen user policy:** retain manually saved addresses after logout until the user deletes them.
- **Code evidence:** the localStorage key includes `userId`; displayed addresses, form, edit target, errors and status are gated by the current owner ID. On identity change old rows are hidden while the new account loads; cancelled async effects cannot apply stale results. Logout does not clear the saved key, as required.
- **Independent security review:** confirmed no cross-account exposure path in the inspected UI state flow. Plaintext localStorage remains readable to same-origin scripts and people sharing the browser profile; this is distinct from account-switch UI isolation and already disclosed in the existing privacy record. No change recommended.
- **Boundary:** inspection limited to client address-book code, account route/layout and session UI; no order handler/store, database or payment code was opened. Static review only, no live account-switch browser test.


## Product production timing - absent merchandising value

- **User decision:** if no product-specific production time exists in merchandising, show "Prazo sob consulta" and keep purchase enabled. Explicit values in the current merchandising source remain valid for display.
- **Correction:** removed generic seven-day fallbacks from shop and product-page mapping and removed component defaults. The PDP summary, FAQ, cart drawer, cart page, checkout item summary and aggregate checkout step now show consultation when a line has no verified value; aggregate timing is numeric only when every cart line has an explicit value.
- **Legacy cart handling:** persisted cart values with no `productionDaysOrigin: merchandising` marker are not treated as proven; hydration clears that derived display value while preserving the cart line. New additions retain only values explicitly passed from merchandising. This avoids carrying the old generic seven-day fallback forward.
- **Purchase and contract:** no purchase button or checkout step is disabled. `productionDays` remains local display metadata and is not added to the order or payment request payload. No handler, store, schema, database, or payment method/provider behavior was changed.
- **Independent review:** confirmed all presentation consumers, legacy-cart behavior, CTA availability, and request payload boundaries; no consumer omitted.
- **Adjacent finding and correction:** the cart drawer had used `productionDays` as the condition for a "Bespoke" badge. No product field established bespoke/custom-made status; `segment=Customizada` means authorial collection, not made-to-measure. The badge was removed until an approved definition and explicit product attribute exist. No price, selection, cart or checkout action changed.
- **Independent review:** confirmed the former condition was only the deadline, the merchandising origin identifies deadline provenance only, and the taxonomy does not establish bespoke. No substitute field was inferred.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/runtime test was run.


## Homepage FAQ - production claims and artist submission state

- **Finding:** the home FAQ stated that published pieces enter production after purchase and that this reduces idle stock/material excess. The repository does not prove those operational outcomes; the existing code record marks them UNKNOWN. Product UI now has authoritative wording for item-specific display: explicit merchandising time or "Prazo sob consulta".
- **Correction:** the FAQ now explains only where the product-specific production time is shown and that logistics depends on address. It no longer asserts production timing or inventory/material benefits.
- **Finding/correction:** the artist/partner FAQ described interest intake and internal curation but omitted the user-approved current suspension of artwork submissions until readable, versioned artist terms are published. The answer now states that submission is suspended pending that prerequisite; registration interest and curation remain as implemented.
- **UNKNOWN:** the FAQ's linguistic/brand definition of "Ruah" has no independent approved source in the inspected repository; no change or external fact claim was added.
- **Independent review:** code-path review confirmed the product page's explicit-time/consultation behavior and the registration/portfolio term publication gate. Group personalization copy did not contradict the inspected intake path. No stores/database, payments, tests or external sources were used.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser validation was run.

## Cart production copy - unsupported operational trigger

- **Finding:** the cart said an item may be produced on demand after payment confirmation, but the repository does not verify that operational trigger. This conflicts with the current evidence boundary and is independent of the deferred payment implementation.
- **Correction:** cart copy now matches the approved item-specific rule: show the merchandising estimate when present, otherwise state that timing is under consultation; delivery timing depends on the address. No payment flow, order payload, or production transition changed.
- **Independent review:** public-surface audit confirmed the unsupported claim and found no other novel issue in its reviewed routes; existing product-specific timing behavior supplies the replacement wording.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed; no browser/runtime validation.

## CI push quality checks

- **Finding:** `.github/workflows/quality-and-smoke.yml` runs on pull requests and pushes to `main`, but `npm run pr:premerge` (which includes `npm run check`) is pull-request-only. The push path built the app without lint/typecheck.
- **Correction:** added `Push Quality Checks` conditioned on `github.event_name == 'push'`, running `npm run check`. Pull requests continue through the existing pre-merge gate without duplicate lint/typecheck; the workflow removes checkout credentials and installs dependencies before either check path.
- **Boundary:** this addresses workflow execution for pushes to `main`; remote branch-protection settings and other write paths are not visible in this repository and remain unverified. No payment or database logic changed.
- **Independent review:** confirmed event coverage, no PR duplication, and correct sequence after credential removal, Node setup and dependency install. The step is independent of deferred payment/database domains.
- **Validation:** targeted `git diff --check` passed and workflow wiring was statically reviewed; no workflow run was triggered.

## CI unit-test coverage for public catalog rules

- **Finding:** `test:campaign-availability` and `test:catalog-presentation` already existed for pure campaign-window and catalog display projection rules, but the workflow invoked neither. Both are independent of database/persistence and payment paths.
- **Correction:** added both existing scripts to the shared workflow test sequence, which runs on pull requests and pushes to `main`; no test files or test logic were changed.
- **Boundary:** this improves CI coverage only for those two rule modules. The existing smoke requests remain a small set of public GET routes; broader route/runtime coverage is not implied. No workflow run was triggered.
- **Independent review:** confirmed both scripts exist, cover pure non-financial modules, and run after `npm ci` before premerge/build on both supported events. No tests were executed by the reviewer.
- **Validation:** `git diff --check` passed; workflow wiring was statically inspected. Tests were not run in this session.

## Customer order and address read-flow recovery

- **Findings:** the order list offered a local-only “Avaliar Experiência” action that thanked the user without collecting or sending feedback. Order list/detail failures had no retry; list loading/error/empty returns lacked live status/alert semantics. The detail route could also briefly show data from a prior order ID while a new ID loaded. The address book preserved manually saved addresses on order lookup failure but offered no retry to recover order-derived addresses.
- **Corrections:** removed the fake rating affordance; order list/detail now expose accessible loading/error states and retry actions; detail data/errors are scoped to the current route ID; the address page can retry loading order-derived entries while preserving manual entries and per-user UI ownership.
- **Boundary:** only customer UI state and rendering changed. No order API, order mutation, payment presentation/status semantics, database or persistence behavior was changed.
- **Independent review:** confirmed list/address retry safety, manual-address retention and user isolation; the address retry appears only for order-lookup errors, not form validation. Follow-up confirmed the current-ID guard hides stale detail data on route changes, including when the new request fails. No payment behavior changed.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser, accessibility tool, or live-account validation was run.

## Storefront presentation types and module boundaries

- **Finding:** server-side query modules in `lib/shop-products.ts` and `lib/product-page-query.ts` imported type declarations from `components/shop/shop-data.ts` and `components/commerce/SmartRecommender.tsx` (the latter is a client component). The imports were type-only, so no runtime/component bundle dependency was established; the confirmed issue was ownership/direction of shared presentation contracts.
- **Correction:** moved `ShopProduct` and `SmartRecommendationItem` into `lib/storefront-view-models.ts`; query modules and all UI consumers now import the neutral view-model types. Filter categories/segments remain with shop UI data. Updated `lib/README.md` and `CODEBASE_MAP.md` to record the boundary.
- **Boundary:** type-only refactor; no runtime logic, rendering, API, catalog selection, persistence, payment, or database behavior changed.
- **Independent review:** confirmed all server and UI consumers use type-only imports from the neutral module; the client component and server query no longer depend on one another's type ownership. Runtime behavior is unchanged. The existing `productionDays?` field in the current worktree was carried forward as part of its type; its prior merchandising behavior change is recorded separately above.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed.

## Session and private navigation delta

- **Review:** an independent auth/session audit found current token, cookie, same-origin logout, expiry and cross-tab behaviors consistent with already registered findings; stateless revocation, persisted account-state enforcement, and rate-limit dependencies remain deferred/known.
- **Review:** an independent private navigation/route recovery audit found no new destination or guard mismatch beyond existing route records.
- **Scope:** read-only; no auth policy or route behavior changed.

## Support order context navigation and reply feedback

- **Findings:** requests for a prior order could update support context after route navigation; context GET errors had no retry; loading was not announced; and a successful ticket reply followed by a failed context reload showed only a generic load error, obscuring that the response had already been sent.
- **Corrections:** context responses and errors are keyed to the current order ID and request generation; stale routes hide prior context. Added retry and a live loading announcement. Reply errors remain separate from context errors; after a successful reply, the draft clears and the UI states whether context refresh succeeded, preventing the user from mistaking a refresh failure for a failed reply and resending it.
- **Boundary:** GET/POST paths, payload, API contract, permissions and ticket state transitions are unchanged. UI coordination only; no store, database, payment or order mutation was changed.
- **Independent review:** confirmed the route-ref effect precedes the load effect, cleanup invalidates older requests, and response/error state is keyed so previous-order context remains hidden even during the render-to-effect interval.
- **Validation:** first `npm run check` caught a render-time ref write; moved synchronization into an effect before the load effect. Subsequent `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser/runtime test.

## Admin operational surface delta - ELIV and mixed ops alerts

- **ELIV review:** code still matches the prior lab classification: admin-only route, `noindex`, disconnected/empty metrics, disabled actions, and no operational API consumer found. No change; existing ELIV record remains authoritative for this boundary.
- **Ops alerts boundary:** the UI visibly consumes `/api/admin/ops-alerts` and describes one queue containing impact review, payout risk, and overdue operations. Because its API contract is explicitly classified as mixed financial/operational, the handler and response semantics were not audited in this phase. No behavior change.
- **Validation:** route/component and navigation evidence only; no API handler, store, database, payment, or runtime inspection.

## Customer dashboard count and recovery semantics

- **Findings:** the “Pedidos ativos” count included the explicitly known `cancelled` order status because `mapToUiStatus` falls through to `recebido`; session-expired copy instructed the customer to sign in again without a recovery action; dashboard loading and partial orders/tickets errors were not announced to assistive technology, and partial failures had no dashboard retry.
- **Corrections:** excluded `cancelled` from this UI count only; added a session revalidation action using the existing `refreshSession` flow and only re-fetches dashboard data when the refreshed role remains `customer`; loading/partial errors now expose live semantics and partial failures can retry both reads.
- **Boundary:** no order status mapping, order lifecycle transition, API contract, endpoint, database, persistence, or payment behavior changed.
- **Independent review:** confirmed the existing effect cleanup protects retries from stale results; `AccountLayout` handles redirects for missing/non-customer sessions; no non-customer dashboard request is made after session revalidation.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. No browser or assistive-technology run.

## Public storefront operational claims

- **Findings:** category, home, shop and product surfaces repeated claims of on-demand production, sustainability/waste reduction, São Paulo production, material behavior, a 1.5 cm tolerance, manual production and quality steps without an approved source in the inspected project. Product timing is only supported when a product-specific merchandising value exists; otherwise show “Prazo sob consulta”.
- **Corrections:** replaced unsupported public claims with per-product information guidance; retained item-specific production timing and address-dependent logistics. The sizing guide now points customers to each product's published measurements and specifications. Product structured data no longer claims on-demand production, and homepage organization structured data no longer publishes an unverified São Paulo address.
- **Independent review:** approved the resulting copy after removing an unverified claim that options become unavailable after order confirmation. Policy/returns legal terms and payment/checkout claims were excluded.
- **Boundary and unresolved:** the policy and returns pages contain terms/financial language and were not edited in this wave. No production, fulfillment, inventory or environmental behavior was changed. No database/persistence or payment logic was accessed.
- **Validation:** `npm run check` (ESLint + TypeScript) and targeted `git diff --check` passed. The mechanical Impeccable detector reported one pre-existing `animate-bounce` warning in `app/quem-somos/page.tsx:85`; it is outside this copy change and was not altered. No browser rendering review was performed.

## CI coverage for the active-front router

- **Finding:** `test:agent-route` already existed but was absent from the workflow. Enabling it exposed a stale assertion in `tests/agent-context.test.mjs`: it hardcoded `FRONT_1_COMMUNITY_CAMPAIGNS` and expected no audit plan even though the current `ACTIVE_FRONT.md` selects `FRONT_SYSTEMIC_AUDIT_NONFINANCIAL`.
- **Correction:** the ordinary-routing test now extracts the active status from `docs/ACTIVE_FRONT.md`, asserts the marker exists, and preserves its contract checks for `continuity` and `active_front`. The existing test script now runs in `quality-and-smoke.yml` after catalog presentation tests on both supported workflow events.
- **Independent review:** confirmed the workflow placement under Node 24 after `npm ci`, no duplicate invocation, and that the test creates/removes only a temporary fixture. The revised assertion still tests document authority; the adjacent fixture test continues to test precedence over `session-state.json`.
- **Validation:** `node --test-isolation=none tests/agent-context.test.mjs` passed 6/6; the normal `npm run test:agent-route` invocation could not spawn its isolated test process in this Windows sandbox (`EPERM`). Workflow execution on GitHub Actions remains unobserved. Targeted `git diff --check` passed. No payments, stores, database or persistence internals were touched.

## Product size estimate wording

- **Finding:** `ProductSizeAdvisor` estimates a size from global height/weight thresholds and available size labels. It does not use product-specific garment measurements or the product's fit metadata. The existing caveat already states the estimate is approximate and directs the customer to the product specification.
- **Corrections:** changed the result label from “Tamanho recomendado” to “Resultado estimado”. The calculated size now appears in a concise polite status region with “Estimativa de tamanho” context; the longer caveat remains outside the live region. No thresholds, data fields or purchase behavior changed.
- **Independent review:** confirmed the label matches the algorithm and that the status announces the result on first appearance and when its size changes, without repeating the explanatory note. Visible input labels and controls are unchanged.
- **Open risk:** the thresholds have no approved sizing source in the repository. Do not recalibrate or make a fit-specific promise until product sizing data/decision exists.
- **Validation:** `npm run check` (ESLint + TypeScript) passed; the mechanical Impeccable detector returned no findings for this target. No browser/screen-reader test. No database/persistence or payment code was inspected.

## Registration terms contract alignment

- **Finding:** the `POST /api/auth/register` and `PATCH /api/auth/registration/me` summaries implied that `termsAccepted=true` records persona-specific consent without qualification. The implementation records the specific acceptance only when the corresponding instrument is published; `artist_base` is currently unpublished. The general registration flag remains in metadata.
- **Correction:** clarified both API contract sections. For `SOPRO`, the general flag does not create a verifiable artist-term acceptance or unlock artist actions. POST and PATCH differ in their existing duplicate-acceptance checks; this correction does not claim identical behavior.
- **Evidence/review:** verified against both route handlers and `lib/term-publication.ts`; an independent contract review approved factual accuracy. No stores, database, payments, or runtime behavior were changed.
- **Validation:** targeted contract search and `git diff --check`; no tests run for documentation-only changes.

## Session endpoint contract crosswalk

- **Scope:** read-only comparison of `GET/DELETE /api/auth/session` contract and handler, the only clear public/session candidate in this pass without direct store/persistence dependencies.
- **Result:** no mismatch found. GET cache policy and authenticated/unauthenticated response shapes match the handler; DELETE response and session-cookie expiry match; same-origin mutation guard is documented consistently.
- **Boundary:** login, registration/profile, terms acceptance, catalog/campaign, admin registration and affiliate routes were excluded because they depend on identity, consent, domain stores or persistence. This is not evidence that those routes are fully correct.
- **Independent review:** `security_nonfinance` confirmed the contract/handler alignment. Read-only; no code or tests changed.

## CI coverage documentation reconciliation

- **Finding:** the historical CI audit said `test:agent-route` was absent and described impact-check's old `no_critical_domain_impacted` PASS. Current code contradicts those statements: workflow runs `test:agent-route`; impact-check requires baseline `check`/`pr:gate` for non-empty diffs and labels unmapped changes `static_baseline_only`.
- **Correction:** marked the earlier findings as superseded, updated the current CI coverage description, and clarified that FRONT_6's `git diff --check` is a separate local validation, not a workflow step.
- **Verified current behavior:** selected test scripts run on PR and push to `main`; `pr:premerge` runs on PR; push runs `npm run check`; both events build and smoke four GET routes. The smoke checks do not prove mutation, RBAC, or broad API behavior. `orders_ops`'s `qa:coreops` requirement is not executed by this workflow and remains reserved with the payments/persistence-crossing suite.
- **Independent review:** quality/CI review found the stale descriptions and reviewed the proposed scope; architecture review approved the factual correction and recommended keeping historical evidence marked as historical.
- **Validation:** read-only source comparison plus targeted `git diff --check`; no tests, build, or workflow was run.

## Nonfinancial CI evidence map

- **Evidence reviewed (initial map):** `.github/workflows/quality-and-smoke.yml`, `package.json`, the then-current CI `test:*` scripts, selected QA scripts, and current nonfinancial pages/public handlers. This initial review was static/read-only; subsequent campaign POST handler evidence is recorded below.
- **Current direct coverage:** the CI suites cover session-token rules, registration-contract helpers, campaign availability, catalog presentation, agent routing, pure access policies, campaign product readiness, and fake-dependency handler tests for `POST` and `DELETE /api/campaigns/:id/products`, `POST /api/artworks`, and `GET /api/campaigns/:id/public` and `GET /api/catalog-items`. Other HTTP handlers are not invoked. The workflow smoke checks only successful HTTP availability for `/`, `/shop`, `/product/1` and `/checkout`, discarding response bodies. For this phase, only the first three are in scope; those checks do not assert page content or interactions. Category, journal, help center and about pages are absent from that smoke set.
- **Public read endpoints:** `GET /api/campaigns/:id/public` now has a fake-source handler contract suite for state, projection and no-store. `GET /api/catalog-items` now has a fake-source handler suite covering public/internal/search projections, filters, cache headers and failure mapping; the test does not import the Next route or exercise real stores.
- **Prioritized gaps:** (1) no handler-level allow/deny and ownership evidence for nonfinancial mutations beyond campaign product linking and artwork submission (campaign submit/approve still only exercise the shared published-product guard, not their full route choreography; other campaign actions, tickets, catalog); (2) public page smoke is boot-only and omits category/journal/help/about and content/empty/error/interactions. Existing Playwright overlay QA is not in CI and writes screenshots; it was not run or considered a safe evidence gate here.
- **Safe sequencing recommendation:** extend fakeable handler contracts one route at a time, next covering remaining eligible handlers; then add deterministic render/DOM coverage and a browser smoke only after fixtures and output artifacts are isolated. Do not reuse existing QA runners that require MySQL/state or cross payments, orders, production/shipping, finance or legal-policy surfaces.
- **Independent review:** `quality_ci_nonfinance` confirmed the current test/workflow mapping and prioritized these gaps; no files were changed by the reviewer.
- **Decision:** this entry records evidence gaps and their current status, not a claim that runtime behavior is defective.


## Pure nonfinancial access-policy coverage

- **Correction:** added `test:access-control-policies` and wired it into CI for PRs and pushes to `main`. Six tests cover the complete current `ALL_USER_ROLES` matrix for campaign read/mutation, artwork creation/review, catalog management and ticket reads; campaign budget projection is covered for resolved roles only. The same suite tests private-path classification used by Analytics.
- **Evidence boundary:** the suite imports policy/view helpers only; store types are erased during TypeScript transpilation. It proves these helper results for fixtures, not handler HTTP behavior, persisted ownership fields, registration eligibility, workflow transitions or membership in organizations. No stores, schema, payments, orders or persistence logic were changed.
- **User decision:** `finance_admin` may read campaign budgets only; campaign creation and mutation remain denied. This does not authorize attribution/orders or the full campaign workspace. **Implementation boundary still under resolution:** current campaign GETs deny finance readers, while `canReadCampaignFinancialData` also controls attribution and orders. Do not add `finance_admin` to that broad projection. A dedicated budget-only read surface is the recommended shape; whether its scope is all campaigns or organization-bound is pending because the repository has no authoritative finance-to-organization membership source.
- **Validation:** `npm run test:access-control-policies` passed 6/6; `npm run check` passed (ESLint + TypeScript); targeted `git diff --check` passed. At the time, no handler/browser test or workflow run was performed; the later single-handler test is recorded below.


## Campaign product-link POST/DELETE handler boundary

- **Evidence gap addressed:** pure campaign-role tests did not prove that the HTTP handler stops unauthorized requests before catalog lookup/link mutation. The route imported several persistent stores directly, preventing an isolated request-level test without loading those stores.
- **Change:** extracted POST and DELETE handler logic into separate factories in `lib/campaign-product-handlers.ts`, with route dependencies explicitly wired in `app/api/campaigns/[id]/products/route.ts`. POST and DELETE retain separate dependency contracts and unchanged response behavior; both use the shared body-size constant and payload predicate.
- **Coverage:** fourteen request-level tests use real `Request` objects and fake dependencies: seven POST cases for CSRF/auth/ownership/registration/status, link/response projection and audit; seven DELETE cases for CSRF/auth/ownership/status/payload, missing link, exact unlink input, no-store response and audit timing. No store, database, payment, or Next server is loaded by the harness.
- **Limits:** tests exercise the factories used by the exported routes, not the Next route wrappers. They prove the current ownership rule based on `createdBy`, not current organization membership, which remains an unresolved business/source-of-truth question. Other mutations and public GET contracts remain uncovered.
- **Independent review:** security and architecture reviews selected DELETE as a coherent follow-up and warned against inferring organization membership. Quality/CI review confirmed both factories preserve their guards, status codes, audit behavior, payload/display projection, shared validator/limit and test isolation; no further issue found.
- **Validation:** `npm run test:campaign-product-handlers` passed 14/14; `npm run check` passed ESLint and TypeScript; targeted `git diff --check` passed. No browser, database, or workflow run.


## Artwork submission POST handler boundary

- **Evidence gap addressed:** static review found that artwork creation uses the authenticated actor's ID and validates role, registration, payload allowlist, and HTTPS asset URL before creation, but helper tests did not exercise this sequence through a request-level handler.
- **Change:** extracted only the POST handler into `createArtworkPostHandler`; the exported route composes it with the existing real auth, policy, CSRF, registration, body-parser, creation, audit, and response dependencies. GET and its projection remain unchanged.
- **Coverage:** eight request-level tests use real `Request` objects and fake persistence/audit dependencies. They cover CSRF and no-session rejection before body parsing, disallowed role, registration rejection, rejection of client-supplied `authorId`, invalid HTTPS asset rejection, parser-reported `payload_too_large` mapped to `413`, successful creation deriving `authorId` from the actor with `201` and private no-store, and creation failure returning `503` without success audit. The test does not exercise the parser's actual 128 KiB bound. No artwork or audit store, database, payment code, or Next server is loaded.
- **Independent reviews:** security and architecture triage found no bypass in the existing route and recommended request-level proof of actor-derived ownership and denial ordering. Quality/CI review confirmed real dependency wiring, validation semantics, store isolation, and ownership assertions, then verified the invalid-asset/failure cases and clarified the mocked `413` boundary.
- **Limits:** tests exercise the factory used by the exported route, not the Next route wrapper, real registration/store behavior, or asset hosting. They do not prove persistence semantics or every artwork review transition.
- **Validation:** `npm run test:artwork-post-handler` passed 8/8; `npm run check` passed ESLint and TypeScript; targeted `git diff --check` passed. No browser, database, or workflow run.


## Public campaign GET response boundary

- **Evidence gap addressed:** existing tests covered date availability and display-price helpers but did not exercise the public HTTP contract for not-found, inactive, and active campaign states, including cache headers and data projection.
- **Change:** separated the public campaign reader's projection from its server-only store adapter and extracted the GET response mapping into an injectable handler. Production route wiring still uses the existing store sources, Next response, and `NO_STORE_HEADERS`.
- **Coverage:** three request-level tests combine the reader and handler with fake campaign/link/catalog sources. They verify `404` + no-store and no product reads for unknown campaigns; generic state/message only and no link/catalog reads for inactive campaigns; and active summary allowlist, only linked published products, canonical display price, and no-store. The response excludes budget, organization, creator, attribution, and internal catalog fields.
- **Independent review:** security and quality reviewers confirmed server-only source wiring, inactive short-circuit, active allowlists, publication/link intersection, HTTP status and no-store behavior. No defect was found in current behavior.
- **Limits:** tests do not import the Next route wrapper, exercise real stores or hosting/CDN caching, or drive before/after/invalid date-window cases through the reader; pure date-window tests remain separate. No DB or payment implementation changed.
- **Validation:** `npm run test:public-campaign-handler` passed 3/3; `npm run check` passed ESLint and TypeScript; targeted `git diff --check` passed. No browser, database, or workflow run.


## Campaign catalog display-price alignment

- **Finding:** the community campaign workspace displayed the base `price` from public catalog listing and campaign-product link responses, while PDP/shop/public campaign presentation uses `getCatalogDisplayPrice` to select the first in-stock variant, then the first variant, then base price. A product with differently priced variants could therefore show a different amount in the campaign workspace than in the storefront.
- **Correction:** preserved the existing `price` field and added `displayPrice` to public `GET /api/catalog-items`, linked-item responses from `GET/POST /api/campaigns/:id/products`, and `linkedProducts[].item` in `GET /api/campaigns/:id`. The campaign workspace uses `displayPrice` in catalog options and linked-item labels. The impact review page does not render a price. Contracts document the additive field and presentation-only rule.
- **Boundary:** no catalog price, variant, campaign linkage, order amount, checkout, payment, store, database or persistence behavior changed. No totals are calculated in the affected UI. `inStock` remains a presentation selector, not proof of live stock.
- **Independent review:** architecture review confirmed the raw base-value mismatch and campaign-link projection; follow-up inspection covered the campaign detail consumer and confirmed the impact review page does not render item price. No total/transaction calculation was found in these consumers. External API consumers are not known from this repository and the original `price` field remains unchanged for compatibility.
- **Validation:** `npm run test:catalog-presentation` passed 3/3; `npm run test:access-control-policies` passed 6/6; `npm run check` passed ESLint and TypeScript. Targeted `git diff --check` passed. No browser/handler test was run.

## Public catalog GET handler boundary - 2026-10-30

- **Evidence gap addressed:** the public catalog route had display-price helper coverage but no request-level assertions for its three contracts: anonymous public listing, summary-only search, and catalog-manager listing.
- **Change:** extracted the existing `GET /api/catalog-items` logic into an injectable handler factory and kept the route as composition with the existing actor/policy and catalog list source. Response shapes, status handling, query rules and cache headers are preserved; POST is unchanged.
- **Coverage:** five request-level tests use real `Request`/`Response` objects and fake actor/list dependencies. They verify published-only anonymous reads despite client-supplied status/artwork filters, public field allowlist and variant display price, accent-normalized summary search with an eight-result cap, short/oversized query behavior, manager filters/status handling, and source failure mapping to `503`.
- **Limits:** the tests exercise the handler factory, not the Next route wrapper, actual authorization helper, catalog store, MySQL/filesystem behavior, or deployed cache/CDN. They do not prove filtering against a real catalog source. No DB or payment implementation changed.
- **Independent review:** pending security and quality reviews; no defect observed in the direct handler test run.
- **Validation:** `node tests/catalog-items-get-handler.test.mjs` passed 5/5. Typecheck/lint and targeted diff review still pending at time of entry; CI workflow was updated but not run remotely.
- **Supersedes:** the earlier nonfinancial CI evidence map statement that `GET /api/catalog-items` lacks handler-level coverage. Other route and page coverage gaps remain as recorded.
### Catalog handler validation update - 2026-10-30
The targeted handler test passed 5/5, `npm run check` passed ESLint and TypeScript, and targeted `git diff --check` passed. Independent security and quality reviews found no regression. No browser, real store, database or remote CI execution was performed.
## Campaign lifecycle state-machine contract reconciliation - 2026-10-30

- **Source comparison:** inspected active campaign route handlers and independently reviewed authorization/transitions. `submit` permits `draft|rejected -> pending_review`; approval permits `pending_review|paused -> active`; reject permits `pending_review -> rejected`; pause permits `active -> paused`; close permits `active|paused -> closed` for the createdBy owner or platform admin; cancel permits `active|paused -> cancelled` for platform admin and requires a non-empty reason.
- **Documentation correction:** `docs/STATE_MACHINES.md` now includes rejected resubmission, paused close/cancel transitions, matches the close executor/reason rules, and clarifies that internal `active` status can precede/follow the public campaign availability window. `docs/API_CONTRACTS.md` already matched the close/cancel transition and role implementation.
- **Security review:** independent route review found no new bypass or role/transition mismatch outside the existing documented organization-membership gap, semantic reason-length question, and finance budget-only read feature awaiting scope.
- **Boundary:** no route, authorization logic, store, schema, payment flow or runtime behavior changed. This was code-validated documentation correction; no tests were run.
## Campaign published-product readiness - 2026-10-31

- **Finding (P1):** campaign detail computed readiness from raw link count, so an existing link to a missing/unpublished item counted as ready. `canSubmit`/`canActivate` did not use the blocker, and the API `submit`/`approve` routes had no published-product guard. The community campaign list also duplicated submit logic without readiness. This contradicted its own instruction to link at least one published CatalogItem and could strand empty submissions in `pending_review`; `paused` also allows unlinking before reactivation.
- **Correction:** extracted a shared, fakeable linked-product reader that intersects campaign product links with current catalog publication status. Campaign detail readiness now distinguishes raw `hasLinkedProducts` from `hasPublishedLinkedProducts` and `publishedProductCount`; submit/activate affordances use the published count; empty or stale-unpublished readiness blocks. The list no longer submits directly; canonical lifecycle actions remain in the detail view.
- **Server guard:** submit and approve now check campaign existence/ownership or moderator authorization before product lookups; invalid campaign states retain `409 invalid_transition`; eligible statuses require a published linked item or return `409 invalid_transition` with `detail=campaign_requires_published_product`. The guard runs before status mutation, impact-review creation/notification, and audit logging. Activation before a future start date remains allowed; public display remains controlled by the date window.
- **Coverage:** `test:campaign-product-readiness` passed 6/6; the tests cover links intersected with published/draft/missing items, submit/activate policy, distinct 409 guard response, no lookup for ineligible statuses, UI readiness, and future-window activation. The suite was added to CI. `npm run check` passed ESLint and TypeScript.
- **Independent review:** architecture, security and quality reviews confirmed the original UI/API mismatch and the published-item criterion. Post-change reviews confirmed sequential guard ordering and found no normal-path authorization bypass. Quality review notes that both routes assemble the same reader/guard separately and the suite does not invoke the Next handlers; static inspection confirms the current wiring, but side-effect suppression is not covered by handler tests.
- **Persistence boundary / residual risk:** the readiness lookup and status update are separate operations, and catalog unpublish or link removal can race with either transition. The route precheck handles normal sequential flow but is not an atomic invariant. A later unpublish may also leave an active campaign publicly visible with an empty product list; the actual store effect of unpublish was not inspected, so this consequence remains conditional. Atomic enforcement with concurrent link/publication changes is deferred to the final persistence phase; no store implementation, schema, database or payment code changed.
- **Superseded by the later decision record below:** the direct rejection route's pending-ImpactReview desynchronization is guarded for sequential requests with `409 impact_review_pending` before mutation/audit. No frontend consumer was found; external consumers are unknown. Keep the route and its current rule. Organization membership verification and finance budget-read scope remain separately unresolved.
- **Validation boundary:** no browser, real stores, DB/runtime, concurrency, or remote CI run. Guard tests exercise the shared helper; they do not invoke the exported Next route handlers or prove that side effects are absent in a deployed runtime.

## Catalog publish lifecycle - 2026-10-31

- **Domain finding (P1):** new catalog items can enter `pending_review` when creation contains impact-sensitive fields. The server already allows `pending_review -> ready` after impact review is no longer pending/rejected, but the admin catalog disabled the `Ready` action for every state except `draft`; after approval, the operator could not continue the lifecycle from that UI. The action is now enabled for `draft` and `pending_review`; the server remains authoritative and returns `409` while review blocks promotion, and the UI maps pending/rejected review details to actionable copy.
- **Publish route corrections:** extracted `createCatalogItemPublishHandler` and wired the route through the factory. It now verifies item existence and state before governance reads; missing IDs resolve to `404` without returning orphan review metadata. Already-published requests return idempotent `200`/`reused=true` without re-reading impact reviews or appending another audit event. Errors from source/write/audit dependencies map to generic `503 catalog_persistence_unavailable`; responses are private no-store. The existing request-size parser is exercised against malformed, wrong-type, and oversized bodies.
- **Contract reconciliation:** `API_CONTRACTS.md` now documents the implementation's artwork approval/applicability, pricing-policy/variant floor, catalog business-rule, review, body-size/type, status and failure gates. `STATE_MACHINES.md` points to that detailed publish contract and no longer asserts a direct notification that was not found; AuditLog emission is confirmed, but downstream notification consumers remain UNKNOWN.
- **Coverage:** `test:catalog-item-publish-handler` contains ten request-level scenarios and is wired to the quality workflow. It tests actual JSON request parsing and the injected handler factory with fake data sources/writes; it covers CSRF/auth ordering, 404/state order, idempotency, review gates, artwork/applicability, price/business rules, success audit, store conflict/idempotency results, private no-store, and generic failure mapping. A regression case demonstrates that audit failure after successful publication returns an ambiguous 503 and the idempotent retry does not repair the missing audit.
- **Independent review:** security found no sequential authorization bypass and confirmed the prior 404/review-order issue. Quality confirmed contract drift, test branch coverage, current CI wiring/count, and the `pending_review` UI correction; its state-machine cross-reference suggestion was incorporated. Domain review found the `pending_review` UI dead end and unverified notification claim. Reviewers did not execute DB/runtime or modify code.
- **Deferred boundary:** `publishCatalogItem` still performs persistence reads and writes separately; concurrent transitions can race because the update is not conditional on the previous status. The item write and AuditLog write are not atomic: if publication commits and audit append fails, the route returns 503; retry sees `published`, returns reused success, and does not restore the missing audit. Treat this as an unresolved audit-integrity risk requiring an atomic/outbox/reconciliation decision in the reserved persistence phase. Do not claim an atomic lifecycle or audit invariant. No store, schema, DB, payment, campaign-publication relation, or external notification behavior was changed.
- **Validation boundary:** `npm run test:catalog-item-publish-handler` passed 10/10; neighboring `test:catalog-items-get-handler` passed 5/5 and `test:campaign-product-readiness` passed 6/6. `npm run check` passed ESLint and TypeScript. `git diff --check` is recorded after final diff review. The tests execute the shared handler factory with fake stores, not the exported Next route module or real catalog/review/artwork sources; CI wiring is inspected but remote workflow is not executed. UI availability was confirmed by source inspection, without browser interaction.

## Catalog reopen transition - 2026-10-31

- **Decision applied:** operator must provide a real justification when reopening an archived catalog item; the prior fixed UI reason was replaced with an explicit prompt and the reason is recorded in `catalog_item_reopened` AuditLog.
- **Contract and retry:** `archived -> draft` remains role-gated; a request for an already-draft item returns private no-store `200 reused=true` without duplicate audit. Malformed/oversized payload errors and the 503 partial-audit outcome are documented in `API_CONTRACTS.md`.
- **Coverage:** `test:catalog-item-reopen-handler` exercises CSRF/auth/payload ordering, eligible/ineligible statuses, operator reason audit, retry idempotency, and audit failure. Added to the quality workflow.
- **Validation:** reopen 5/5 and ready 8/8 handler tests passed; `npm run check` passed ESLint and TypeScript; `git diff --check` passed (Git emitted existing CRLF normalization warnings for dirty working-tree files).
- **Persistence boundary:** transition and AuditLog writes remain non-atomic; on audit failure the API returns 503 after the item may already be draft, and retry does not repair the missing event. Store concurrency/CAS, runtime behavior, browser prompt behavior, and remote CI were not exercised; reconcile atomicity in the reserved persistence phase. No payment or database implementation was changed.

## Catalog ready transition - 2026-10-31

- **Route mismatch:** `POST /api/catalog-items/:id/ready` queried impact reviews before checking item existence or current status. This could return review metadata for a missing item and return `409` for a retry after the item had already reached `ready`. The route now uses `createCatalogItemReadyHandler` with the shared `getCatalogImpactReviewBlocker` also used by `publish`; existence and target/ineligible statuses resolve before governance reads.
- **Contract and payload:** the route now rejects arrays as request bodies, uses the bounded JSON parser, maps source/transition/audit errors to generic private no-store `503` responses, and maintains curator/platform-admin authorization plus same-origin checks. `API_CONTRACTS.md` now states both `draft -> ready` and `pending_review -> ready`, the optional reason body, size/type errors, review gates and idempotent response.
- **Coverage:** `test:catalog-item-ready-handler` has eight request-level scenarios using real `Request` parsing and fake catalog/review/write/audit dependencies. It covers CSRF/auth ordering, malformed/oversized/wrong-type/array bodies, 404 and state ordering, idempotency, pending/rejected review gates for both source states, approved/no-review promotion, store race outcomes, private no-store, generic failures, and audit partial failure. It is wired to package scripts and the quality workflow.
- **Lifecycle dead end (P1, policy approved; implementation deferred):** rejecting a CatalogItem impact review changes the review to `rejected` but leaves the item `pending_review`. `/ready` then blocks on the latest rejected review, and I found no edit/resubmit path for the same item. The `POST /api/catalog-items` flow creates or reuses generated IDs without accepting an existing item ID; no update/re-review route was found. **User decision:** a rejected item must return to `draft` for correction. Implement the correction/edit/new-review cycle in the final persistence phase; the current dead end remains until that work is authorized and validated. No recovery semantics or store mutation was implemented in this wave.
- **Audit/persistence boundary:** as in `publish`, an AuditLog failure after `markCatalogItemReady` has changed the item returns `503`; retry sees `ready` and returns idempotent success without repairing the missing audit. A focused regression test records this partial outcome. The store still performs a nonconditional read/update; concurrent transition races and atomic audit recovery remain deferred to the final persistence phase.
- **Independent review:** security and quality reviewers confirmed the ordering/idempotency and contract gaps, and verified the new factory wiring and test count after the changes. Domain review independently confirmed the rejected-review dead end. No reviewer accessed runtime or database.
- **Validation:** `npm run test:catalog-item-ready-handler` passed 8/8, `npm run test:catalog-item-publish-handler` passed 10/10 after extracting the shared review guard, and `npm run test:access-control-policies` passed 6/6. `npm run check` and targeted `git diff --check` passed. Post-change security and quality reviews found no route-order, auth, or coverage regression; the domain review confirmed the separately deferred rejected-item recovery workflow. No browser, real stores, DB/runtime, or remote CI was run.

## Artwork review decisions - 2026-10-31

- **Verified lifecycle:** source supports `submitted -> under_review -> approved|rejected`; it does not implement same-record edit/resubmission (`rejected -> submitted`) or `approved -> archived`. The artist can create another artwork with a new ID, but there is no version lineage. `STATE_MACHINES.md` no longer presents the unimplemented edges as available. Product choice of same-ID correction versus a linked new version and store/schema implications remain for the reserved persistence phase.
- **Retry correction:** start-review, approve and reject now return idempotent `200 reused=true` when the record already has that action's target status, without duplicate audit. Opposite/incompatible states remain `409`, include `currentStatus` when available, and the curation UI refreshes the queue and avoids claiming the artwork must re-enter review.
- **Handler structure/coverage:** extracted a shared injectable handler used by the three routes. `test:artwork-review-handler` covers auth/CSRF, bounded reject body and reason, state transitions, same-target/opposite-target retry, race-result mapping, store error and audit failure. Added to CI.
- **Audit partiality:** store transition and AuditLog remain non-atomic. Audit failure after mutation returns a controlled private no-store `503`; a same-target retry succeeds without repairing the missing event. Reconciliation/outbox/CAS remain deferred to persistence.
- **Notification evidence:** handlers append AuditLog but no direct notification consumer was located; delivery is UNKNOWN and documented as intent rather than confirmed runtime behavior.
- **Independent reviews:** domain confirmed the rejected-artwork dead end and false retry copy; security confirmed same-origin/RBAC and found store CAS required for concurrent decision safety; quality confirmed handler test absence and API contract gaps. No reviewer changed code or accessed DB/runtime.
- **Validation:** `npm run test:artwork-review-handler` passed 6/6; neighboring `npm run test:artwork-post-handler` passed 8/8; `npm run check` passed ESLint and TypeScript; the workflow source currently contains 16 test scripts; scoped `git diff --check` passed (Git reports CRLF normalization notices on existing dirty files). No runtime/browser/DB, payment or remote CI execution.

## Campaign direct rejection versus impact review - 2026-10-31

- **Confirmed mismatch:** the successful path of campaign submission calls `createImpactReview` for `campaign_growth`; it reuses a pending review or creates one. `POST /api/campaigns/:id/reject` changes only the Campaign from `pending_review` to `rejected`; it neither reads nor decides that review. The canonical ImpactReview rejection is platform-admin-only and also synchronizes the Campaign to `rejected`.
- **Pre-guard consequence (superseded for sequential requests):** direct rejection could leave the ImpactReview pending while the canonical rejection handler refused it because Campaign was no longer `pending_review`. The new guard blocks that normal sequence. A race between the review check and status update remains possible and is deferred to persistence.
- **Persistence boundary:** campaign submission writes status before creating/reusing the review; a review-store exception may also leave `pending_review` without a review. ImpactReview rejection writes the review before synchronizing campaign status; a campaign-store exception may leave the inverse partial state. Both cross-record cases need reconciliation/atomicity in the reserved persistence phase.
- **Independent reviews and decision:** security/quality recommended the pre-mutation pending-review guard; domain described the alternative of completing governance after editorial rejection. The user selected the guard. Domain also found campaign creation opens a review while still `draft`; rejection returns 409 in that state, while approval currently allows it. This review-timing mismatch remains open. No local UI consumer was found; external consumers are unknown.
- **Additional contract mismatch:** direct campaign reject accepts up to the 32 KiB body cap with no semantic reason-length limit; ImpactReview reject caps reason at 4,000 characters. Aligning this should follow the selected contract and avoid silent incompatible truncation.
- **Decision approved and implemented:** return 409 `impact_review_pending` from direct rejection before campaign mutation/audit when a pending Campaign review exists. Curator does not gain authority to decide ImpactReview; direct moderation remains available where no review is pending.
- **Implementation/validation:** shared injectable handler checks campaign existence and eligible state before pending-review lookup, maps source/write/audit exceptions to private no-store 503, and blocks mutation/audit while review is pending. `npm run test:campaign-reject-handler` passed 6/6; `npm run check` passed ESLint and TypeScript; CI contains 16 test scripts; scoped `git diff --check` passed. The guard is a separate read before transition; races and cross-record atomicity remain deferred.

## Catalog bootstrap environment boundary - 2026-10-31

- **Normal path verified:** `POST /api/catalog-items/bootstrap` applies same-origin checks, blocks production-like and Vercel Preview environments with `404`, and then checks catalog-manager authorization. `app/admin/catalog/page.tsx` also hides the seed button in those environments; server-side guard is authoritative. No deployed environment variables or runtime were inspected.
- **Conditional P2 configuration risk:** the public-environment exception trusts `QA_REQUIRE_ISOLATED_DATABASE=true`, a `.tmp-store/qa-next-*` path, and a substring (`qa|test|disposable|ephemeral`) in the MySQL schema name. It does not verify the database host against an allowlist or compare the active URL with a production source. A deployment misconfiguration could therefore admit bootstrap against a shared database, but no such configuration was observed. Do not claim exploitability under normal deployment settings.
- **Seed behavior:** IDs 1..6 are processed sequentially. Existing records are preserved and reported without repair; absent records get approved seed artwork/item, synthetic impact review automatically approved, then `ready` and publication attempts. An exception mid-batch can leave partial writes without the final aggregate audit. A retry skips existing IDs and may not complete/reconcile the batch. These effects were inspected in code only; no stores/database were run.
- **Contract reconciliation:** `API_CONTRACTS.md` now describes the environment allowlist signals, role behavior, auto-approved seed flow, insert-only existing-ID behavior, partial outcomes, missing explicit cache policy, and actual 403/404/500 surfaces. The documentation does not assert that the QA database is truly isolated.
- **Deferred boundary:** validating deployment host/schema isolation and recovery of partially seeded data are environment/persistence concerns reserved for the final phase. No database, seed store, deployment variable, payment code or runtime behavior was changed. The store reads in normal business code were not executed.
- **Independent review:** security reviewer confirmed the normal production/preview guard and identified the conditional QA exception weakness plus non-atomic batch/retry behavior. Read-only only; no DB/runtime or tests executed.


## Ticket reply handler and support retry reconciliation - 2026-10-31

- Extracted `POST /api/tickets/:id/reply` into an injectable request handler and added six fake-source request tests for CSRF/auth/ownership ordering, parsing/body cap, role projections, the approved customer `resolved -> open` transition, support status preservation, and controlled store/AuditLog failures.
- Support order context now checks the serialized UTF-8 JSON body against the 16 KiB server cap before sending. It gives specific 401/403/413/422 feedback. After a network or 5xx ambiguity, the ticket is blocked from another submission until the support operator refreshes the context successfully and inspects the thread; the draft remains available.
- Contract/state-machine docs now state that reply POST is not idempotent, AuditLog and append are not atomic, and no outbound notification consumer was found. `ticket.resolved` remains a declared transition without an implementation path in the inspected local routes/UI; do not invent a resolver before a decision on authority and persistence semantics.
- Deferred: concurrent JSON message append can lose updates; AuditLog failure after append; server idempotency; ticket resolution; notification delivery. No DB/store/schema/payment implementation was changed.
- Validation: ticket reply handler suite 6/6; `npm run check` completed successfully; scoped `git diff --check` passed. Remote CI/browser were not run.
- Independent review corrections: the ticket state machine now makes support/admin replies to resolved tickets explicit self-transitions; the support refresh compares new thread entries with the uncertain message before unlocking send, and requires explicit operator choice when it cannot find the message. The test suite also exercises the production pure status policy rather than only a fake copy. Contract 403 now documents CSRF only; role/scope denial is uniform 404.


## Campaign lifecycle security and review integrity - 2026-10-31

- Fixed the curator budget disclosure in campaign approve/pause success responses. Both now use the shared actor-aware campaign status payload, preserving the response shape while omitting budget for curator. Added a policy payload assertion: curator omits budget; owner community_manager and platform_admin retain it.
- Corrected STATE_MACHINES submission executors to include platform_admin, matching route RBAC.
- Deferred P1 integrity risk: submit changes campaign status before creating/reusing ImpactReview, then performs notification and AuditLog writes. A failure can leave pending_review without its review. Approve currently blocks pending/rejected reviews but permits activation when no review exists. The user is being asked whether every campaign requires an approved review or whether an explicit legacy exception is appropriate; atomicity/recovery remains in the persistence phase.
- Open review gaps at that time: campaign action UIs needed ambiguity reconciliation; /cancel had no located UI consumer (intent UNKNOWN); finance_admin budget-only access awaited authoritative global-versus-organization scope. The lifecycle request-level coverage gap was closed in the 2026-11-04 wave below. No database, store, schema, or payment behavior changed.
- Validation: test:access-control-policies passed 7/7; npm run check passed. Independent security and quality reviewers confirmed the projection change and documented the remaining finance scope gap.


Campaign UI retry reconciliation update - 2026-10-31

- Community campaign list now locks create/close/link/unlink after unknown responses until fresh campaign data (and target links for product actions) is fetched. Unknown network/5xx outcomes remain locked after refresh until an explicit operator acknowledgment; the UI warns that duplicates may occur. Failed reads keep the lock. Confirmed POST success followed by a failed refresh can be unlocked after a later successful read.
- Campaign detail lifecycle actions refresh after 409/network/5xx and lock controls if refresh fails; refresh is single-flight and generation-guarded.
- Impact governance actions now use try/catch/finally, refresh the queue and each affected campaign detail even if collapsed, invalidate cached details and guard overlapping queue/detail reads by request generation. Decision controls remain locked until required reads succeed.
- Static validation: npm run check and test:access-control-policies (7/7) passed; scoped git diff --check passed. No browser/runtime, DB/store, payment, or remote CI validation was performed.
- Remaining decisions: whether missing/legacy campaign ImpactReview permits activation, and finance_admin budget-only access organization scope. Lifecycle request-handler composition coverage was still absent as of 2026-10-31 and was closed in the 2026-11-04 wave; cancellation UI intent remains UNKNOWN.


Campaign retry review follow-up - 2026-10-31

- Final reviewer edge cases closed: Impact governance, campaign detail, and campaign list mutations now run single-flight to prevent two actions racing; review/detail fetches ignore superseded responses; target campaign details and target linked products must refresh before controls unlock. Network, 408, 409, 429, and 5xx outcomes reconcile; the list UI requires explicit operator release after ambiguous outcomes.
- No browser interaction/runtime evidence was gathered; validation remains static lint/typecheck plus the role projection policy suite. Request-level lifecycle composition tests were added in the 2026-11-04 wave.
- Keep unresolved: activation without an associated approved ImpactReview (user policy response pending), finance_admin budget-only access scope, persistence atomicity/recovery for submit-to-review partial outcomes, and admin cancel UI intent. Continue the broader audit; payments and database/persistence issues remain deferred.


## Community campaign list stale-response race - 2026-10-31

- **Finding (P2, confirmed by code inspection and independent QA review):** `app/community/campaigns/page.tsx:165-169` lets every `/api/campaigns` response replace the displayed list without a request-generation check. The create form remains enabled while the initial list request is pending (`:905` checks mutation/reconciliation state but not initial `loading`).
- **Reproduction by interleaving:** start initial list GET A; submit campaign creation; POST succeeds; reconciliation GET B returns the new campaign and updates the list; GET A then returns its older snapshot and overwrites the state. The confirmed create appears to disappear until another successful refresh. No persistence behavior is required to reproduce the UI state race.
- **Correction:** `lib/campaign-list-loader.ts` now applies list results and propagates errors only for the newest request generation; the community campaign page uses the loader. The list is copied before sorting so the response array is not mutated.
- **Regression coverage:** five deterministic cases use deferred requests to prove that an older response cannot overwrite the newer campaign list, cannot clear loading while reconciliation is pending, and cannot clear the error state after a newer reconciliation failure; obsolete errors are ignored and current errors still reach callers. The suite is wired into the quality workflow as `test:campaign-list-loader`.
- **Validation:** `npm run test:campaign-list-loader` passed 5/5; `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed. No browser/runtime or remote CI run was performed.
- **Independent review:** QA initially found a stale-loading/reconciliation-failure edge case; it was fixed by clearing loading only on the current request's result/error. The reviewer rechecked the final integration and found no remaining issue in scope. This remains an interface request-ordering correction; no store, database, schema or payment behavior changed.

## Non-financial follow-up candidates - 2026-10-31

- **P2, support list volume/minimization (domain review):** `GET /api/tickets` without `orderId` returns the actor-scoped ticket collection, and `toTicketApiView` includes full message threads. The customer account requests the unfiltered list and materializes all messages although the UI calls these “recent tickets.” The API contract already says the list is unpaginated. A correct bounded fix needs cursor/order semantics and store-level scoped pagination, plus a summary/detail split; do not `.slice()` after loading the entire collection. This touches persistence adapters and remains in the reserved final phase. Runtime volume/production impact is UNKNOWN.
- **P3, registration response minimization (security review; corrected):** both authorized admin PATCH success branches now return only `{ok:true}` with `Cache-Control: private, no-store` through `lib/admin-api/registration-action-response.ts`. `AdminRegistrationsPage` only checks `res.ok` and reloads; it does not consume the former registration body. API contract updated. This was data minimization, not an authorization bypass; no status, metadata, audit or persistence semantics changed.
- **Coverage and review:** the helper response test passed 1/1; security and quality reviewers confirmed both branches use the helper and the UI consumer remains compatible. The test validates the helper response, while branch wiring is established by source review; it does not invoke the route handler. `npm run check` and scoped `git diff --check` passed; no browser/runtime or remote CI was run.
- **Review boundary:** the ticket finding comes from source inspection; stores were not inspected and production measurements were unavailable. Campaign list race and registration response minimization are now corrected. Continue nonfinancial route authorization/response coverage; ticket pagination remains in the final persistence phase. Payments and database/persistence work stay last.

## Customer support ambiguous mutation reconciliation - 2026-10-31

- **Finding (P2, confirmed independently by QA, domain and security review):** `/account/support` previously unlocked both ticket creation and customer reply after any successful ticket-list GET. It did not compare the new data with the ambiguous POST, so a create that succeeded before its response/AuditLog failure or a reply with a lost response could be resent as a duplicate. Multiple ambiguous replies on separate tickets could also overwrite one another's UI lock.
- **Correction:** the customer screen now snapshots ticket IDs before create when the list is known, then compares a refreshed list by new ticket ID, order, subject and customer message. A matching new ticket is surfaced and can be adopted while discarding the duplicate draft. If no candidate appears or no trustworthy baseline existed, the lock remains until a successful refresh and explicit “Liberar reenvio mesmo assim” action with a duplicate warning. Replies use per-ticket pending attempts and compare only new customer message IDs/text; a match removes only that draft, while unmatched attempts remain individually locked until explicit release.
- **Refresh concurrency:** ticket/order list reads now ignore results from superseded request generations. Retry refreshes are single-flight and cannot overlap an active create/reply mutation; create/reply cannot begin during reconciliation.
- **Coverage:** five pure deterministic cases cover new-ticket match/baseline exclusion/field mismatch, reply message ID matching, and preservation of independent per-ticket reply attempts. The suite `test:ticket-ambiguous-reconciliation` is wired into CI. `npm run test:ticket-ambiguous-reconciliation` passed 5/5; `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed. QA, domain and security reviews confirmed the final UI logic. Browser/runtime and remote CI were not exercised.
- **Contract and residual boundary:** `API_CONTRACTS.md` now states `POST /api/tickets` has no idempotency key and that UI comparison is best-effort, not exactly-once across tabs, reloads or delayed reads. Reliable server idempotency and pagination/store changes remain in the final persistence phase. No endpoint, store, database, schema or payment behavior changed.

## GET /api/audit-logs security coverage cross-check - 2026-10-31

- **Source review:** anonymous actor is rejected; current code allows `platform_admin` and finance-operation roles, then narrows `finance_admin` to the fixed entity types Chargeback, Payment, PaymentConnector, Payout and Refund before applying user filters. Query parameters cannot widen that set. Success responses declare `private, no-store`. Independent security review found no authorization or cache bypass in this handler.
- **Coverage gap:** no focused request-level test for this route was found in the current test inventory. A fake-source test should cover finance allowlist despite an `entityType=Order` query, curator denial, full platform-admin scope and private no-store.
- **Boundary:** this endpoint is mixed with financial audit data. No code/test change was made in the nonfinancial correction wave; revisit its request coverage when auditing financial governance, without changing payment processing. The existing source-level policy check is not runtime/handler proof.

## Registration CSV export cache header alignment - 2026-10-31

- **Finding:** source review of `GET /api/admin/registrations/export` found personal registration data with `Cache-Control: no-store`, while the corresponding list endpoint and API contract require `private, no-store`.
- **Correction:** export now reuses `PRIVATE_NO_STORE_HEADERS`; CSV content type, attachment filename, RBAC, audit metadata, and exported fields are unchanged. API contract updated to match implementation.
- **Validation boundary at that time:** no focused request-level test was added or run for the header change; runtime response and proxy behavior remain unverified. Handler-level export coverage was added later in the admin registration queue wave below.

## PDP canonical and social metadata - 2026-10-31

- **Finding (P2):** the published product page overrode the root `openGraph` object with only the product image, so Next.js 15.5.19 did not fill the missing product title/description/URL from the root metadata; the page also had no product canonical or Twitter metadata.
- **Correction:** the PDP now uses `createPublicPageMetadata` with its product name, description, image, and canonical `/product/{encoded-id}`. The shared helper accepts an optional image while retaining the existing structured default OG image and default Twitter image for its other consumers.
- **Coverage:** `test:seo-metadata` asserts complete canonical/OG/Twitter metadata for a product image and compatibility of the helper's prior default image behavior. It passed 2/2 and is wired to `quality-and-smoke.yml`. `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed with existing CRLF normalization notices.
- **Independent review:** product-domain review confirmed compatibility with Next 15.5.19, `metadataBase`, title templates, relative images, helper consumers, and canonical without campaign query. Quality review approved the supplied snippets and recommended correcting the product description's Portuguese accent; it did not directly inspect the final diff or test/workflow. The security subagent could not inspect files in its session; the primary review verified this metadata reads only the published product projection and adds no actor/session data. No browser, rendered metadata, external crawler, route runtime, database, payment, or transaction flow was exercised.
- **Boundary:** this changes public discovery/sharing metadata only. It does not alter catalog data, product availability, campaign context, cart, order, or persistence behavior.

## Registration progress hydration - 2026-10-31

- **Finding (P2):** `/register` read browser `localStorage` inside a `useMemo` used to initialize a Client Component. The server rendered step 1/persona null, while the first browser render could choose step 2/persona from saved progress, creating a hydration mismatch.
- **Correction:** the page now starts with deterministic defaults and reads progress after hydration. A restoration flag prevents the save effect from writing defaults before the read; the saved key remains available through the restore, making Strict Mode's repeated effect read idempotent. Progress contains only step/persona, never form fields or password. Invalid step 2 without a known persona falls back to step 1. Step 3 is not persisted and clears the progress key.
- **Coverage:** `test:registration-draft-progress` tests empty/malformed/valid/invalid progress and completion-step clearing; it passed 2/2 and is wired into `quality-and-smoke.yml`. `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed with existing CRLF normalization notices.
- **Independent review:** onboarding quality review approved SSR/client determinism, Strict Mode idempotence, save gating, backend-profile precedence, step-3 cleanup and best-effort storage failure behavior. A brief post-mount transition from step 1 to restored progress remains possible; it does not lose progress or mismatch hydration.
- **Validation boundary:** no browser hydration/runtime test was run. The pure test covers the stored progress contract; effect ordering was source-reviewed. No API, registration contract, database, payment or persisted profile behavior changed.

## Category page duplicate and inferred curation metrics - P3 corrected

- **Finding:** `app/category/[slug]/page.tsx` renders `products.length` as both “Itens” and “Produtos publicados,” and derives “Curadoria ativa: SIM/NAO” from whether the same count is nonzero. The input is already filtered from the published shop products; it does not establish an independent curation status.
- **Correction:** the summary now shows one count labeled “Produtos publicados” in a one-column tile. The empty-category state remains in the listing; no curation state is inferred from the count.
- **Validation:** source confirms the count is derived from `getPublishedShopProducts()` followed by a category filter. `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed with existing CRLF notices. No browser/screenshot or dedicated component test was run.
- **Review and boundary:** quality review recommended the single metric and approved the supplied source snippets. This is a presentation-only correction; no catalog endpoint, publication state, persistence, payment, or business rule changed.

## Nonfinancial authentication/access-control follow-up - 2026-10-31

- **Source review:** an independent security triage rechecked session/logout, role routing, registration action gates, privilege elevation and mutable route origin guards. It found no new confirmed bypass in the sampled nonfinancial surfaces; the only origin-guard candidates outside the sample were financial/attribution operations or false positives.
- **Deferred status enforcement:** `blocked`/`paused` account state remains unenforced across some mutations because a trustworthy current status read must be shared across domains. Enabling it consistently requires the persisted account status authority, reserved for the final persistence phase; no role/session behavior was changed here.
- **Validation boundary:** this was read-only static review; deployed proxy/hosting, persisted identities and runtime route behavior were not inspected.

## Browser storage isolation across accounts - 2026-10-31

- **Address book:** `lib/address-book.ts` namespaces entries by `ruah_address_book:${userId}`, and the account page reads/writes using the current actor ID. Logout intentionally retains each user's entries until manual deletion, per frozen user decision. Static review found no cross-account UI read of that key.
- **User decision:** separate carts per authenticated user, preserve a guest cart, and merge it into the account on first login. 
- **Implementation:** `CartProvider` now waits for session readiness, uses `ruah-cart:guest:v1` or an encoded per-user key, hides the previous owner during transitions, merges quantities by line identity, deduplicates hydrated snapshots, records the merged guest revision before cleanup, and resets/isolates gifting state. The user's decision is to preserve the legacy `ruah-cart` key isolated: it is neither read, merged, nor deleted because its owner is unknown.
- **Review/validation:** independent security review found no remaining cross-account display/write path in the inspected provider flow. `npm run test:cart-storage` passed (6/6), `npm run check` and scoped `git diff --check` passed. The workflow step was independently confirmed to run on pull requests and pushes to `main`, and the YAML parser accepted it. No two-account browser/runtime test was run.
- **Residual:** carts do not synchronize concurrent edits across tabs. A focused provider integration test/browser proof remains useful; checkout/order/payment behavior was excluded. The legacy key remains isolated and inaccessible through the current cart UI; any future recovery path needs an explicit, user-controlled migration design that does not infer ownership.
- **Other client state:** `ruah_register_draft_v2` stores only persona/step; `ruah_profile_photo` and `ruah_user_role` are removed on logout; exit-intent values are display/cooldown flags. No sensitive session token is stored in localStorage in the inspected code.
- **Review boundary:** security triage was static and independently confirmed the address keying and cart key. No browser test with two accounts, persistence, payment, checkout, or order behavior was exercised.

## Public footer affordance - 2026-10-31

- **Finding:** the footer rendered Instagram and globe icons as apparent shortcuts, but they were decorative `div` elements with no destination or action; they were hidden from assistive technology as though purely decorative.
- **Evidence:** `components/navigation/Footer.tsx` contained no official social destinations. The repository confirms the canonical site domain in root metadata, but no verified Instagram URL; prior content governance also prohibits implying unsupported external channels.
- **Correction:** removed the nonfunctional symbols and their unused icon imports. No external link was invented. Footer payment-provider labels, payment/security copy, and payment behavior were not changed.
- **Validation:** `npm run check` passed (ESLint and TypeScript); scoped `git diff --check` passed. No browser or assistive-technology run was performed.
- **Residual:** adding social links requires a verified official destination. The payment-related footer content remains reserved for the final payment phase.

## Artist term publication gate - 2026-10-31

- **User decision:** keep artist-term acceptance and new artwork submission suspended until an approved, readable, versioned `artist_base` instrument is published.
- **Source verification:** `lib/term-publication.ts` currently excludes `artist_base`; `POST /api/terms/accept` returns `409 term_not_published`; registration/profile updates may retain the general `termsAccepted` draft flag but do not create an `artist_base` acceptance while unpublished. `POST /api/artworks` now rejects unpublished artist terms and requires artist action eligibility before parsing/creating artwork, regardless of RBAC mode. The artist portfolio and SOPRO registration UI explain that the checkbox is general store policy and that artwork submission remains suspended.
- **Initial limitation corrected:** the first review found that local/non-production mode skipped the term gate and permitted anonymous artwork creation. The handler now requires an authenticated actor with an allowed creator role in every mode, checks `artist_base` publication for artists, and validates artist/community-manager registration requirements and acceptance even when RBAC is disabled. Platform admins retain the existing administrative creation path.
- **Regression coverage (limite corrigido em 2026-11-11):** handler tests cobrem termo de artista nao publicado, aceite apos publicacao, anonimo, papel indevido, elegibilidade do gestor e compatibilidade do admin. A flag `isRbacActive` injetada na fixture nao era lida pelo handler; os casos antes nomeados "legacy mode" nao provavam esse modo. Na onda historica, `npm run test:artwork-post-handler` passou 14/14, `npm run test:access-control-policies` passou 8/8 e `npm run check` passou. O contrato foi atualizado; nao houve browser, rota Next ou deploy.
- **Release condition:** publish and expose the approved versioned text, then update the publication registry and verify acceptance/version behavior before reopening submissions. Database-backed acceptance remains deferred with persistence. No payment or database change was made.

## Documentation encoding audit - 2026-10-31

- **Checker boundary:** `npm run utf8:check` passed on 646 text files. The script rejects invalid UTF-8 byte sequences, but it does not detect mojibake that is itself valid UTF-8. A pass is not proof that document text is readable/correct.
- **Confirmed corruption:** codepoint/byte inspection and independent review confirmed mojibake in eight Markdown documents: seven current top-level docs (`ACTIVE_FRONT.md`, `API_CONTRACTS.md`, `CHANGELOG_GOVERNANCE.md`, `QA_ACCEPTANCE_TESTS.md`, `ROUTE_DEFINITION_OF_DONE.md`, `STATE_MACHINES.md`, `SYSTEM_AUDIT_REGISTER.md`) and one archived execution history. The source scan of public app/components/lib found no matching mojibake; the navigation text `Acessórios` is valid UTF-8.
- **Correction made:** repaired only four active nonfinancial `API_CONTRACTS.md` passages: artwork JSON validation, Impact Review invalid-JSON error, and community-campaign registration error labels. Current financial/order/persistence and archive sections were not touched. These corrections change encoding/readability only; contracts remain grounded in route/handler source.
- **Deferred:** the remaining affected docs need section-by-section reconciliation against code. Avoid global re-encoding because files mix current and historical sections and several include reserved financial/persistence content. No application behavior changed.

## Admin registration queue read reliability - 2026-10-31

- **Finding:** `components/admin/registrations/AdminRegistrationsPage.tsx` invoked queue fetch/JSON parsing without a catch/finally path. A network failure or invalid JSON left the page in a permanent loading state. Parallel reads caused by filter, pagination, or manual refresh changes could resolve out of order and let an older result replace the current queue.
- **Correction:** queue reads now validate the response envelope, surface a retryable error, reset loading in `finally`, and use request generations so only the latest request updates data or loading state. Effect cleanup invalidates outstanding reads on query change/unmount.
- **Boundary:** no API, permission, action, registration status, store, database, payment or persistence semantics changed.
- **Validation:** `npm run check` passed (ESLint and TypeScript); scoped `git diff --check` passed. No browser or live handler test was run.
- **Residual:** the queue read correction did not change the PATCH API or its business/persistence behavior. The related UI mutation pending/uncertain outcome handling is recorded separately below.

## Sitemap versus dynamic publication inventory - 2026-10-31

- **Observation:** `app/sitemap.ts` statically includes `/product/1` and does not emit campaign-specific URLs. This file alone cannot establish whether `/product/1` is currently published or whether campaigns are intended to be indexed.
- **Classification:** `UNKNOWN`, not a confirmed dead URL or SEO defect. Verifying the intended inventory requires checking the authoritative published catalog/campaign source, which is reserved for the deferred data/persistence phase.
- **Action:** no sitemap change was made. Reconcile against publication visibility and indexation policy before implementing dynamic entries or removing the static product URL.

## Ticket ownership scope in legacy RBAC mode - 2026-10-31

- **Finding:** `canReadTicketByCustomerId()` returned `true` for every caller whenever RBAC was disabled. The ticket list and detail routes, and `POST /api/tickets/:id/reply`, still required an authenticated actor but therefore exposed ticket messages to any authenticated role in local/legacy mode. Production-like environments activate RBAC, but the weaker local boundary contradicted the approved customer-own-ticket and support/admin operational scopes.
- **Decision basis:** the user-approved domain scopes are treated as environment-independent data boundaries. This is an explicit engineering inference to avoid an environment switch weakening ownership/privacy; authentication and existing role behavior remain unchanged for eligible actors.
- **Correction:** removed the RBAC-off bypass from the ticket-read policy shared by list/detail/reply. The owner customer, `support_agent`, and `platform_admin` remain allowed; unrelated roles and other customers are denied in every environment. The API contract now states uniform 404 for missing/out-of-scope tickets and reserves 403 for CSRF rejection.
- **Validation:** `npm run test:access-control-policies` passed 9/9, including a new RBAC-disabled case; `npm run test:ticket-reply-handler` passed 6/6; `npm run check` passed ESLint and TypeScript; scoped `git diff --check` passed. No browser or live route runtime was exercised.
- **Boundary:** policy helper, policy regression test, and contract wording only. No store, database, persistence, payment, ticket status, message, or AuditLog behavior changed.

## Admin registration action duplicate and uncertain outcome handling - 2026-10-31

- **Finding:** the modal's Confirm button stayed enabled during a PATCH, allowing concurrent duplicate status/reminder actions. A rejected `fetch()` left the user row busy indefinitely. The handler can return an error after a status or metadata write, so a transport/5xx/404 outcome is not always safe to retry immediately.
- **Correction:** the UI now guards concurrent submits synchronously and disables all action controls while a request is active. `finally` always releases the pending state. Network/408/5xx/404 outcomes mark the action uncertain and block further actions. A fresh queue response clears that lock only when it contains the target record and confirms a changed action timestamp, matching action type/reason, and expected status or reminder timestamp. Otherwise the UI keeps the lock and instructs the operator to find and inspect the record.
- **Boundary:** UI state and queue-response comparison only. No endpoint, permission, mutation ordering, status semantics, store or AuditLog behavior changed.
- **Validation:** `npm run check` passed (ESLint and TypeScript); scoped `git diff --check` passed. No browser, route runtime, or forced network-failure test was run.
- **Independent final review:** no stale-read unlock race was found. Residual P2: another operator/tab can generate matching timestamp/type/reason/status metadata and be mistaken for this mutation because the record has no operation ID; actor matching alone would not distinguish a repeated same-actor action. The in-memory lock disappears on reload, and a filtered/missing record can leave the fail-closed lock in place.
- **Deferred:** authoritative action idempotency and reconciliation across partial writes, missing records, concurrent operators, page reloads, or unbounded queue pagination require API/persistence design. The current UI guard is session-local and does not claim exactly-once behavior.

## Shared navigation accessibility - 2026-10-31

- **Findings:** the desktop header, mobile bottom navigation, and two mobile-menu sections were unnamed landmarks. Mobile menu destinations were also buttons that called `router.push`, losing normal link semantics and browser actions.
- **Correction:** added distinct accessible names for primary desktop, mobile, catalog, and institutional navigation; converted the mobile-menu logo, catalog/filter destinations, institutional destinations, help and orders calls to real `Link`s while keeping `onClose`. Close and tab controls remain buttons. Breadcrumbs retains its separate `Breadcrumb` name.
- **Independent reviews:** accessibility review confirmed responsive visibility and distinct names; route/behavior review confirmed all destinations and filters, menu close behavior, and tab/close buttons remain correct.
- **Validation:** `npm run check` (ESLint and TypeScript) passed; scoped `git diff --check` passed. No screen-reader/browser test was performed.
- **Boundary:** shared navigation components only; no API, data, payment, or persistence behavior changed.

## Catalog unpublish route and operator justification - 2026-10-31

- **Code evidence:** `POST /api/catalog-items/:id/unpublish` requires a session actor with `canManageCatalog`, same-origin mutation checks, a bounded JSON body, and a non-empty `reason`; successful responses are `private, no-store`. The admin catalog's Archive action previously supplied a fixed reason instead of collecting the operator's explanation.
- **Decision and correction:** the user approved requiring a real reason for archive/unpublish. The UI now prompts; cancel or blank input sends no request, and a non-empty value is trimmed before being sent through the existing action function. The API contract now matches this UI behavior.
- **Store boundary:** store-dependent state/idempotency/AuditLog statements remain pending revalidation because the catalog store was intentionally not opened in this phase. The independent route review found no new auth, CSRF, body-size or error-mapping defect; AuditLog durability and failure atomicity remain deferred to persistence review.
- **Independent flow review:** confirmed the button remains available only for published items, cancel/blank/whitespace do not mutate, valid input is trimmed, and `try/catch/finally` releases row loading on errors. Native `window.prompt` has limited guidance but meets the approved behavior.
- **Validation/boundary:** `npm run check` (ESLint and TypeScript) and scoped `git diff --check` passed. Only the catalog admin UI and API contract/register text changed; no handler, store, database, payment, or transition behavior changed. No browser/runtime test was performed.

## Admin registration queue auth/error contract - 2026-10-31

- **False-positive check:** an initial scan suspected anonymous access when RBAC was off. Direct call-chain review disproved queue exposure: `getActorFromRequest()` throws for `/api/admin/*` without configured RBAC before list/export/audit operations can run; the initial reviewer withdrew the PII-leak claim.
- **Confirmed gap:** the thrown configuration error became an uncontrolled 500; with RBAC configured, a missing actor was combined with role denial and returned 403 instead of the documented 401/403 distinction.
- **Correction:** a shared queue-access guard now returns private no-store `503 service_unavailable` when RBAC is not configured, then checks actor (`401`) and permission (`403`) before either list or export. Both endpoints use the guard. The former support-only role filter was dead under the approved permission policy and was removed; `platform_admin` remains the only queue reader/exporter.
- **Regression coverage:** fake-dependency handler tests cover fail-closed no-read on missing config, 401, 403, list filters/pagination caps/metadata allowlist, export filtering/limit, CSV quoting and formula-prefix neutralization (including full-width characters), private download headers, and audit metadata that excludes PII. The real role policy is separately covered across `ALL_USER_ROLES`, proving only `platform_admin` can read/export this queue. The suite is wired to the quality workflow.
- **Validation/review:** `npm run test:admin-registrations-handler` passed 8/8; `npm run test:access-control-policies` passed 10/10; `npm run check` (ESLint and TypeScript) passed. The first list-handler review approved its auth composition and policy coverage; final independent review of the shared guard/export extension found no confirmed defect; CSV codepoints were verified directly as UTF-8. Tests exercise fake-dependency handlers, not the Next Route Handlers or failing list/audit dependencies. No database/store implementation or live route was exercised.
- **Boundary:** route-level auth/error semantics and regression coverage only. No registration store, database, payment, or data mutation behavior changed.
- **Independent review:** route-level auth, CSRF, body-size and error mapping showed no new confirmed defect in the reviewed source. Store transition semantics, AuditLog durability, and failure atomicity were not inspected; they remain deferred to persistence review.
- **Validation/boundary:** documentation-only correction; `git diff --check` passed. No handler test or runtime was run. No store, database, payment, or API behavior changed.


## Onda — fila administrativa de cadastros (lista e exportação)

- **Evidência:** GET /api/admin/registrations e /export compartilham authorizeRegistrationQueueRead: RBAC não configurado retorna 503 privado antes de leitura; ator ausente retorna 401; papel sem permissão retorna 403. A política permite somente platform_admin. Respostas incluem private, no-store.
- **Escopo de resposta/exportação:** listagem limitada e paginada, com allowlist para metadata; exportação tem colunas explícitas, quoting CSV, neutralização de fórmulas ASCII e fullwidth, limite de 2.000 linhas, e AuditLog apenas com filtros/contagem/limite.
- **Revisão independente:** nenhum defeito confirmado. A suspeita visual de mojibake nos codepoints fullwidth foi refutada pela inspeção UTF-8 direta (U+FF1D, U+FF0B, U+FF0D, U+FF20); fixtures cobrem os quatro. Limite não confirmado: campos de topo da listagem passam por spread; o store/tipo não foi inspecionado por pertencer à fronteira de persistência reservada.
- **Validação:** npm run test:admin-registrations-handler 8/8; npm run test:access-control-policies 10/10; npm run check (ESLint + TypeScript) PASS; git diff --check PASS. Sem teste runtime da rota e sem leitura/alteracao de store, banco ou pagamento.
- **Próxima hipótese de cobertura:** revisar composição de approve, submit, cancel e pause de campanha; a lacuna de testes não prova, por si só, um defeito em runtime.


## Onda — cobertura de composicao do ciclo de vida de campanhas (2026-11-04)

- **Lacuna confirmada:** as rotas approve, submit, cancel e pause tinham guards e regras de transicao implementados, mas nao havia suite request-level de composicao; scripts QA existentes dependem de runtime/estado mutavel e nao eram evidencias executadas nesta fase.
- **Mudanca:** extrai handlers injetaveis dedicados para approve/submit e cancel/pause. As quatro Route Handlers agora apenas conectam dependencias reais e exportam o handler; a ordem, transicoes, erros, projecao, no-store e AuditLog foram preservados.
- **Cobertura:** 16 cenarios request-level com Request/Response reais e dependencias falsas cobrem CSRF, ator/papel/ownership, elegibilidade por acao, estados, review pendente/rejeitada, gate de produto publicado, limite/validacao do body e motivo real de cancelamento, outcomes 404/409, create/reuse de review, notificacao condicional, projecao por papel, cache e AuditLog.
- **Revisao independente:** nenhum defeito confirmado. Guards permanecem antes de reads e efeitos conforme o contrato; wiring das quatro rotas foi revisado estaticamente. Fakes refletem as regras do contrato, nao comportamento interno de stores.
- **Validacao:** npm run test:campaign-lifecycle-handlers passou 16/16; npm run check (ESLint + TypeScript) passou; git diff --check passou nos arquivos da onda. O teste foi incluido em package.json e quality-and-smoke.yml para PR e push.
- **Limites:** factories foram testadas, nao as Route Handlers com adapters Next em runtime. Falhas parciais de store/review/notificacao/AuditLog, atomicidade e concorrencia continuam reservadas a persistencia. Sem leitura ou mudanca de store, DB, pagamento, pedido ou envio.
- **Pendencias distintas:** a interface de cancelamento administrativo foi adicionada na campanha. A regra de ativacao sem ImpactReview existente e o escopo financeiro continuam pendentes conforme registro anterior.

## Onda — affordance de cancelamento administrativo de campanha (2026-11-04)

- **Achado confirmado no codigo:** o contrato e o handler permitem que somente `platform_admin` cancele campanhas `active` ou `paused`, exigindo motivo real; a tela de detalhe nao oferecia essa acao.
- **Correcao:** a tela agora oferece `Cancelar campanha` apenas a `platform_admin` nesses dois estados, solicita motivo, remove espacos externos e nao envia requisicao se o dialogo for cancelado ou o motivo ficar vazio. Envia ao endpoint existente `/cancel` e usa o fluxo existente de bloqueio de duplicidade, reconciliacao e atualizacao do detalhe.
- **Validacao:** `npm run test:campaign-lifecycle-handlers` passou 16/16; `npm run check` (ESLint + TypeScript) passou. Revisao independente confirmou alinhamento com o handler e o contrato. Sem browser/runtime ou acesso a stores, persistencia, banco ou pagamentos.


## Onda — autorizacao de leitura e revisao de obras (2026-11-04)

- **Achado condicional confirmado no codigo:** com RBAC desligado, GET /api/artworks aceitava ator ausente; canReviewArtwork retornava true e a lista era chamada sem authorId. O mesmo helper permissivo era usado por start-review, approve e reject, permitindo que esses handlers alcancassem a dependencia de transicao sem papel permitido. O impacto sobre registros realmente retornados/modificados depende do store, que nao foi inspecionado.
- **Base de politica:** contrato existente limita a fila a curator/platform_admin e os demais atores aos proprios authorId; POST de criacao de obras e leitura/reply de tickets ja aplicam limites de ator/papel/ownership independentemente do modo RBAC. Aplicou-se a mesma invariancia ao GET e as decisoes de curadoria.
- **Correcao:** GET agora exige ator em qualquer modo, autoriza fila/filtro completo somente para curator/platform_admin, fixa authorId ao actorId dos demais e retorna 403 para authorId alheio antes de listar. canReviewArtwork agora e role-only. start-review/approve/reject agora retornam 401 sem ator e 403 sem papel antes de parsear o motivo (reject) ou acionar transicao.
- **Compatibilidade:** filtros, payload { ok, artworks }, parse de status invalido, resposta 503 da consulta, transicoes e AuditLog foram preservados. GET e acoes de revisao seguem privadas; nenhuma regra de estado mudou.
- **Cobertura:** teste de GET com lista fake 4/4; handler de revisao 6/6; matriz de acesso 11/11, incluindo RBAC_ACTIVE=false para todos os papeis. GET/list foi adicionado ao quality-and-smoke.yml. Revisao independente nao confirmou bypass residual; wiring das rotas foi conferido estaticamente.
- **Validacao:** npm run test:artwork-list-handler, npm run test:artwork-review-handler, npm run test:access-control-policies 11/11, test:artwork-post-handler 14/14 e npm run check passaram; git diff --check passou nos arquivos da onda. Nenhuma consulta real ao store ou runtime publicado foi executada.
- **Limites adiados:** sem store, nao se confirmou que lista sem authorId produza registros ou quais campos seriam retornados. Nenhuma falha de store, atomicidade, banco ou pagamento foi investigada. Rotas de producao financeira permanecem fora do escopo.

## Catalog authorization follow-up (2026-11-04)

- **Finding:** with RBAC disabled, `canManageCatalog(null)` returned true. This allowed the catalog GET handler to select its internal projection for an unauthenticated request and allowed `POST /api/catalog-items` to accept any authenticated role. Whether internal records were actually exposed depends on the catalog source and was not inspected.
- **Correction:** catalog management policy is now role-only (`curator` or `platform_admin`) in every RBAC mode. Anonymous GET remains public and published-only; internal GET filters remain role-gated; POST and lifecycle routes continue returning `401`/`403` before data operations. The bootstrap's documented local development exception is explicitly isolated and does not reuse the permissive general catalog policy.
- **Decision:** archive/unpublish must collect a real operator reason. Inspection confirmed the UI already prompts and submits the trimmed reason, cancels on blank/cancel, and the API rejects an empty reason; the contract records this rule.
- **Validation:** `npm run test:access-control-policies` passed 12/12, including all roles and missing actor with `RBAC_ACTIVE=false`; `npm run check` (ESLint and TypeScript) passed. Route wiring and public/internal projection behavior were statically reviewed. No catalog store, DB, payment, order, or shipping code was inspected or changed.
- **Limits:** no live Next route, catalog source, production runtime, or anonymous HTTP request was exercised. GET and policy validation are tested separately; there is no request-level composition test proving the bootstrap anonymous local exception or production-like rejection. Data exposure remains a conditional finding; downstream effects of catalog archive remain deferred to the final persistence phase.

## Affiliate link authorization follow-up (2026-11-04)

- **Finding:** `canManageAffiliateLinksActor` and `canReadAffiliateWorkspaceActor` accepted any actor when RBAC was disabled. The affiliate links GET/POST and activate/pause handlers relied on those policies; mutations could therefore be reached by non-affiliate roles in legacy mode. Deploy-time exposure is not established by this code-only audit.
- **Correction:** both policies now require `affiliate` or `platform_admin` in every mode. The four private link endpoints return `401` for a missing actor; non-allowlisted actors receive `403`; affiliate ownership checks and platform-admin scope remain unchanged.
- **Boundary:** affiliate conversion registration, revenue calculations, stores, payments, orders, shipping, DB, and persistence were not edited. The GET projection itself was not changed; role gating protects it.
- **Validation:** access-control policy suite passed 13/13 including all roles and null actor with `RBAC_ACTIVE=false`; `npm run check` and scoped `git diff --check` passed. Independent triage agents converged on the RBAC-off role bypass. Route wiring was inspected statically; no route-level runtime test was added for these four wrappers.
- **Limits:** no deployment-mode verification, store read, financial metric calculation, or live HTTP exercise. Continue auditing other uncovered nonfinancial domains; payment methods and DB/persistence remain deferred.

## Privilege elevation domain boundary (2026-11-04) — deferred

- **Conditional route-layer gap:** `/api/admin/elevations` permits `finance_admin` and calls `listPrivilegeElevations` without a visible financial-domain predicate. The approve/reject routes accept an elevation ID and pass it to the mutation operation without a visible route-level domain check. This conflicts with the approved scope if the underlying source does not enforce it.
- **Evidence limit:** the elevation store and records were not inspected because DB/persistence work is reserved for the last phase. No actual nonfinancial row exposure or mutation was confirmed. Do not describe this as a proven bypass until the source boundary is checked.
- **Deferred validation:** establish a canonical set of financial elevation actions; verify finance listing excludes nonfinancial requests, approve/reject reject nonfinancial IDs before mutation, and platform_admin retains full access. Do not remove finance access wholesale as a workaround; that would break the approved financial scope.

## Operations alert domain scope and admin guard (2026-11-04)

- **Finding:** the old ops-alert guard allowed `finance_admin` and `curator` to read and mutate a combined queue containing impact-review, payout-risk, and overdue-operations alerts. The queue page is available to `finance_admin` and `platform_admin`; the route did not project per role or verify the domain of a PATCH ID.
- **Correction:** RBAC configuration is checked before actor extraction (`503` if absent); no actor is `401`; only `platform_admin` and `finance_admin` are allowed. Admin sees all three recognized domains; finance sees only the exact payout-risk action, and PATCH requires the ID to exist in that allowed action set before body parsing or state mutation. Other alert roles are denied. Overdue-alert emission now runs only for platform_admin. All normal success/error responses are private no-store.
- **Action matching:** payout alert access is exact-action, not broad prefix matching; `impact_review_notify.*` remains a family for admin only.
- **Matrix-audit guard:** RBAC-unconfigured, missing actor and wrong-role outcomes now return explicit private no-store `503`/`401`/`403` before data calls. Existing role projection is unchanged.
- **Validation limits:** focused pure role/action-scope tests passed 14/14; npm run check and scoped git diff --check passed; independent security review confirmed the domain guard changes. No handler-composition route tests or live HTTP test. No store implementation/data, DB, payment method, payout/refund logic, order, or shipping path was changed or inspected.
- **Deferred:** underlying alert/log state semantics, outbox/atomicity, and any persistence filtering were not examined. API route contracts were reconciled only to visible handler code.

## Purchase SKU gate — server boundary (2026-11-04)

- **Finding confirmed:** storefront PDP/cards consumed the approved shared purchase-disabled flag, but `POST /api/orders` did not check it. A direct authenticated customer request could continue to catalog item/variant checks and proceed with an in-stock `variantId` despite color/size SKU mapping not being verified.
- **Decision applied:** order creation now calls the shared `getProductPurchaseReadinessFailure()` immediately after customer authorization and before reading request JSON or resolving catalog items. With `canPurchase=false`, it returns `409 purchase_temporarily_unavailable`, `detail=sku_mapping_unavailable`, and `private, no-store`. The existing `inStock=false` rejection is unchanged. A later approved readiness state can pass through this guard.
- **Validation:** focused policy test passed 3/3, including blocked/unblocked helper behavior and route guard ordering; `npm run check` passed. An independent security reviewer verified placement and the unchanged stock check. No live route test was performed.
- **Boundary:** no order store, database, payment processing/method, or provider implementation was inspected or changed. Do not reopen purchase until structured color/size-to-SKU mapping has authoritative validation.

## Ops-alert request-level coverage follow-up (2026-11-04)

- Extracted `createAdminOpsAlertsHandlers(deps)` while retaining the production handler exports wired to real dependencies; route wrapper contracts are unchanged.
- Added four request-level test cases with isolated fakes: RBAC/actor ordering; admin versus finance GET projection and cache; full admin PATCH versus finance exact payout-risk ID scope and pre-parse denial; invalid visible payload without writes. The tests import the real pure ops-alert scope policy and do not import store implementations.
- `npm run test:ops-alerts-handler` passed 4/4; `npm run check` passed before the final admin-PATCH assertion; after that test-only addition, the focused suite passed 4/4 and scoped `git diff --check` passed.
- Remaining limit: Next route wrappers and CSRF wiring were not runtime-tested; no stores, DB, payout processing, or payment methods were inspected or modified.

## Dimona destination hardening (2026-11-04)

- **Finding:** `DIMONA_API_BASE_URL` previously allowed arbitrary HTTPS hosts and the client sent `DIMONA_API_KEY` to the configured host. Request payload could not select the destination; the precondition was mutable deployment/runtime configuration.
- **Correction:** only `admin.camisadimona.com.br` is accepted; HTTPS is mandatory; credentials/query/fragment remain rejected; non-default explicit ports are rejected; fetch uses `redirect: 'error'` to prevent credential-bearing redirects.
- **Evidence:** `.env.example` and the client default both specify the allowlisted hostname. The integration route is role-restricted and the provider response body is not returned to the client. No live ping or external request was made.
- **Validation:** `npm run test:dimona-client` passed 4/4 using a stubbed fetch; rejects unapproved host, HTTP, and non-default port before fetch; verifies timeout, API-key header and redirect policy on the approved host. `npm run check` and scoped `git diff --check` passed. Independent security review confirmed the port boundary.
- **Limits:** no staging/runtime configuration verified; no stores, database, payment methods, or provider call inspected/executed. Only the configured destination boundary was changed.

## Dimona admin handler guard follow-up (2026-11-04)

- **Finding:** `getActorFromRequest` throws for `/api/admin/*` when RBAC is unconfigured. The Dimona test handler previously allowed that exception to escape instead of returning an explicit service-unavailable response, and its responses lacked an explicit private cache policy.
- **Correction:** handler now fails closed with 503 when RBAC is unconfigured, 401 for no actor, and 403 for non-admin before ping; all handler responses set `Cache-Control: private, no-store`. The connectivity test remains restricted to `platform_admin` and logs the generic ping outcome.
- **Validation:** `test:admin-dimona-test-handler` uses fake dependencies to cover RBAC/actor/role guards, success/failure outcomes, audit call shape, and no-store headers. No external ping or integration-log store was accessed; database and payment work remain deferred.

## Supplier intelligence admin guard (2026-11-11)

- **Finding:** the handler delegated RBAC configuration failure to `getActorFromRequest`, which throws for `/api/admin/*`; no explicit unavailable response was produced. With RBAC configured but no actor, the route returned `403`, conflating missing authentication with role denial.
- **Correction:** the handler now returns private no-store `503` when RBAC is not configured, `401` when there is no actor, and `403` for roles outside the existing `platform_admin`/`finance_admin` allowlist. Authorization completes before the aggregation dependency is called. Existing financial and operational projections were preserved.
- **Contract:** `docs/API_CONTRACTS.md` now specifies the three guard outcomes.
- **Validation:** `test:admin-supplier-intelligence-handler` uses a fake aggregation function and covers guards, no-store headers, filter trimming, and exact finance/admin projections. No aggregator, store, database, or payment implementation was inspected or invoked.

## Recorte administrativo e aceite de artista — verificacao read-only (2026-11-11)

- **Administracao:** inventario de `app/api/admin` apos as correcoes nao encontrou outro handler totalmente nao financeiro fora de cadastro, matrix-audit e supplier-intelligence. ImpactReview e misto, pois inclui revisoes financeiras; cockpit, elevacoes, alertas mistos, payouts e conectores seguem os limites ja registrados. Isto fecha somente o recorte administrativo desta fase, nao a auditoria do projeto.
- **Termo de artista:** `POST /api/terms/accept` deriva `artist_base` do papel e responde `409 term_not_published` antes de registrar aceite; `isTermPublished` nao inclui esse termo. `POST /api/artworks` injeta a mesma guarda e o handler responde `403 term_not_published` antes da criacao. O cadastro distingue regras gerais do termo especifico ainda indisponivel. A decisao de suspender aceite e submissao esta aplicada nas entradas diretas revisadas.
- **Limites:** revisao estatico/read-only e independente, sem request de runtime, store, banco ou pagamento. Conteudo legal versionado segue ausente. A prova de CSP e rate limiting servidos depende de URL/plataforma de staging, solicitadas ao usuario; nao inferir a configuracao externa do codigo local.

## Aceites `consumer_base` e `industry_base` sem instrumento identificado (2026-11-11)

- **Fato no codigo:** `lib/term-publication.ts` marca os dois tipos como publicados. Cadastro, edicao de cadastro e `POST /api/terms/accept` podem registrar o tipo e a versao de `normalizeTermVersion`, que aceita valor de ambiente ou `v1`. O checkbox de cadastro envia ambos os links para `/policies`, sem exibir tipo ou versao; essa pagina apresenta politicas operacionais da loja e nao identifica instrumentos separados para `consumer_base` ou `industry_base`.
- **Inferencia e limite:** as regras de comprador em `/policies` podem ter sido pretendidas como base de `consumer_base`, mas nao existe vinculo de versao demonstrado. Nao foi encontrado texto especifico da industria no conjunto de paginas revisado. Isto nao e parecer juridico nem prova de inexistencia de documento fora do repositorio.
- **Impacto da decisao:** suspender a publicacao de `industry_base` preservaria cadastro, mas impediria novas acoes de campanha do gestor que exigem aceite vigente. Suspender `consumer_base` impediria novos aceites especificos e afetaria a elegibilidade futura de pedidos; o pedido ja tem bloqueio de SKU nesta fase. Como a mudanca afeta jornadas comerciais, foi solicitada regra humana antes de alterar os gates. Nenhum store, banco ou meio de pagamento foi inspecionado ou alterado.

## Suspensao aprovada dos aceites especificos (2026-11-11)

- **Decisao humana:** suspender `consumer_base` e `industry_base` ate publicar textos aprovados e versionados, como ja ocorre com `artist_base`.
- **Implementacao:** `isTermPublished` retorna falso para os tres tipos. Assim, `/api/terms/accept` responde `409 term_not_published` antes de registrar aceite, e os cadastros nao registram aceite especifico. O checkbox de cadastro continua reservado as regras gerais da loja, com aviso distinto para ALMA, FAROL e SOPRO. O helper de erro de campanhas explica a suspensao de `industry_base` no lugar de sugerir falta de permissao.
- **Gates confirmados em codigo:** acoes de campanha do gestor usam `registrationActionErrorResponse`, que rejeita `industry_base` nao publicado antes das mutacoes. Envio de obra por artista segue bloqueado. O pedido consulta `consumer_base` apenas quando `TERMS_ENFORCE_CONSUMER` esta ativo; com a flag desligada, a suspensao do aceite nao e por si um gate de pedidos. O controle de compra e a configuracao publicada ficam para a fase final de pedido/pagamento. Nao foi inferido valor de ambiente.
- **Limite:** nenhum texto legal foi criado; revisao de conteudo aprovado e publicacao versionada permanecem pendentes. Nenhum store, schema, banco, meio de pagamento ou provedor foi alterado.
- **Validacao local:** avaliacao isolada de `isTermPublished` confirmou `false` para os tres tipos; `npm run check` e revisao independente dos guards passaram. A copia para cliente foi ajustada para nao afirmar bloqueio universal de pedidos quando `TERMS_ENFORCE_CONSUMER` estiver desligado. Nao houve teste de runtime, requisicao real ou verificacao do valor publicado da flag.

## Ativacao de campanha exige ImpactReview aprovada (2026-11-11)

- **Achado no handler:** `POST /api/campaigns/:id/approve` bloqueava review pendente/rejeitada, mas permitia `latestReview=null` para `pending_review` e `paused`. Uma falha parcial de submissao pode deixar campanha pendente sem review; a aprovacao posterior poderia contornar governanca.
- **Decisao humana:** exigir ImpactReview existente e aprovada tanto na primeira ativacao quanto na reativacao, sem excecao automatica para campanhas legadas.
- **Correcao:** ausencia retorna `409 invalid_transition` com `detail=impact_review_required`; ultima review nao aprovada continua bloqueada. O gate ocorre antes da verificacao de produto publicado e da transicao. A tela oculta a acao de ativar sem governanca aprovada e indica regularizacao; erro de requisicao recebe mensagem especifica. Papel, ownership e demais estados nao foram ampliados.
- **Validacao:** suite request-level com dependencias falsas passou 17/17, incluindo ausente em `pending_review` e `paused` e status pendente sem write; `npm run check` e revisao independente passaram. Runtime e stores nao foram exercidos.
- **Adiado:** reconciliar campanhas legadas ou parcialmente submetidas sem review exige desenho de recuperacao/atomicidade na fase final de persistencia. Nenhum store, banco ou pagamento foi alterado.

## Triagem de cobertura nao financeira (2026-11-11)

- **Escopo seletivo:** close de campanhas e GET/POST de tickets nao trouxeram novo achado elegivel. A resposta de rejeicao de campanha, analisada em seguida, expunha orçamento a curadoria e foi corrigida na entrada abaixo. Esta triagem nao equivale a prova de cobertura completa do repositorio ou de runtime.
- **CI versionado:** todos os scripts `test:*` do `package.json` estao referenciados em `quality-and-smoke.yml`; o workflow tambem chama `check` e `build`. A execucao remota do workflow nao foi observada nesta triagem.
- **Ponteiros ja registrados:** cockpit administrativo mistura dados financeiros/operacionais; paginacao e minimizacao da lista de tickets dependem de store. Ambos permanecem reservados conforme entradas anteriores, sem nova inspecao de dados ou implementacao.
- **Proxima evidencia externa:** URL/plataforma de staging foi solicitada para verificar CSP e rate limiting efetivamente servidos. Textos aprovados/versionados dos termos especificos continuam ausentes no repositorio revisado. Nenhum store, banco ou pagamento foi aberto.

## Projecao da resposta de rejeicao de campanha (2026-11-11)

- **Achado P2:** `POST /api/campaigns/:id/reject` devolvia o registro integral de campanha apos sucesso, incluindo `budget` para `curator`, embora a politica de leitura desse papel oculte esse campo.
- **Correcao:** o handler agora usa `campaignStatusSuccessPayload(result.campaign, actor)`, a mesma projecao por ator das respostas de approve/pause. A rota injeta o helper existente; nenhum papel ou transicao foi alterado.
- **Validacao:** teste focado de rejeicao passou 6/6 e confirma chamada da projecao com o ator curador e resposta sem orçamento; a politica real de projecao ja tem cobertura em `test:access-control-policies`. `npm run check`, diff check e revisao independente passaram.
- **Limites:** nao houve requisicao Next em runtime nem consulta a store; nenhum banco, persistencia ou pagamento foi inspecionado ou alterado.

## Escopo dos GETs operacionais de campanha com RBAC desativado (2026-11-11)

- **Achado P2 no codigo:** `GET /api/campaigns`, `GET /api/campaigns/:id` e `GET /api/campaigns/:id/products` condicionavam os guards a `isRbacActive()`. Com RBAC desligado, ator ausente podia receber dados operacionais; a lista tambem removia o filtro `createdBy` de `community_manager` e a politica `canReadCampaign` aceitava todos os registros. A projecao anonima retirava `budget`, mas expunha outros campos e governanca. A acessibilidade de algum ambiente publicado e a presenca efetiva de registros nao foram verificadas.
- **Correcao:** os tres GETs exigem ator e escopo em qualquer modo; `canReadCampaignWorkspaceActor` e `canReadCampaign` preservam allowlist de papel e ownership sem bypass legado. A lista sempre limita o gestor a seu `createdBy`. A rota distinta `/api/campaigns/:id/public` nao foi alterada.
- **Validacao:** `test:access-control-policies` passou 15/15 com caso de RBAC desativado para anonimo, papel indevido, dono e nao dono; `npm run check`, diff check e revisao independente passaram. Nao houve teste de composicao dos GETs em Next nem verificacao de runtime/store.
- **Limites:** nenhuma store, banco, persistencia ou meio de pagamento foi inspecionado ou alterado. A lacuna ja registrada de leitura somente do orcamento por `finance_admin` requer DTO dedicado; liberar a leitura operacional inteira nao seria coerente.

## Escopo de producao com RBAC desativado (2026-11-11)

- **Achado condicional de alta severidade:** os handlers de `/api/production-jobs` exigiam ator, mas os predicados `canAccessProductionWorkspace`, `canReadProductionOrder` e `canMutateProductionOrder` retornavam true para qualquer ator reconhecido quando RBAC estava desativado. Isso abria as tres leituras operacionais e os POSTs de criacao, inicio e envio para papeis indevidos; a efetiva leitura/mutacao dependia de registros e estados. Nao houve bypass anonimo nem prova de exposicao em deploy.
- **Correcao:** removidos os atalhos de RBAC desativado dos predicados de workspace, escopo global, supplier exclusivo, leitura e mutacao. `production_operator`/`platform_admin` conservam escopo global; supplier conserva somente pedido com todos os itens seus. Os papeis de criacao definidos anteriormente nao foram alterados.
- **Validacao:** `test:access-control-policies` passou 16/16 com caso de RBAC desativado para ator ausente, papeis indevidos, operador/admin, fornecedor proprio, alheio e pedido misto. `npm run check`, diff check e revisao independente passaram. Nao houve teste composto das rotas em Next ou runtime publicado.
- **Limites:** nenhuma store, banco, persistencia, pagamento ou processamento de envio foi inspecionado ou alterado. Outras politicas legadas permissivas sob RBAC desativado nao foram generalizadas nesta correcao.

## Cache do status operacional do pedido e timeline condicional (2026-11-11)

- **Achado P2 de hardening:** `GET /api/orders/:id/status` devolvia status, itens, rastreio e, para cliente/admin, status de pagamento e timeline, sem politica explicita de cache. Isso nao prova armazenamento indevido por navegador ou intermediario.
- **Correcao:** as duas respostas de sucesso agora usam `PRIVATE_NO_STORE_HEADERS`; papel, ownership e payload nao foram alterados. `GET /api/shipments/:orderId` ja aplicava essa politica.
- **Achado condicional adiado:** `buildOrderOperationalView` seleciona na timeline eventos cujo `entity_id` coincide com o pedido OU cujo `reason` e `order.paid`. Se houver eventos com essa razao para outros pedidos, nomes e horarios aparecem na timeline do cliente autorizado. A vinculacao efetiva desses registros depende da fase final de pagamentos/persistencia; nao inferir a estrutura dos eventos. Depois, restringir a selecao ao pedido comprovado sem perder seu evento de pagamento legitimo.
- **Limites:** verificacao de cache no codigo, `npm run check` e diff check; runtime, navegador e CDN nao verificados. Nenhuma store, banco ou processamento de pagamento foi inspecionado ou alterado.

## Acao de criar fila na carteira do fornecedor (2026-11-11)

- **Lacuna confirmada:** o POST existente de `/api/production-jobs` permite fornecedor com pedido pago exclusivamente seu, mas o unico consumidor de interface era a tela administrativa. `/supplier/orders` ja recebe `hasSingleSupplierOwnership`, status do pedido e status de producao, sem expor dados de outros fornecedores.
- **Correcao localizada:** a carteira exibe `Criar fila de producao` somente para pedido proprio exclusivo em `paid` e sem job indicado; a API permanece a autoridade de papel, escopo e estado. A acao serializa chamadas, trata 201 criado/200 reutilizado, distingue 409/401/403/CSRF e orienta consultar a fila quando o resultado for ambiguo. Apos sucesso confirmado, preserva o controle focado como acesso a fila e identifica o pedido para tecnologia assistiva.
- **Validacao:** `npm run check` e diff check passaram; revisao independente identificou e motivou ajustes de confirmacao, recuperacao e foco. Nao houve teste de navegador, pedido real ou request de runtime.
- **Limites:** `production_operator` continua sem superficie propria de descoberta de pedidos pagos; um campo manual de ID sem fonte operacional nao foi adicionado. A carteira depende da projecao existente de `/api/orders`, mas o POST continua idempotente/reutiliza o job. Nenhum store, banco, meio de pagamento ou outbox foi alterado.

## Teste deterministico dos limites temporais de sessao (2026-11-11)

- **Lacuna de cobertura:** os testes de expiracao e tolerancia futura usavam apenas `Date.now()` real e valores afastados do limite; nao capturavam regressao de um segundo nos predicados assinados.
- **Correcao de teste:** novo subteste fixa o relogio apenas durante o caso, restaura-o em `finally` e verifica expiracao em `now`/`now+1` e emissao futura em `now+60`/`now+61`. A implementacao de sessao nao mudou.
- **Validacao:** `npm run test:session-token` passou 12/12; `npm run check` e diff check passaram; revisao independente confirmou que os quatro tokens atendem ao TTL e isolam os limites. CI remoto nao foi observado.
- **Limites:** o harness existente transpila TS com resolucao manual de alias; nao prova integracao de rota Next, drift real de relogio ou configuracao publicada. Nenhum store, banco ou pagamento foi examinado.

## Smoke de paginas publicas e build administrativo (2026-11-11)

- **Lacuna de QA:** o workflow consultava `/`, `/shop`, `/product/1` e `/checkout` apenas com `curl -fsS`, que nao comprova HTTP 200 exato nem conteudo da pagina. `/journal`, `/help-center` e `/quem-somos` nao estavam no smoke do CI; suas paginas usam conteudo local. `/category/autoral` consulta catalogo publicado e fica fora deste recorte independente de persistencia.
- **Correcao:** `qa:public:smoke` consulta as tres rotas publicas com redirect manual, timeout de 10 segundos, status 200 exato e marcador proprio no HTML. O workflow executa o script apos as verificacoes existentes. Em `next dev` local, as tres rotas passaram com HTTP 200 e marcadores presentes.
- **Falha de build encontrada:** `npm run build` compilou e passou lint/typecheck, mas o prerender de `/admin` lancou `rbac_required_in_public_environment` porque o layout avaliava RBAC antes de consumir a sessao da requisicao. O layout agora declara `dynamic='force-dynamic'`, preservando a ordem dos guards. No build seguinte, `/admin` deixou de falhar e o processo avancou ate `/`, onde parou com `mysql_runtime_initialization_failed`.
- **Seguranca/validacao:** em Next dev, `RBAC_ACTIVE=false` e GET `/admin` retornaram 500 com `rbac_required_for_admin_environment`; com RBAC ativo e sem sessao, retornou 307 para `/login`. `npm run check`, diff check e revisoes independentes passaram. O smoke novo ainda nao foi exercitado em `next start` nem no CI remoto porque o build completo parou em `/`.
- **Adiado:** diagnosticar `mysql_runtime_initialization_failed` exige abrir a configuracao/implementacao de persistencia e pertence a fase final de banco de dados. Nenhum schema, store, metodo de pagamento ou provedor foi alterado nesta onda.

## Estado de topico durante busca na Central de Ajuda (2026-11-11)

- **Achado P3:** a busca exibia resultados de todos os topicos, mas o topico selecionado antes da busca permanecia visualmente ativo e com `aria-pressed=true`, comunicando um filtro que nao governava o resultado.
- **Correcao:** `selectedCategory` e nulo durante busca e controla de forma unica `aria-pressed`, fundo/borda/texto, icone e seta. `activeCategory` permanece salvo para restaurar a selecao quando a busca for limpa; clicar em outro topico limpa a busca e seleciona esse topico.
- **Validacao:** `npm run check`, diff check e revisao independente estatica passaram. O navegador automatizado estava indisponivel; nao houve teste manual de teclado ou leitor de tela. O anuncio de zero resultados permanece como verificacao condicional de tecnologia assistiva, sem falha comprovada nesta onda.
- **Limites:** nenhuma store, banco, pedido ou pagamento foi inspecionado ou alterado.

## Triagem residual de layouts e APIs nao financeiras (2026-11-11)

- **Layouts privados:** fora de `/admin`, os layouts de papeis inspecionados sao client e nao repetem o guard que lancava erro antes da leitura da requisicao durante prerender. `RoleNamespaceGuard` retorna `null` ate sessao pronta, autenticacao e papel permitidos; nao se confirmou montagem antecipada de filhos nem exposicao de dados no recorte. Isto nao substitui autorizacao server-side dos endpoints nem prova ausencia de risco em todas as paginas.
- **APIs residuais:** o inventario seletivo nao encontrou novo ajuste independente e seguro de banco/pagamento entre as rotas nao financeiras ainda nao tratadas. `PATCH /api/auth/session/active-role` conserva papeis do token assinado sem consultar revogacao posterior; a lacuna ja registrada depende de identidade persistida. Limitacao de frequencia de login depende de controle compartilhado/infraestrutura e evidencia de staging. Os atalhos RBAC remanescentes vistos nesta triagem pertencem a conversao, status de pagamento, bootstrap ou provedor e ficam nas fases correspondentes.
- **Evidencia e limite:** revisoes independentes somente leitura de layouts, guard compartilhado e rotas selecionadas; nenhuma execucao de runtime ou store. Nao declarar a auditoria completa a partir desta triagem negativa. A validacao externa de CSP/rate limit, textos legais versionados e teste de navegador acessivel ainda falta; banco e meios de pagamento continuam reservados para a fase final.

## Snapshot de resposta ambigua do suporte (2026-11-11)

- **Achado P2:** `SupportOrderContextPage.handleReply` guardava em `ambiguousReply` a frase de erro do `catch`, pois uma variavel local `message` sombreava o texto submetido. A reconciliacao comparava essa frase com novas mensagens do ticket e nao reconhecia uma resposta que tivesse sido gravada apos falha de rede/5xx. Isso podia levar o operador a liberar reenvio duplicado. A entrada historica que descrevia a reconciliacao como corrigida nao cobria este ponto de captura.
- **Correcao:** o texto submetido agora tem o nome `submittedMessage` e e usado no POST, na contagem UTF-8 do JSON e no snapshot ambiguo. A mensagem de feedback do `catch` permanece separada. O contrato e o escopo do ticket nao mudaram.
- **Validacao:** a suite pura de reconciliacao passou 5/5; `npm run check`, diff check e revisao independente do trecho passaram. A suite testa a comparacao quando recebe snapshot correto; nao executa o componente nem prova a captura por evento de navegador. Esta foi conferida estaticamente, sem runtime ou pedido real.
- **Triagem publica paralela:** a hipotese de conteudo encoberto no link `/policies#trocas-e-devolucoes` foi retirada apos conferir altura do cabecalho recolhido e padding da secao; nenhum heading/cartao encoberto foi comprovado. Navegacao direta por hash nao foi reproduzida em browser. Nenhum patch visual foi feito.
- **Limites:** nenhuma store, banco ou meio de pagamento foi inspecionado ou alterado.

## Cobertura das transições de links de afiliado (2026-11-11)

- **Lacuna:** as rotas `POST /api/affiliate/links/:id/activate` e `/pause` tinham proteção de origem, papel e ownership, mas não havia teste focado da composição dessas regras com transição e auditoria. O mesmo fluxo estava duplicado nos dois arquivos, variando apenas direção e ação auditada.
- **Correção de estrutura e evidência:** um handler compartilhado mantém o fluxo já autorizado; cada rota injeta dependências e sua transição. A suíte executa as duas rotas transpiladas com a política real de papel em RBAC desativado e o helper real de mesma origem. Identidade, consulta/atualização de link e auditoria são simuladas. Os testes cobrem ausência/violação de origem, anonimato, papel inadequado, propriedade, override do admin, não encontrado, conflito, reutilização, cache privado e evento de auditoria.
- **Validação:** `npm run test:affiliate-link-status-handler` passou 10/10; `npm run check`, diff check direcionado e revisão independente passaram. O script foi conectado ao workflow de qualidade.
- **Limite:** não houve execução no runtime Next publicado, cookie real, store, concorrência persistida nem CI remoto. Conversão, atribuição, receita, banco e pagamentos continuam reservados para a fase final.

## Contrato de contexto de suporte e triagem de mutações (2026-11-11)

- **Divergência documental:** o exemplo de sucesso de `GET /api/support/orders/:orderId/context` omitira `ok: true` e só mostrava objetos para `production` e `shipment`. O handler inclui `ok: true` e retorna `null` para cada uma das duas projeções quando ausente. O contrato foi corrigido sem alterar a rota.
- **Triagem de segurança, resultado negativo:** revisão read-only de entry points de mutação em auth, artworks, catálogo, campanhas, tickets, termos, production-jobs, links de afiliado e administração não financeira não confirmou nova ausência de proteção de origem ou autorização. Candidatos com guarda delegada foram conferidos no handler. Isso não prova todos os caminhos de runtime nem cobre stores, conversões, pedidos ou pagamentos.
- **Validação:** comparação direta entre o contrato e a projeção do handler; diff check direcionado. Nenhum teste ou runtime foi necessário para a correção apenas documental. Navegador acessível e staging permanecem sem prova.
- **Contratos de campanhas, resultado negativo:** criação, submissão, produtos, leituras, transições, rota pública e aprovação foram comparados de forma seletiva com entry points/handlers; nenhuma nova divergência relevante foi confirmada. A leitura de orçamento por `finance_admin` já é pendência registrada. Sem stores ou runtime, esta triagem não certifica o domínio completo.

## Contrato de transições de catálogo e revisão de obras (2026-11-11)

- **Achado:** `publish` e `ready` documentavam corpo objeto opcional com apenas `reason`, mas seus validadores ignoravam chaves extras e tratavam JSON `null` explícito como corpo ausente. O consumidor de interface conhecido envia somente `{ reason }`; os scripts QA examinados também usam apenas `reason`. Clientes externos não foram inventariados.
- **Correção:** os dois handlers usam `hasOnlyKeys` já existente e distinguem corpo realmente ausente (`undefined`) de JSON `null`. Chave extra ou `null` retorna `422 validation_error` antes de consultar o item. Empty body e objeto com `reason` continuam válidos.
- **Contrato de `unpublish`:** a rota já limitava JSON a 16 KiB e convertia corpo excessivo em `413 payload_too_large` e JSON inválido em `422 validation_error`; a tabela e a descrição agora refletem isso. Nenhuma mudança na rota.
- **Validação:** testes request-level focados de publicação 10/10 e promoção a ready 8/8 passaram, incluindo rejeição de chaves extras e `null` antes de leitura. `npm run check` e diff check direcionado foram executados; revisão independente do resultado final registrada nesta onda. Os testes usam dependências falsas e não exercem stores, runtime Next ou consumidores externos.
- **Obras, resultado negativo:** GET/POST e três ações de revisão foram comparados seletivamente com contrato, handlers e testes; nenhuma divergência relevante foi confirmada sem consultar persistência.

## Leitura de job de produção e contrato de envio (2026-11-11)

- **Achado de autorização:** `GET /api/production-jobs/:id` consultava job e pedido antes de checar escopo, sem o guard de workspace presente nas rotas de lista e busca por pedido. Um papel autenticado fora da produção recebia `404` para ID inexistente e `403` para ID existente, revelando existência de job. O contrato já limitava a leitura a operador, fornecedor no próprio pedido e admin.
- **Correção:** `canAccessProductionWorkspace(actor)` é chamado após autenticação e antes de `getProductionJobById`. Papéis indevidos recebem `403` sem leitura para ambos os tipos de ID; `canReadProductionOrder` continua verificando o pedido do fornecedor. Resposta autorizada e cache não mudaram.
- **Contrato de envio:** `POST /api/production-jobs/:id/ship` já limitava JSON a 16 KiB e retornava `413 payload_too_large` ou `422 validation_error` para JSON malformado. A seção contratual agora lista esses casos. Start e GET de envio foram comparados seletivamente, sem novo desvio confirmado.
- **Validação:** `test:production-job-detail-handler` passou 2/2, executando rota transpilada e política real com fontes de job/pedido/despacho simuladas; `npm run check`, diff check e revisão independente passaram. Teste foi conectado ao workflow. Não houve runtime Next, cookie real, store, CI remoto, banco ou pagamento.

## Identidade/sessão e classificação de campanhas (2026-11-11)

- **Triagem de contratos, resultado negativo:** login, cadastro, sessão, troca de papel ativo e GET/PATCH do próprio cadastro foram comparados seletivamente com rotas, helpers de validação e consumidores conhecidos. Origem, limites de corpo, cookies, respostas, papel assinado, e-mail imutável e allowlists não trouxeram nova contradição consequente no recorte. Não houve runtime ou store nesta verificação.
- **Ponteiro para persistência:** `POST /api/auth/register` cria identidade antes de upsert do cadastro, append de auditoria e aceite condicional. Falha posterior pode deixar a identidade sem o restante e tornar retry um `409 email_already_exists`. A ocorrência não foi reproduzida; atomicidade/recuperação ficam para a fase final, sem examinar stores agora.
- **Documento desatualizado corrigido:** `docs/API_ROUTE_CLASSIFICATION.md` ainda dizia que leituras operacionais de campanhas só aplicavam escopo com RBAC ativo. Os GETs de lista, detalhe e produtos agora exigem ator e ownership em qualquer modo, conforme código e teste de política já registrados. A classificação foi alinhada sem mudança de runtime.

## Prova de bloqueio do aceite específico de termos (2026-11-11)

- **Lacuna de evidência:** `POST /api/terms/accept` e `lib/term-publication.ts` indicavam suspensão de `artist_base`, `consumer_base` e `industry_base`, mas não havia teste focado da rota garantindo o `409` antes de gravar.
- **Prova adicionada:** teste da rota transpilada com helpers reais de mesma origem, leitura JSON, cache e publicação; ator, gravação e versão (inalcançável com termos suspensos) são simulados. Artista, cliente e gestor recebem `409 term_not_published`, `private, no-store` e nenhuma chamada de gravação. Origem ausente/externa, `sec-fetch-site` cruzado, anonimato, papel sem mapeamento, corpo inválido ou acima de 2 KiB também falham antes de gravar.
- **Validação:** `test:terms-accept-handler` passou 3/3; `npm run check`, diff check e revisão independente passaram. Script conectado ao workflow. Não houve mudança na rota, store, cookie real, runtime Next ou CI remoto. Quando algum termo for publicado, o caminho de sucesso e mapeamento papel→termo exigirão nova prova com texto aprovado.
- **Inventário de próximo risco:** entre 85 arquivos `app/api/**/route.ts`, nenhuma família não financeira inteira sem revisão foi identificada por comparação de rotas e histórico. A outra lacuna de prova focada é `GET /api/admin/matrix-audit`, que pode ser testada com fontes falsas. Isso não certifica exaustividade dos handlers ou runtime.

## Prova do escopo da auditoria administrativa de matriz (2026-11-11)

- **Lacuna de evidência:** `GET /api/admin/matrix-audit` tinha contrato e QA dependente de servidor, mas não teste focado da composição de papel, ordem de consultas e projeção. O handler foi revisado sem abrir os stores e não se confirmou desvio de código.
- **Prova adicionada:** suíte executa a rota e o handler transpilados com `isRbacConfigured` real; ator, listas e avaliação de completude são simulados. RBAC não configurado retorna `503` antes de obter ator; ator ausente `401` e papéis suporte/finanças/cliente `403` sem consultas. Curadoria consulta somente catálogo e não recebe `registrationDrift` nem contagem de cadastros. `platform_admin` consulta cadastro com `limit:500`, recebe ambas as projeções mínimas e não recebe e-mail bruto. Sucessos usam `private, no-store`.
- **Validação:** `test:admin-matrix-audit-handler` passou 3/3; `npm run check`, diff check e revisão independente passaram. Script conectado ao workflow. O teste não prova cookie real, stores, cálculo real de completude, runtime Next nem CI remoto.

## Central de Ajuda no Chromium local (2026-11-11)

- **Evidência de runtime:** servidor `next dev` em loopback respondeu HTTP 200 em `/help-center`. O Chromium headless local, via Playwright já instalado, verificou busca sem resultado, nenhuma categoria com `aria-pressed=true` durante busca, mensagem visível em `role=status` não ignorado na árvore de acessibilidade, contagem de respostas em região `aria-live=polite`, FAQ aberto por Enter com alvo `aria-controls` presente e fechado por Espaço, e categoria restaurada ao limpar a busca. O processo local foi encerrado.
- **Diagnóstico do harness:** uma digitação antes da hidratação React e um seletor que incluía botão do Header produziram falhas do script temporário; aguardar o carregamento e restringir a busca ao `main` mostrou o comportamento correto. A inspeção do nó `status` confirmou o texto como filho na árvore AX, embora o nó pai não tivesse nome acessível próprio. Nenhum patch de produto foi justificado.
- **Limite e revisão:** revisão independente não encontrou defeito no recorte. Árvore AX e texto do DOM não provam anúncio por NVDA/JAWS/VoiceOver; focar diretamente um FAQ não testa percurso completo por Tab nem indicador visual de foco. Teste em desktop/headless, sem mobile, CI, build de produção, stores ou pagamento. O script temporário foi removido; esta é evidência local observada, não gate permanente.

## Navegacao publica por teclado no Chromium local (2026-11-11)

- **Achados P2:** no desktop, Escape deixava o menu de catalogo aberto porque `group-focus-within` o mantinha visivel enquanto o gatilho conservava foco. No mobile, a animacao de saida com `AnimatePresence mode="wait"` mantinha links da secao Shop focaveis apos ativar Sobre nos. Em tablet touch com layout desktop, o segundo toque no gatilho nao fechava o menu.
- **Correcao:** a visibilidade e a capacidade de foco do menu desktop agora seguem `isCatalogMenuOpen`; Escape fecha o menu e devolve foco ao gatilho. Hover abre apenas com mouse; toque alterna abrir/fechar e o teclado preserva reabertura por Enter. A troca de secao mobile desmonta imediatamente a navegacao anterior e conserva a animacao de entrada da nova secao.
- **Validacao:** Chromium headless local em `/help-center` confirmou Tab para link do catalogo, Escape no gatilho e no link, reabertura por Enter, retorno de foco da busca, troca mobile em ambos os sentidos sem foco em links antigos, Escape no dialogo mobile e ausencia de overflow horizontal em 390 px. Um segundo recorte em 900 px touch confirmou primeiro toque abre, segundo fecha, toque fora permanece fechado, e regressao de teclado/hover desktop. Assercoes locais passaram; ESLint direcionado e `npm run typecheck` passaram. Os scripts temporarios foram removidos apos o registro.
- **Aprendizado do gesto touch:** no Chromium touch, `pointerleave` ocorreu antes de `click`; um marcador manual de `pointerdown` podia ficar preso quando o gesto terminava fora do botao. A versao final elimina esse marcador: `:focus-visible` identifica abertura por foco de teclado, e o evento `click` distingue teclado, mouse e toque. A regressao final incluiu arrasto iniciado no gatilho e solto fora dele.
- **Limites:** teste local em uma largura mobile, uma largura tablet e um navegador; nao comprova leitor de tela real, percurso completo por Tab, build de producao, CI remoto, staging, stores, banco ou pagamentos. A revisao estatica independente identificou os dois pontos iniciais e o risco de marcador obsoleto; a revisao final nao encontrou outra regressao concreta e nao modificou arquivos.

## Resposta ambigua do cliente no Chromium local (2026-11-11)

- **Risco sob prova:** a reconciliacao de resposta em `/account/support` tinha teste puro, mas a captura do rascunho, bloqueio de reenvio e atualizacao do componente ainda nao tinham prova de navegador. Uma falha poderia duplicar a resposta apos erro de rede/5xx.
- **Prova:** em `next dev`, Chromium headless abriu `/account/support` com sessao, cadastro, pedidos e tickets interceptados. O POST enviou o texto esperado e devolveu 500 em dois cenarios. Antes do refresh, a lista e o formulario de resposta estavam ocultos, impedindo reenvio imediato. Quando o GET seguinte trouxe a nova mensagem, a UI reconheceu o envio, apagou o rascunho e nao repetiu o POST. Quando o GET manteve somente a mensagem antiga, a UI preservou o rascunho, mostrou o aviso de incerteza e manteve o envio bloqueado ate liberacao explicita do cliente. Cada cenario fez um POST e dois GETs da lista.
- **Resultado:** as assercoes locais passaram; nenhuma mudanca de produto foi justificada. O script temporario foi removido depois da prova. O teste nao usou store ou banco.
- **Limites:** mocks de navegador nao provam cookie real, handler, gravacao, ordem entre varias abas, reload, atraso de leitura, CI remoto ou producao. Somente HTTP 500 foi simulado, sem queda real de rede. O caminho de abertura ambigua de novo chamado nao foi exercido nesta prova. Revisao independente confirmou a cobertura apos assercoes adicionais.

## Ancora de trocas e devolucoes no Chromium local (2026-11-11)

- **Achado P2 de navegacao:** os links do Footer e da area de devolucoes apontavam para `/policies#trocas-e-devolucoes`, mas o alvo ficava sob o Header fixo. Em acesso direto, o primeiro titulo de cartao comecava sob o Header; ativar o link do Footer por Enter mantinha o foco no Footer e o Tab seguinte seguia para outro link de la. A secao nao tinha titulo proprio.
- **Correcao minima:** `app/policies/page.tsx` torna a secao focalizavel pelo fragmento, nomeia-a por um novo titulo `h2` e usa scroll margin responsiva para expor o titulo abaixo do Header. Os tres titulos de cartoes passaram a `h3`, preservando a aparencia e a hierarquia. Nenhuma regra legal foi alterada.
- **Validacao:** acesso direto e Enter no link do Footer em Chromium headless local passaram em 390, 900 e 1280 px. O foco foi para a secao, o titulo ficou pelo menos 8 px abaixo do Header e o Tab seguinte seguiu para o primeiro link posterior ao destino, nao para o Footer. A hierarquia 1 `h2` + 3 `h3` foi conferida no DOM. ESLint direcionado, `npm run typecheck`, diff check e revisao independente passaram.
- **Limites:** o link autenticado de `/account/returns` foi comparado por `href`, nao ativado em browser; o mesmo URL de destino foi exercido pelo Footer. Nao houve leitor de tela real, outros engines, build de producao, CI remoto, store, banco ou pagamento. O script temporario foi removido.

## Abertura ambigua de chamado no Chromium local (2026-11-11)

- **Risco sob prova:** a reconciliacao de criacao em `/account/support` tinha teste puro, mas faltava prova da captura do formulario e do bloqueio de reenvio apos POST com resultado incerto.
- **Prova:** Chromium headless local abriu a pagina com sessao, cadastro, pedidos e tickets interceptados. Um GET inicial retornou lista vazia conhecida; POST de criacao enviou pedido, assunto e mensagem esperados e respondeu HTTP 500. Antes da atualizacao, pedido, assunto, mensagem e botao de envio ficaram desabilitados. Cada cenario fez um POST e dois GETs de tickets.
- **Com chamado correspondente:** o GET seguinte trouxe ticket novo com pedido, assunto e mensagem identicos. A UI exibiu o ID, manteve o formulario bloqueado ate `Usar chamado encontrado`, entao descartou assunto/mensagem e liberou os campos.
- **Sem chamado correspondente:** o GET seguinte manteve lista vazia; a UI conservou assunto/mensagem e bloqueio com aviso de duplicidade ate `Liberar reenvio mesmo assim`. A liberacao preservou o rascunho. Nenhuma mudanca de produto foi necessaria. Revisao independente considerou as assercoes suficientes para esta conclusao estreita.
- **Limites:** baseline vazio; exclusao de ticket semelhante anterior depende do teste puro do helper. O navegador usou mocks e apenas HTTP 500; nao prova rede caida, cookie, handler, store, persistencia, reload, varias abas, CI remoto ou producao. O script temporario foi removido. A possibilidade de liberar reenvio mesmo apos encontrar candidato permanece comportamento explicito com alerta de duplicidade, sem nova regra assumida nesta onda.

## Evidencia de CI remoto e staging (2026-11-11)

- **CI publicado:** o GitHub retorna Quality And Smoke run `30813578204` de 2026-08-03, commit `bc2048ef6865162bc1c0171e2a82ac9d8b1aa571`, concluido com falha na etapa Install. O HEAD local ainda aponta para esse commit, mas workflow, `package.json` e lockfile possuem mudancas nao enviadas. Os logs desse job retornaram HTTP 410, portanto nao foi possivel diagnosticar a causa antiga da falha. Link: `https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/30813578204`.
- **Verificacao local delimitada:** `npm ci --dry-run --ignore-scripts --offline` em diretorio temporario contendo somente copias dos manifests atuais saiu 0; o diretorio foi removido. `npm run check` passou no worktree atual. A simulacao nao instala pacotes, nao executa scripts nem comprova CI remoto ou build; nenhuma mudanca de dependencias foi feita nesta onda.
- **Seguranca servida:** `next.config.ts` declara `nosniff`, Referrer-Policy, X-Frame-Options, Permissions-Policy e HSTS condicional, sem CSP. Nao foi encontrada configuracao versionada de hospedagem nem URL de staging nas superficies inspecionadas. Login/cadastro nao mostram limitador local, mas protecao de proxy/WAF permanece desconhecida. A URL/plataforma de staging foram solicitadas para testar headers e limitacao efetiva; nao adicionar politica CSP ou rate limiter especulativo.
- **Termos:** `docs/TERMO_*_BASE.md` tem resumos marcados v1, mas nao prova aprovacao nem publicacao legivel para os usuarios. `lib/term-publication.ts` mantem o conjunto publicado vazio, conforme a decisao anterior de suspender aceite. Nao mudar esse gate sem texto aprovado.

## FAQ Quem Somos no Chromium local (2026-11-11)

- **Lacuna de evidencia fechada:** `app/quem-somos/page.tsx` ja expunha botoes com `aria-expanded`/`aria-controls` e paineis persistentes com `aria-hidden`, mas a revisao anterior era estatica. O `/journal` segue vitrine editorial estatica por decisao aprovada; nao apareceu interacao propria de maior prioridade.
- **Prova:** em `next dev`, Chromium headless exercitou os tres FAQs em 1280 e 390 px. Enter abriu e Espaco fechou cada item; o ID controlado existia, o foco permaneceu no botao, e o texto da resposta entrou/saiu da arvore AX nao ignorada conforme o estado. Nao houve overflow horizontal na largura mobile. Nenhuma alteracao de produto foi necessaria.
- **Diagnostico do teste:** a primeira comparacao AX falhou por diferenca de caixa: `text-transform: uppercase` altera o nome exposto pelo Chromium, enquanto `textContent` mantem a caixa da fonte. A comparacao final normalizou a caixa, e a inspeção do snapshot acessivel confirmou o texto. Revisao independente aprovou a conclusao delimitada.
- **Limites:** foco direto nao prova percurso completo por Tab ou indicador visual; arvore AX nao prova anuncio real por NVDA/JAWS/VoiceOver. Somente Chromium e duas larguras, sem prova de reduced motion, contraste, clique touch real, build/CI remoto, banco ou pagamentos. Script temporario removido.

## Ambiente de homologacao inexistente (2026-11-11)

- **Decisao factual do usuario:** ao ser perguntado pela URL/plataforma, informou que staging ainda nao existe. Logo, CSP, headers, HSTS e limitacao de tentativas efetivamente servidos por borda/proxy nao podem ser medidos agora. A ausencia de CSP no `next.config.ts` e de limitador local nao prova a configuracao de uma futura plataforma. Nenhuma protecao foi inventada ou declarada valida com base apenas em codigo local.

## Confirmacao de sessao apos login no Chromium local (2026-11-11)

- **Achado P2:** `app/login/page.tsx` aceitava POST 200, aguardava `refreshSession()` mas ignorava seu retorno e navegava pelo papel do JSON do POST. `UserContext.refreshSession()` retorna `null` e limpa o estado local quando GET de sessao falha ou indica ausencia. No Chromium com APIs simuladas, POST 200 + GET 500 navegou incorretamente a `/account`; POST com `customer` + sessao confirmada `artist` tambem navegou a `/account`.
- **Correcao minima:** apos o POST, login so navega se `refreshSession()` retornar um papel. Em `null`, permanece na pagina, reabilita o formulario e mostra alerta de sessao nao confirmada. Quando confirma, usa o papel da sessao para escolher destino. Nenhum contrato de API, cookie, store ou regra de permissao foi alterado.
- **Validacao:** Chromium local repetiu ambos os cenarios: sem confirmacao, nenhum acesso a rota privada e alerta visivel; com sessao `artist`, navegacao a `/artist`. Cada caso fez um POST e um GET de confirmacao. ESLint direcionado, `npm run typecheck`, diff check e revisao independente passaram. Script de browser temporario removido.
- **Limites:** interceptacoes nao provam cookie, rota/servidor reais ou recuperacao apos falha transitoria. `returnTo=/account/*` com papel nao customer ainda faz um salto pelo guard da area de conta, sem bypass confirmado; permanece fora desta correcao.

## Saida de conta ambigua no Chromium local (2026-11-11)

- **Achado P2 reproduzido:** em `/login` com sessao ativa, `UserContext.logout()` ja preservava a identidade e confirmava a ausencia de sessao apos DELETE incerto. Contudo, durante DELETE 500 seguido de GET de confirmacao atrasado, o botao `Continuar com esta conta` permanecia habilitado. O Chromium navegou para `/account` antes de concluir a verificacao da saida.
- **Correcao minima:** o botao nativo `Continuar com esta conta` fica desabilitado enquanto `isLoggingOut` for verdadeiro, assim como o botao `Entrar com outra conta`. Falha de confirmacao volta a habilitar ambos para nova tentativa; sucesso mostra o formulario de login. Nenhuma API, cookie, store ou regra de sessao foi alterada.
- **Validacao:** quatro cenarios com APIs simuladas passaram no Chromium local: DELETE 500 + GET autenticado preserva identidade, mostra alerta e libera retry; DELETE abortado + GET guest mostra formulario sem alerta; DELETE 500 + GET 500 preserva identidade e alerta; DELETE 204 mostra formulario sem GET adicional. No primeiro cenario, a verificacao ficou pendente e o botao de continuar foi confirmado desabilitado. ESLint direcionado, `npm run typecheck`, diff check e revisao independente passaram.
- **Limites:** as respostas foram interceptadas no navegador; isso nao prova cookies reais, comportamento do servidor, persistencia, multiplas abas ou ambiente publicado. O script temporario foi removido. O staging ainda nao existe.

## Descoberta de pedidos pelo operador de producao (2026-11-11)

- **Lacuna confirmada por UI e API:** `production_operator` podia criar job com `POST /api/production-jobs`, mas `/production/jobs` mostrava apenas jobs existentes e `GET /api/orders` retornava `403` para esse papel. A tela nao fornecia pedidos elegiveis nem IDs para iniciar a fila. Reutilizar a resposta geral de pedidos ampliaria dados de cliente e financeiros visiveis ao operador.
- **Contrato e correcao:** novo `GET /api/production-jobs/eligible-orders` verifica ator e papel antes da leitura e retorna somente `orderId`, `createdAt` e `itemCount` de pedidos `paid` sem job, com `private, no-store`. A fila do operador lista esses pedidos e usa o POST existente para criar/reutilizar; o POST continua a autoridade de permissao e elegibilidade. Resultado incerto e conferido por GET da fila antes de anunciar sucesso; 409 orienta atualizar a lista. Nenhum modulo de store, banco ou pagamento foi modificado.
- **Validacao:** teste de composicao da rota com politica real e fontes simuladas passou 2/2: 401/403 sem leitura, operador/admin com selecao e projecao minima. Chromium local com APIs interceptadas passou criacao 201 apos GET inicial atrasado (botao bloqueado ate a fila carregar), e POST 500 seguido de GET com job existente (reconciliacao com um unico POST). Apos sucesso, o foco foi para o status de confirmacao. ESLint direcionado, TypeScript e revisao independente passaram. O teste permanente entrou no workflow Quality And Smoke; o CI remoto ainda nao rodou nesse worktree.
- **Limites:** a consulta percorre pedidos e busca jobs por pedido sem paginacao; escalabilidade e fonte de persistencia ficam para a fase final. Acoes de iniciar/enviar podem ocorrer em paralelo com criacao e produzir respostas de lista fora de ordem; recarga corrige a visao. Mocks de navegador nao comprovam cookie, dados reais ou runtime publicado. Staging ainda nao existe.

## Percurso por Tab no Header e paginas publicas (2026-11-11)

- **Achado P2 reproduzido:** no desktop, apos rolar `/help-center`, a faixa superior do Header ficava com altura e opacidade zero, mas Tab ainda focava seus tres links `Quem Somos`, `Ajuda` e `Logistica`. Os retangulos estavam no topo da viewport apesar de a faixa estar invisivel. A revisao estatica de dois agentes identificou a hipotese; o Chromium confirmou.
- **Correcao localizada:** a faixa superior recebe `inert` e `aria-hidden` quando `isScrolled`, acompanhando o estado visual ja existente. O Header compartilhado nao perdeu seus links quando a faixa esta visivel. Em Chromium desktop, o primeiro Tab apos rolagem passou diretamente ao gatilho do catalogo; sem rolagem, o primeiro Tab continua em `Quem Somos`. Ao rolar com esse link focado, o foco deixou a faixa recolhida.
- **Percurso complementar:** Tab foi percorrido ate o rodape em `/help-center` e `/quem-somos`, em 1280 e 390 px. O primeiro controle em `main` apareceu no Tab 20 no desktop e no Tab 6 no mobile; nenhum controle oculto da aplicacao recebeu foco no percurso. Um `NEXTJS-PORTAL` sem dimensoes apareceu perto do fim, atribuivel ao ambiente de desenvolvimento, nao tratado como controle de produto. Na Central de Ajuda mobile, o input de busca mostrou borda dourada apos estabilizar a transicao de foco; `outline` permanece `none` nessa classe.
- **Lacuna separada:** nao existe mecanismo de pular a navegacao repetida para o conteudo. O Header e compartilhado entre paginas com `<main>` sem ID padronizado; definir o destino e validar todos os consumidores exige uma onda especifica. Esta verificacao cobriu duas paginas, um navegador e duas larguras; nao comprova leitor de tela real, outras rotas, staging ou build publicado. Script temporario removido; banco e pagamentos nao foram tocados.

## Salto para o conteudo no Header compartilhado (2026-11-11)

- **Lacuna confirmada e alcance:** o Header nao oferecia mecanismo para saltar seus controles repetidos; no percurso observado, o primeiro controle de `main` aparecia no Tab 20 em desktop. Dois agentes mapearam 21 consumidores diretos de `Header`, todos com `<main>` apos ele, mas sem ID comum. A nota da onda anterior sobre ausencia de salto e historica; esta onda implementou o mecanismo.
- **Correcao minima:** o primeiro controle do Header e um botao nativo `Pular para o conteudo principal`, deslocado para fora da viewport ate receber foco. Enter ou clique localiza o primeiro `<main>`, adiciona `tabindex=-1` apenas se faltava, move foco com `preventScroll`, rola descontando a altura do Header fixo e remove o atributo temporario ao perder foco. Nao exige alterar os 21 consumidores nem cria fragmento sem destino.
- **Validacao:** Chromium local com sessao simulada confirmou primeiro Tab visivel, Enter focando `main`, proximo Tab dentro de `main` e limpeza de `tabindex` em `/help-center` desktop 1280 e mobile 390 apos rolagem, `/quem-somos` desktop e `/account` customer desktop. O primeiro titulo permaneceu abaixo do Header nesses quatro cenarios. ESLint direcionado, TypeScript, diff check e duas revisoes independentes passaram. Nenhum arquivo de banco, pagamento ou persistencia foi alterado.
- **Limites:** `/admin` exige configuracao RBAC e guarda de servidor por cookie assinado; o ambiente local retornou `rbac_required_for_admin_environment` antes de verificar cookie. Mockar apenas GET de sessao nao libera o layout, entao o salto nao foi exercido ali no navegador. A presenca estatica de `<main>` nos consumidores nao prova todos os estados condicionais; nao houve leitor de tela real, mobile em outras larguras, build ou staging. O script temporario foi removido.

## Criacao de fila pelo fornecedor no Chromium local (2026-11-11)

- **Reproducao:** `/supplier/orders` ja mostrava a acao para pedido exclusivo `paid` sem job e o POST do servidor revalidava origem, papel, ownership e estado. No Chromium com API interceptada, respostas 201/200 mudavam o botao para `Abrir fila`, mas o foco ia para `BODY` porque o botao ficava desabilitado durante a chamada. POST 500, inclusive quando a fila ja tinha sido criada, nao disparava GET de conciliacao e reabilitava imediatamente `Criar fila`; o texto apenas pedia conferencia manual. A afirmacao estatica anterior de foco preservado fica superada por esta observacao.
- **Correcao minima:** apos cada tentativa, o foco retorna ao botao valido ou ao alerta se a acao estiver bloqueada. Resposta inesperada do POST consulta a carteira escopada por GET; so anuncia fila confirmada quando o mesmo pedido retorna com ownership exclusivo e status de producao. Se nao houver job, informa ausencia de confirmacao e permite nova tentativa; se a consulta falhar, bloqueia reenvio ate recarregar a pagina e mantem o link de leitura da fila. POST 201/200 continuam confirmados mesmo se o refresh da carteira falhar. Nenhuma API, store, banco, pagamento ou politica de autorizacao foi alterada.
- **Validacao:** cinco cenarios de Chromium com sessao/API simuladas passaram: 201 criado, 200 reutilizado, 500 seguido de job visivel, 500 sem job e 500 com GET de conciliacao falho. Cada cenario fez um POST; 201/200/500 com job preservaram a acao de abrir fila com foco correto, e o caso sem leitura ficou bloqueado com alerta focado. ESLint direcionado, TypeScript, diff check e revisoes independentes de QA e seguranca passaram.
- **Limites:** a confirmacao apos 500 prova a existencia da fila, nao que aquele POST a criou. Dados, cookie, servidor, persistencia e multiplas abas reais nao foram exercidos. Um leitor de tela real pode anunciar o alerta duas vezes; 409 ainda pede atualizacao manual. `GET /api/orders` sem no-store ja esta registrado na fase final de pedidos mistos/financeiros; nao foi alterado nesta onda. Staging nao existe.

## Gate local de regressao nao financeira (2026-11-11)

- **Selecao antes da execucao:** dois revisores classificaram os 36 scripts `test:*` do `package.json` e o workflow Quality And Smoke. Trinta e dois sao testes isolados com mocks/funcoes puras e nao exigem banco ou meios de pagamento. Quatro ficaram fora do gate estrito por misturarem regras de compra/financas ou historico de pagamento: `test:agent-route`, `test:ops-alerts-handler`, `test:access-control-policies` e `test:product-purchase-readiness`. Isso nao significa que executem pagamento real; a exclusao preserva a fronteira aprovada.
- **Resultado executado:** os 32 scripts passaram em tres lotes de processos Node separados (7 de sessao/cadastro, 17 de catalogo/campanhas/obras e 8 de operacoes/suporte). `npm run utf8:check` passou e verificou 672 arquivos. `git diff --check` saiu 0, com avisos informativos CRLF/LF. `npm run check` havia passado no worktree apos a ultima alteracao de produto e antes deste gate, sem nova mudanca de codigo nesta onda.
- **Wiring e limite de release:** os 36 scripts `test:*` estao declarados no workflow atual, inclusive `test:production-eligible-orders-handler`. Nao executamos o workflow completo: `pr:premerge`, `alert:critical`, `build`, servidor e smoke incluem configuracoes ou caminhos de banco/pagamento; o build local ja tinha bloqueio de inicializacao MySQL. A ultima execucao remota visivel continua antiga e nao valida este worktree de centenas de arquivos nao enviados. A nova rota `eligible-orders` acionara gates de PR para mudanca critica e `orders_ops`, incluindo evidencia `qa:coreops`; preparar essa integracao sem contornar os gates quando a fase apropriada estiver pronta.
- **Interpretacao:** esta onda aumenta a evidencia de regressao local, sem provar cookie real, persistencia, deploy, ambiente de staging, leitor de tela ou toda a jornada ponta a ponta. Nenhum arquivo de produto foi alterado neste gate.

## Revisao delimitada de RBAC com configuracao local desligada (2026-11-11)

- **Escopo e resultado:** dois revisores cruzaram os predicados de `lib/access-control.ts` com seus consumidores e guards de rotas nao financeiras. Nao encontraram novo bypass demonstravel em catalogo, obras, campanhas, tickets, producao ou administracao. Essa e uma revisao estatica delimitada, nao uma prova exaustiva de autorizacao em runtime.
- **Barreira administrativa:** `getActorFromRequest` rejeita caminhos `/api/admin*` quando `RBAC_ACTIVE` nao esta configurado, antes de ler sessao. Assim, as condicionais de RBAC em `cockpit-summary` e `registration-actions` nao tornam essas rotas acessiveis nesse modo. O bootstrap anonimo de catalogo e uma excecao expressa para ambiente local sem RBAC, com bloqueio em producao/preview fora do runtime QA isolado.
- **Risco P2 condicional reservado para a fase financeira:** `canRecordAffiliateConversionActor` retorna true quando RBAC esta desligado; `POST /api/affiliate/links/:id/conversions` tambem dispensa ator nesse modo e recebe `orderId` e `revenueAmount`. Portanto, em um ambiente que execute essa rota sem RBAC, uma requisicao anonima pode chegar a `recordReferralConversion` se o link existir. A rota mistura atribuicao de receita e persistencia; corrigir contrato, origem e autorizacao na fase final. `canReadOrder` tem o mesmo atalho permissivo, mas seu unico consumidor conhecido e `/api/payments/status/:paymentId`, que ainda exige ator mas aceita qualquer papel nesse modo; tambem reservado. `isRbacActive` e forcado em ambientes de producao, mas nao foi demonstrada nenhuma configuracao publicada; staging ainda nao existe.
- **Validacao e limite:** um revisor executou `node tests/access-control-policies.test.mjs` (16/16); esse script misto nao integra o gate estrito de 32 testes nao financeiros. Nenhum arquivo de produto foi modificado nesta revisao. `isRbacActive` injetado no handler de POST de obras sem uso e apenas residuo de baixa prioridade, sem bypass demonstrado.

## Cache dos GETs privados nao financeiros (2026-11-11)

- **Revisao delimitada:** dois revisores cruzaram os GETs de sessao/cadastro proprio, tickets/suporte, producao, campanhas/obras e administracao nao financeira com seus handlers delegados. Os sucessos sensiveis examinados usam `PRIVATE_NO_STORE_HEADERS` (`Cache-Control: private, no-store`); nao foi encontrado um GET sensivel nao financeiro sem esse cabecalho. A busca de wrappers so por texto daria falsos positivos, pois alguns handlers administrativos definem o header no modulo delegado.
- **Achado misto reservado:** `GET /api/admin/cockpit/summary` responde contagens operacionais junto de GMV, payouts, refunds e chargebacks sem header de cache explicito. O cockpit ja esta reservado para a fase final por seu escopo financeiro e operacional misto; registrar a ausencia do header no mesmo pacote, sem alterar o handler nesta fase.
- **Limites:** respostas de erro sem no-store nas rotas examinadas nao incluem os dados privados de sucesso. A conclusao e estatica, nao comprova cache servido por Next/proxy/CDN, cookies reais nem navegador; staging nao existe. Nenhum arquivo de produto foi alterado nesta onda.

## Regressao da fronteira servidor/cliente em troca de papel (2026-11-11)

- **Achado P2 no grafo de imports:** `RoleSwitcher` e componente client e importa valores de `lib/role-scope.ts`. Uma mudanca posterior a correcao historica desse limite fez `role-scope` importar `lib/session-token.ts`, que depende de `crypto` do Node e da logica de segredo da sessao. Nao foi demonstrada serializacao de `AUTH_SESSION_SECRET` para o cliente, mas o acoplamento a modulo de servidor podia prejudicar o bundle. A nota historica de fronteira corrigida descrevia o estado de entao e foi superada por esta regressao.
- **Correcao minima coerente:** o classificador `isProductionLikeSessionEnvironment` passou para `lib/runtime-environment.ts`, modulo sem dependencias Node. `role-scope` importa dele; `session-token` importa e reexporta a mesma funcao para manter os consumidores atuais. A regra continua abrangendo producao, staging e Vercel Preview, sem duplicar a formula.
- **Validacao:** `npm run test:session-token` passou 12/12, incluindo exigencia de segredo em producao e Preview; um teste local isolado transpilou `role-scope`, confirmou a ausencia de import de `session-token` e exercitou escopo de admin em ambiente local/Preview e o bloqueio de `AUTH_ADMIN_FULL_SCOPE` em Preview. `npm run check`, `npm run utf8:check` (672 arquivos), diff check e revisao independente passaram.
- **Limite de runtime:** `next dev --port 3178` falhou com `spawn EPERM` no sandbox antes de compilar a pagina, portanto nao ha prova do bundle Next nem de segredo no bundle publicado. O build completo permanece bloqueado pela inicializacao MySQL ja registrada, reservada para a fase final. Nenhuma store, banco ou meio de pagamento foi modificado.

## Inventario de protecao de origem nas mutacoes nao financeiras (2026-11-11)

- **Cruzamento independente:** dois revisores partiram dos wrappers `POST`/`PATCH`/`PUT`/`DELETE` e conferiram os handlers delegados nas familias auth/cadastro/sessao, tickets, producao, campanhas, obras, catalogo e links de afiliados. Nao encontraram mutacao autenticada por cookie sem `sameOriginMutationErrorResponse` no recorte examinado. Login e cadastro exigem `Origin` mesmo sem cookie por `requireOrigin: true`.
- **Falso positivo de wrapper:** `POST /api/admin/impact-reviews/:id/approve|reject` nao menciona a guarda no arquivo da rota, mas ambos os handlers de `lib/admin-api/impact-reviews.ts` a executam antes de consultar ator/corpo. As regras de decisao mistas e os dados dessas revisoes continuam reservados; esta observacao cobre apenas o transporte.
- **Fronteiras e limite:** conversao de afiliados, pedidos, pagamentos, refunds, payouts, conectores e webhooks nao foram avaliados como parte desta conclusao. O helper exige `Origin` igual a origem da URL da requisicao e, quando presente, `Sec-Fetch-Site: same-origin` para sessao por cookie; fallback de ator sem cookie e local/teste e nao ativa essa guarda. A verificacao foi estatica e nao prova headers de proxy, cliente real ou runtime publicado; staging nao existe. Nenhum arquivo de produto foi modificado nesta onda.

## Integracao e continuidade do worktree (2026-11-11)

- **Inventario atual:** `git status --porcelain` mostrou 211 arquivos modificados, 3 removidos e 105 entradas nao rastreadas. O `git diff --stat` cobre apenas os 214 rastreados alterados (9.138 insercoes/5.481 remocoes), omitindo os nao rastreados. Entre estes estao `lib/runtime-environment.ts`, importado por `role-scope` e `session-token`, e outros helpers/rotas consumidos por codigo modificado. Um commit apenas dos arquivos ja rastreados nao seria um conjunto compilavel/revisavel. O delta bruto tambem inclui stores, checkout e outros arquivos reservados; nao trata-lo como PR estritamente nao financeiro.
- **Wiring verificado por dois revisores:** os 37 arquivos de teste `*.test.mjs` estao cobertos pelos 36 scripts `test:*`, e os 36 scripts aparecem no workflow Quality And Smoke atual. Isso verifica referencias, nao execucao remota. Nao foi encontrado arquivo temporario pelo nome entre os nao rastreados; `.env` permanece ignorado.
- **Correcao de continuidade:** `.agents/session-state.json` agora marca revisao de 2026-11-11 e resume a decisao vigente de suspender compras ate SKU cor/tamanho verificavel, o gate local e as dependencias externas. `resumeTrigger.mustRead` foi reduzido a `ACTIVE_FRONT`, ao estado compacto `NONFINANCIAL_AUDIT_STATUS` e ao gatilho atual; documentos historicos ficam para consulta sob demanda. O topo de `ACTIVE_FRONT` foi alinhado e sua segunda secao homonima de proximo passo foi marcada como historica. Nenhum historico de pagamento/outbox foi apagado.
- **Gate de integracao futuro:** antes de stage/commit/PR, classificar arquivos por dominio e fechar imports de modulos nao rastreados dentro de cada conjunto coerente; revisar diff sem misturar a fase financeira/persistencia. Nenhum arquivo foi stageado ou commitado nesta onda. JSON do espelho passou no parser, `node tests/agent-context.test.mjs` passou 6/6; a forma `npm run test:agent-route` falhou antes do teste com `spawn EPERM` do sandbox. `utf8:check` passou 672 arquivos; diff check direcionado passou. A mudanca foi somente de governanca/documentacao.

## Limite bruto de contatos no rascunho de cadastro (2026-11-11)

- **Achado P2 reproduzido:** o corpo HTTP ja tinha teto de 16 KiB e a UI mascarava contatos, mas `isValidRegistrationFields` limitava comprimento apenas dos nomes do `draft`. `draft.phone` com 12.000 espacos seguidos de 10 digitos e `draft.email` com 12.000 espacos seguidos de endereco valido passavam no PATCH; cada payload serializado ficava abaixo de 16 KiB. O mesmo padrao de espacamento afetava WhatsApp, CPF, CNPJ e e-mail criativo. `canonicalizeRegistrationDraft` preservava os valores brutos encaminhados ao registro; o efeito efetivamente persistido nao foi verificado.
- **Correcao localizada:** a verificacao compartilhada pelo POST/PATCH agora limita o valor bruto de `draft.email`/`creativeEmail` a 254 caracteres, `phone`/`whatsapp` a 15, `cpf` a 14 e `cnpj` a 18, inclusive para chaves de outra persona presentes no mesmo rascunho. Esses comprimentos sao os maximos dos inputs e mascaras atuais; formatos e campos vazios ja permitidos seguem iguais. Excessos recebem `422 validation_error` antes da escrita. Nenhuma store, banco, meio de pagamento ou fluxo de aceite foi alterado.
- **Regressao e revisao:** o novo teste falhou antes da correcao (`true` em vez de `false`) e passou apos ela. `test:registration-contract` passou 12/12, cobrindo corpo menor que 16 KiB, seis campos de contato e valor fora da persona ativa; `npm run check`, `utf8:check` (672), diff check e duas revisoes independentes passaram. `API_CONTRACTS.md` foi reconciliado com os novos limites.
- **Compatibilidade e pendencias:** clientes diretos ou rascunhos antigos com formatacao alternativa mais longa, antes aceita (por exemplo espacos adicionais no telefone), podem receber `422`; dados historicos nao foram inspecionados e podem exigir correcao na fase de persistencia. `interest`/`communitySize` continuam aceitando texto arbitrario embora a UI ofereca opcoes fixas; restringir enums sem politica para valores antigos poderia bloquear edicao. Limites de instituicao, manifesto e URL nao foram inventados nesta onda.

## Dependencia morta e alegacao de teste em obras (2026-11-11)

- **Achado P3:** `ArtworkPostDependencies` declarava `isRbacActive`, a rota o injetava e seis fixtures forneciam true/false, mas o handler nunca chamava a funcao. Cinco nomes de casos alegavam modo legado embora a suite fixe `RBAC_ACTIVE=true` no processo; a flag falsa nao alterava o ambiente nem o resultado. Essa cobertura de modo era aparente, nao comprovada pelo teste de POST.
- **Correcao minima:** removidos a propriedade da interface, o import/injecao da rota e as propriedades das fixtures. Os nomes dos casos agora descrevem termo, autenticacao, papel e elegibilidade realmente exercitados. A ordem CSRF, ator, publicacao do termo, papel e requisitos por acao permaneceu identica. O comportamento RBAC-off da politica de papel e testado separadamente em `access-control-policies`, mas nao foi atribuido a esta suite de handler.
- **Validacao:** `test:artwork-post-handler` passou 14/14, `npm run check` e `utf8:check` (672 arquivos) passaram, `git diff --check` direcionado saiu 0 e revisor independente confirmou ausencia de enfraquecimento. Nao houve runtime Next, store, banco ou pagamento. A afirmacao historica de cobertura por flag injetada foi corrigida acima.

## Triagem do limite local e preparacao de integracao (2026-11-11)

- **Resultado das revisoes:** duas revisoes read-only independentes nao localizaram novo P1/P2 nao financeiro que possa ser corrigido sem entrar em banco, pagamentos, staging ou termos aprovados. A concorrencia de respostas na lista de jobs de producao permanece como candidato de baixa prioridade: pode deixar uma lista antiga ate nova carga, mas nao foi reproduzido impacto P2. Nenhum arquivo de produto mudou nesta triagem.
- **Inventario do delta:** `git status --porcelain=v1 -uall` mostra 211 modificados, 3 removidos e 105 nao rastreados, total de 319 caminhos. A classificacao exploratoria por prefixos distinguiu exemplos claramente reservados, compartilhados e candidatos, mas nao serve como manifesto de PR: dominio e dependencia precisam de revisao por hunk. `app/product/[id]/page.tsx` importa `lib/product-page-query.ts`, que importa `lib/shop-products.ts`; este importa stores de campanhas e catalogo. A mera presenca de um import de store nao prova que o hunk modificado precise acompanhar a alteracao da store, nem autoriza incluí-la nesta fase. O conjunto selecionado deve ser validado contra a versao base dos arquivos excluidos.
- **Gate de saida:** escolher um conjunto pequeno e coerente, fechar seus imports inclusive modulos nao rastreados (por exemplo `lib/runtime-environment.ts`), mapear testes/scripts/workflow, revisar todos os hunks selecionados e executar validacao focada. Nao stagear o delta bruto. O usuario confirmou ausencia de staging; textos juridicos versionados continuam ausentes, e build/CI publicados nao validam este worktree. Esta e uma fronteira da fase local, nao conclusao da auditoria sistemica nem liberacao de release.

## Primeiro recorte isolado de integracao (2026-11-11)

- **Escolha baseada no delta:** `components/navigation/Breadcrumbs.tsx` possui um unico hunk: ancestral sem `href` deixa de renderizar `<Link href="#">` e passa a ser texto. `HEAD:app/c/[campaignId]/page.tsx` ja usa `Breadcrumbs` com ancestral `Campanhas` sem destino; logo o beneficio existe sem incluir a pagina modificada. O componente importa apenas React, `next/link` e `lucide-react` ja instalados. Nenhuma store, banco, pagamento ou modulo novo entra no conjunto.
- **Prova isolada:** revisor independente transpilou/renderizou o componente e confirmou ancestral sem destino como texto e ancestral com `/shop` como link. Em uma exportacao temporaria limpa de `HEAD`, apenas `Breadcrumbs.tsx` foi substituido; `tsc --noEmit` e ESLint focado sairam 0. A exportacao temporaria foi removida apos verificacao. `git diff --check` do arquivo saiu 0. Ainda nao houve browser, CI, commit ou PR desse recorte; nao extrapolar para release.
- **Candidato SEO separado:** o pacote amplo de metadados nao fecha como primeiro recorte porque `app/layout.tsx` mistura hunk de imagem com providers e o helper tem consumidores em varias rotas. O teste do helper recebeu caso para `noindex` de login/cadastro e passou 3/3, junto de `npm run check` e `utf8:check` no worktree. Layouts e wiring de CI precisam ser separados por hunk em onda propria; nenhum arquivo de produto SEO foi alterado nesta verificacao.

## Recorte SEO de autenticacao em base limpa (2026-11-11)

- **Manifesto testado:** `lib/seo/metadata.ts`, `app/login/layout.tsx`, `app/register/layout.tsx` e `tests/seo-metadata.test.mjs`. Os layouts importam apenas o helper novo e tipo React; o helper importa apenas tipo `Metadata` do Next. Nenhum destes arquivos exige store, banco ou pagamento.
- **Prova:** em exportacao limpa de `HEAD` foram copiados somente os quatro arquivos. `tsc --noEmit` saiu 0, ESLint focado nos quatro arquivos saiu 0 e `node tests/seo-metadata.test.mjs` passou 3/3, incluindo `robots: { index: false, follow: true }`. O diretorio temporario foi removido. Isso valida compilacao e regra local, nao HTML emitido pelo Next, navegador, CI remoto ou release.
- **Integracao pendente:** o helper tambem e importado por outras rotas modificadas no worktree; elas nao fazem parte deste manifesto. `app/layout.tsx`, `package.json` e workflow contem mudancas mistas, portanto devem ser selecionados por hunk quando houver integracao. Nao houve stage, commit ou PR.

## Commit local isolado de breadcrumbs (2026-11-11)

- **Integracao:** branch local `audit/nonfinancial-breadcrumb`, commit `0cde8ea` baseado em `bc2048e`, worktree separado sob `.tmp-store/audit-breadcrumb-20261111`. O commit inclui somente `components/navigation/Breadcrumbs.tsx`, um hunk; o worktree isolado ficou limpo depois do commit e o principal permaneceu em `main` com 319 caminhos alterados/novos. Nenhum push ou PR foi feito.
- **Gate:** `tsc --noEmit`, ESLint focado e `git diff --check` passaram no worktree da branch. Revisor independente comparou o commit ao pai e nao encontrou achado bloqueante: consumidores sem `href` em campanha e loja deixam de receber link `#`; consumidores com `href` mantem links. Nao houve browser nem CI, portanto o commit e revisavel, nao liberado.

## Commit local isolado de SEO em autenticacao (2026-11-11)

- **Integracao:** branch local `audit/nonfinancial-seo-auth`, commit `e6aecd6` baseado em `bc2048e`, worktree separado sob `.tmp-store/audit-seo-auth-20261111`. Seis arquivos no commit: helper `lib/seo/metadata.ts`, layouts de login e cadastro, teste SEO, um script em `package.json` e um passo correspondente no workflow. Os dois ultimos foram aplicados por hunk; mudancas mistas do worktree principal nao foram copiadas. Nenhum store, banco, pagamento, push ou PR.
- **Gate local:** `npm run test:seo-metadata` passou 3/3; `npm run check` passou; `utf8:check` passou em 559 arquivos do checkout; `npm ci --dry-run --ignore-scripts --offline` passou sem instalar/executar scripts; `git diff --cached --check` saiu 0. O worktree isolado ficou limpo apos commit, e o principal permaneceu em `main` com 319 caminhos pendentes. Revisor independente confirmou manifesto e alinhamento script/workflow sem achado bloqueante.
- **Limite:** o teste valida objetos retornados pelo helper, inclusive `robots.index=false` e `follow=true`; nao comprova metatags emitidas pelo Next, navegador, CI remoto ou publicacao. O workflow base possui outros gates que podem falhar independentemente.

## Commit local isolado da expiracao assinada de sessao (2026-11-11)

- **Risco anterior comprovado:** em `HEAD` o cookie expirava apos sete dias, mas o token HMAC nao continha prazo assinado; um valor copiado podia continuar aceito apos o vencimento do cookie. A rota de troca de papel do `HEAD` tambem reemitia o token e reiniciava o prazo. O conjunto local corrige ambos sem alterar store ou banco.
- **Integracao:** branch local `audit/nonfinancial-session-security`, commit `8289fca` baseado em `bc2048e`, 14 arquivos. Inclui `runtime-environment`, `session-token`, `role-scope`, rotas GET/DELETE de sessao e PATCH de papel ativo, helpers de origem/JSON/cache, hunks de cookie `Secure`/TTL em login e cadastro e dois testes com scripts/wiring de CI. Login e cadastro nao foram copiados inteiros: seus contratos de payload, termos e dados permanecem fora deste commit. Worktree isolado limpo; principal em `main` com 319 caminhos pendentes. Sem push/PR.
- **Gate:** teste puro de token passou 13/13 (inclui politica de papel admin em Preview), teste de composicao da troca de papel passou 6/6 (claims, maxAge restante, token vencido, origem, cache, Secure em Preview). `npm run check`, `utf8:check` (561 arquivos no checkout) e `git diff --check` passaram. Revisor de seguranca e revisor final independente nao encontraram bloqueio no escopo declarado.
- **Riscos e limite:** todos os tokens antigos sem claims temporais serao rejeitados ao publicar, exigindo novo login; staging inexiste para ensaio publicado. O teste de rota simula `NextResponse`, cookie store e auditoria, sem provar `Set-Cookie` real, runtime Next, navegador ou CI. Guardas de origem/cache de login/cadastro e fallback de ator por header ainda nao integram esta branch. O classificador de ambiente duplica temporariamente a interface publica presente em `mysql-runtime`; reconciliar na fase final de banco, sem inferir ou alterar a logica interna agora. Nao chamar este commit de hardening completo de autenticacao.

## Cadeia local de origem/cache e clientes QA (2026-11-11)

- **Rota:** commit local `69ab24e` na branch `audit/nonfinancial-auth-origin-cache`, baseado em `8289fca`. Apenas login/cadastro receberam `sameOriginMutationErrorResponse(request, { requireOrigin: true })` antes de ler corpo ou chamar stores; sucessos retornam `private, no-store`. Teste de composicao com CSRF/cache/token reais e stores simuladas passou 5/5: sem/com cookie, origem ausente/externa/cross-site recebe 403 sem escrita; origem valida preserva 200/201, sessao e cookie sem cache publico. `npm run check`, UTF-8, diff check e revisao independente passaram. O worktree isolado ficou limpo; sem push, PR ou Next runtime. O restante do contrato de payload/termos nao foi copiado do worktree misto.
- **Compatibilidade QA:** 13 roteiros Node chamam login/cadastro sem `Origin` no `HEAD`. Commit local dependente `8569e85`, branch `audit/nonfinancial-qa-origin-callers`, adiciona a origem de `baseUrl` a mutacoes em cinco roteiros de catalogo/campanhas, mantendo GET e overrides de headers; logins diretos foram incluidos. Cinco `node --check`, ESLint focado, UTF-8, diff check e revisao independente passaram. Nenhum roteiro foi executado: seus runners precisam de banco isolado/seed, reservado. Dois roteiros auth mistos (cookie/restart) e seis mistos/financeiros permanecem para a fase final; nao publicar a cadeia como QA end-to-end pronta.
- **Ordem e limites de release:** `8289fca` -> `69ab24e` -> `8569e85`; os commits de breadcrumbs e SEO sao independentes. Todos sao locais, nao houve push/PR/CI. Publicar a cadeia exige novo login para tokens legados, compatibilizar os chamadores QA restantes antes de usa-los como gate e validar origem efetiva atras de proxy em staging, que ainda nao existe. A branch base de cadastro ainda contem aceite de termos legado; os termos aprovados/versionados seguem suspensos no worktree principal, mas nao devem ser inferidos como corrigidos por esta cadeia.

## Fallback de ator por header isolado (2026-11-11)

- **Evidencia:** no pai `8569e85`, `getActorFromRequest` aceitava `x-actor-id`/`x-actor-role` automaticamente em `NODE_ENV` diferente de production. Como headers sao controlados pelo cliente, um servidor dev acessivel poderia receber um papel arbitrario, inclusive `platform_admin`. O classificador anterior nao tratava `VERCEL_ENV=preview` como ambiente publico para essa politica. O worktree principal ja tinha o ajuste misturado com outras politicas; apenas os hunks de identidade foram selecionados.
- **Correcao:** commit local `719b77e`, branch `audit/nonfinancial-actor-fallback`, baseado em `8569e85`. `lib/access-control.ts` reutiliza `isProductionLikeSessionEnvironment` e exige opt-in explicito `ALLOW_HEADER_ACTOR_FALLBACK=true` fora de ambientes publicos. O ponto de entrada continua preferindo cookie de sessao valido. Roteiros QA que dependem de headers e declaram a flag explicitamente mantem o contrato; nao foram tocados stores, banco ou pagamentos.
- **Gate e limite:** teste `access-control-actor-fallback` passou 1/1 com modulo real transpilado, cobrindo flag ausente/falsa/ativa, papel invalido, prioridade do cookie assinado, Preview, URL HTTPS externa, production e exigencia de RBAC admin. `npm run check`, UTF-8 (563 arquivos), diff check e revisao independente passaram; worktree isolado limpo apos commit. Nenhum push, PR, CI remoto, Next runtime ou staging. A flag ativada em servidor de desenvolvimento exposto ainda permite identidade declarada por header; verificar configuracao de deploy quando existir homologacao. Ordem local atual da cadeia: `8289fca` -> `69ab24e` -> `8569e85` -> `719b77e`.

## Suspensao de aceite e gate de acoes nao financeiras (2026-11-11)

- **Aceites:** no pai `719b77e`, cadastro e PATCH de perfil podiam registrar aceite especifico usando `termsAccepted` geral; `/api/terms/accept` aceitava tipo e versao enviados pelo cliente sem texto publicado. Commit local `1dd981e`, branch `audit/nonfinancial-term-acceptance`, inclui registro de publicacao vazio para os tres tipos, guarda as tres entradas de escrita, deriva tipo/versao da role no servidor, responde `409 term_not_published` antes de gravar e remove o botao inutil de aceite no portfolio. Cadastro distingue regras gerais do termo especifico. Testes 3/3 da rota, 1/1 de perfil e 6/6 de login/cadastro/origem passaram; check, UTF-8, diff check e revisao independente passaram. Nenhum store, banco ou pagamento foi alterado.
- **Obras:** no pai, POST de obras so verificava termo sob `TERMS_ENFORCE_ARTIST=true` e podia chegar ao store sem ator quando RBAC estava desligado. Commit `f8a1b28`, branch dependente `audit/nonfinancial-artist-action-gate`, exige ator e papel mesmo sem RBAC, protege cookie por origem e verifica termo publicado e aceite de artista ou gestor antes de ler corpo/criar. Admin conserva excecao de papel. Portfolio desativa envio enquanto `artist_base` nao esta publicado. Teste de rota com helpers reais de acesso/origem passou 5/5; check, UTF-8, diff check e revisao independente passaram. Requisitos adicionais de perfil do artista ainda nao foram integrados neste recorte.
- **Campanhas:** no pai, nove metodos de mutacao condicionavam autenticacao/autorizacao a `isRbacActive()`; sem a flag, anonimato ou papel indevido podia chegar a mutacoes. Commit `74db839`, branch `audit/nonfinancial-campaign-action-gate`, remove bypass nos helpers de criacao/ownership, exige ator, permissao e mesma origem nas nove mutacoes e aplica `registrationActionErrorResponse` apenas ao gestor nas tres expansoes: criar campanha, vincular produto e enviar para revisao. Curador/admin podem moderar, admin pode cancelar, dono/admin podem desfazer vinculo ou encerrar. Teste com rotas reais transpiladas e stores simuladas passou 7/7, incluindo anonimato, papel errado, origem ausente/externa, gestor sem termo, campos de perfil, dono errado e caminhos autorizados; check, UTF-8, diff check e revisao independente passaram. Nenhum store, schema, banco ou pagamento alterado.
- **Limites:** cadeia local atual `8289fca` -> `69ab24e` -> `8569e85` -> `719b77e` -> `1dd981e` -> `f8a1b28` -> `74db839`; breadcrumbs/SEO independentes. Roteiros QA que esperam sucesso na criacao de campanha pelo gestor ficam pendentes de texto versionado aprovado e fluxo de aceite, e nao devem ser usados como gate verde enquanto o termo esta suspenso. GETs privados com bypass de RBAC, requisitos de perfil restantes e runtime Next/CI/staging nao foram validados por estes testes. Tokens legados exigem novo login se a cadeia for publicada. Todos os commits sao locais, sem push ou PR.

## Leitura privada de obras e campanhas em base isolada (2026-11-11)

- **Obras:** no pai `74db839`, GET operacional e tres POSTs de revisao dependiam de RBAC opcional ou careciam de fronteira completa. Commit local `e7324ea`, branch `audit/nonfinancial-artwork-private-read`, exige ator e escopo de autor/papel no GET, aplica `private, no-store` e exige ator, papel e mesma origem nas revisoes. Suite de composicao passou 5/5, `npm run check`, UTF-8, diff check e revisao independente passaram. Stores foram simulados; nenhum store, schema, banco ou pagamento foi alterado.
- **Campanhas:** no pai `e7324ea`, os tres GETs operacionais (`/api/campaigns`, `/api/campaigns/[id]` e `/api/campaigns/[id]/products`) podiam contornar identidade/escopo com RBAC desligado. O curador recebia orcamento e atribuicao de pedidos/receita no detalhe. Commit `269818b`, branch `audit/nonfinancial-campaign-private-read`, exige ator e escopo sem bypass, aplica `private, no-store`, remove orcamento da projecao do curador, omite atribuicao e evita consulta de receita para esse papel. A tela de revisoes passa a renderizar atribuicao somente quando presente. Suite de composicao passou 4/4, `npm run check`, UTF-8 (571 arquivos), diff check e revisao independente passaram. Nenhum store, schema, banco ou pagamento foi alterado.
- **Limites e proximo recorte:** onze commits locais ao todo, dois independentes e nove na cadeia ate `269818b`; sem push, PR, Next runtime, CI remoto ou staging. Os testes transpilam handlers e simulam stores/NextResponse, portanto nao provam cookie real, proxy ou hospedagem. `finance_admin` continua sem GET operacional: a decisao de leitura somente do orcamento exige DTO financeiro restrito e escopo definido. A rota publica de campanha permanece separada e ainda revela dados de campanha inativa; ocultar em recorte proprio conforme decisao do usuario. O build completo continua bloqueado em inicializacao MySQL, reservado para fase final.

## Privacidade publica de campanha e bloqueio da janela temporal (2026-11-11)

- **Exposicao por status:** no pai `269818b`, `getPublicCampaignDetail` construi e devolvia nome, descricao, regra de preco e datas antes de testar `status`; a API e `/c/[campaignId]` os exibiam. `/shop?campaignId` devolvia nome, organizacao e regra mesmo inativa. Commit local dependente `f620351`, branch `audit/nonfinancial-public-campaign-privacy`, retorna `campaign:null` e produtos vazios antes de consultar catalogo quando status nao e `active`; a loja retorna `campaignSummary:null` e contexto nulo; a UI usa texto generico e esconde o painel de datas. A API recebe `Cache-Control: no-store` e a pagina e dinamica. Teste 3/3 cobre seis estados nao ativos, JSON sem segredos e preservacao do ativo; `npm run check`, UTF-8, diff check e revisao independente passaram. Nenhum store, schema, banco ou pagamento alterado. Nenhum push, PR, CI remoto ou runtime Next.
- **Janela temporal ainda nao concluida:** `status=active` continua suficiente para exibir campanha, mesmo fora de `startsAt`/`endsAt`, contrariando a regra aprovada de dias inicial/final inclusivos no fuso operacional do Brasil. O experimento local em `audit/nonfinancial-public-campaign-window` passou testes puros/compostos, mas a revisao encontrou incompatibilidade concreta com a leitura MySQL2: `mysql-runtime` nao fixa timezone/dateStrings; o driver usa DATETIME local e `campaign-store` transforma `Date` em ISO. Reproducao sob `TZ=America/Sao_Paulo`: `2026-11-11 00:00:00.000` vira `2026-11-11T03:00:00.000Z`. Uma politica que aceite apenas dia civil ou meia-noite UTC esconderia campanhas validas; uma que use o dia textual de qualquer ISO pode interpretar timestamps ambiguos. A branch experimental permanece sem commit/publicacao e nao deve entrar na cadeia. Resolver a representacao civil na fronteira de persistencia na fase final, depois aplicar uma unica politica de disponibilidade em API, pagina, loja, redirect e contexto de produto, com testes de borda e runtime. `app/api/orders` tambem usa apenas status ativo, mas pertence a fase final de pedido/pagamento. A pagina ativa ainda formata datas com fuso implicito, a corrigir junto da janela.

## Perfil por acao no envio de obras (2026-11-11)

- **Achado:** `lib/registration-action-requirements.ts` ja definia `create_artwork` com `displayName`/`bio` para artista e `organizationName`/`responsibleName` para gestor; POST `/api/artworks` exigia termo/aceite, mas nao consultava cadastro nem campos. Perfil incompleto poderia enviar assim que o termo fosse publicado e aceito.
- **Correcao local:** commit `9f33222`, branch `audit/nonfinancial-artwork-profile-gate`, baseado em `f620351`, substitui gate manual pelo helper de elegibilidade para artista/gestor antes do payload e da escrita; admin conserva excecao. Erros de elegibilidade usam `private, no-store`. Portfolio informa que `422` pode envolver cadastro ou obra; o contrato de POST lista prerequisitos e codigos. Teste com helper real e stores simulados passou 6/6 (inclui cadastro ausente, campos incompletos, termo suspenso/nao aceito e admin), regressao de leitura/revisao 5/5 e campanha 7/7; `npm run check`, UTF-8, diff check e revisao independente passaram. Sem store, schema, banco, pagamento, push, PR, CI remoto ou runtime Next.
- **Limite da jornada:** `/register` autentica e permite PATCH do cadastro, mas ainda obriga preencher e reenviar senha, que o handler valida por tamanho sem usar para autenticar ou trocar credencial. Nao foi adicionado atalho do portfolio para esse formulario enquanto a edicao tiver mensagem enganosa. Corrigir em recorte de UX/auth e entao ligar a autocorrecao; nao chamar a jornada de perfil concluida.
- **Proximos achados independentes:** com `RBAC_ACTIVE=false`, `canManageCatalog` permite ate ator nulo e seis POSTs de catalogo nao aplicam guarda de origem; `canManageAffiliateLinksActor` permite papel indevido em tres mutacoes de link. Corrigir catalogo primeiro e afiliado depois, com teste de ator/papel/origem antes de store. Conversoes/receita de afiliado, pedidos, banco e pagamentos ficam na fase final.

## Autorizacao e origem do catalogo (2026-11-11)

- **Achado:** no pai `9f33222`, `canManageCatalog` retornava true com `RBAC_ACTIVE=false` antes de verificar ator. GET `/api/catalog-items` podia entregar itens internos e nao publicados a qualquer visitante; seis POSTs (criar, bootstrap, ready, publish, unpublish, reopen) nao verificavam mesma origem nem separavam anonimo de papel indevido. Bootstrap usa `overwriteExisting: true` e aprova/publica seeds, portanto a exposicao era especialmente sensivel.
- **Correcao local:** commit `6739f2e`, branch `audit/nonfinancial-catalog-auth`, remove bypass da politica; GET devolve so itens publicados projetados a anonimo/outros papeis e `private, no-store` ao curador/admin. Helper unico protege os seis POSTs com origem da sessao por cookie, 401 sem ator e 403 fora de `curator`/`platform_admin`, antes de payload/stores. Bootstrap so atende URL local, nega marcadores de deploy publico/Preview e base HTTPS externa; `next start` em QA isolado pode operar com artefato Next sob `.tmp-store/qa-next-*`, flag de isolamento e nome de banco QA/test. O contrato foi alinhado e QA lifecycle espera 401 para anonimo.
- **Prova e limites:** teste de rotas transpiladas com politicas reais e stores simulados passou 4/4: GET publico/admin, seis POSTs sem ator/papel e cookie com origem ausente/externa, bootstrap em producao/Preview/QA local. `npm run check`, UTF-8 (574 arquivos), diff check, `node --check` do QA alterado e revisao independente passaram. QA com banco, runtime Next, CI remoto e staging nao rodaram. O bootstrap continua com overwrite e autoaprovacao; rever na fase final de persistencia sem misturar nesse guard. `qa:catalog:persisted` legado depende de headers sem opt-in de fallback e nao e gate atual; nao foi corrigido neste recorte. Nenhum store, schema, banco ou pagamento alterado.

## Acesso e redirecionamento de links de afiliados (2026-11-11)

- **Achado:** com `RBAC_ACTIVE=false`, as politicas de workspace e gerencia retornavam true para qualquer ator. Cliente autenticado podia listar/criar e depois pausar/ativar links proprios. Os tres POSTs nao verificavam origem do cookie. A criacao aceitava `targetPath=//evil.test`, que `/af/:slug` resolvia como URL externa.
- **Correcao local:** commit `667616d`, branch dependente `audit/nonfinancial-affiliate-link-auth`, exige ator e papel de `affiliate`/`platform_admin` mesmo com RBAC off, preserva escopo do dono e override admin, verifica origem nos POSTs por cookie e marca respostas privadas como `private, no-store`. O helper `isSafeInternalPath` valida criacao e destino na leitura; link legado inseguro redireciona a `/shop` sem clique nem atribuicao. Contrato da API atualizado.
- **Prova e limites:** testes de rotas transpiladas com politica real e stores simulados passaram 4/4: anonimato/papel indevido antes de store, dono/admin, CSRF e destino externo/legado. `npm run check`, UTF-8 (576 arquivos), diff check e revisao independente passaram. Nao houve runtime Next, banco, CI remoto, staging, push ou PR. Conversoes e receita seguem na fase final; nenhuma logica financeira/store foi alterada.

## Edicao autenticada de cadastro e autocorrecao do artista (2026-11-11)

- **Achado:** `/register` exigia e enviava senha no PATCH, que so validava tamanho e nunca a alterava. Retira-la apenas da UI tornava `resolveRegistrationStatus` incompleto. A tela podia enviar rascunho de outra conta antes do GET de cadastro; localStorage compartilhado guardava CPF, contatos e manifesto. PATCH permitia metadata com senha e mudanca de `registration.email` sem mudar o login. O portfolio nao tinha atalho de correcao.
- **Correcao local:** commit `f92b2a2`, branch dependente `audit/nonfinancial-registration-edit`, diferencia completude de conta autenticada, rejeita senha no payload/draft e chaves extras, imobiliza o e-mail de login ate fluxo verificado, valida origem por cookie, canonicaliza metadados e projeta GET sem campos inesperados. Aliases legados de nome/apresentacao artistica e organizacao sao lidos nos campos editaveis. O formulario espera sessao e GET, usa chave por identidade para desmontar estado em troca de conta, mostra erro recuperavel, oculta senha em edicao e salva no navegador so etapa/persona. Portfolio liga a `/register` e esclarece requisito de apresentacao da obra.
- **Prova e limites:** testes focados de contrato 4/4, progresso 1/1, termos 1/1 e afiliados 4/4; `npm run check`, UTF-8 (579 arquivos), diff check e revisao independente passaram. Scripts de afiliados/edicao foram ligados ao workflow, mas CI remoto, navegador, runtime Next, banco e staging nao foram executados. Visitante perde restauracao de campos apos reload, trade-off deliberado para nao manter dados pessoais no localStorage compartilhado. Nenhum store/schema/pagamento foi alterado.

## Leitura de orcamento para financas (2026-11-11)

- **Achado:** `finance_admin` nao podia ler orcamento de campanha. Ampliar os tres GETs operacionais existentes exporia governanca, produtos e, no detalhe, poderia acionar atribuicao de receita. A decisao aprovada era leitura somente do orcamento.
- **Correcao local:** commit `777c8ab`, branch dependente `audit/nonfinancial-campaign-budget-view`, cria GET `/api/campaigns/budgets` com `401/403` antes da consulta, projecao explicita de ID, nome e orcamento, cache privado e pagina de leitura `/finance/campaign-budgets`. O painel financeiro tem atalho; predicados de mutacao e GETs operacionais nao mudaram.
- **Prova e limites:** teste da rota 2/2 e regressao dos GETs operacionais 4/4, `npm run check`, UTF-8 (582 arquivos), diff check e revisao independente passaram. Sem navegador, Next runtime, CI remoto, staging, dados reais ou paginacao. A escala da listagem depende da fase final de persistencia. Nenhum calculo de receita, store, schema, banco ou pagamento foi alterado.

## Consolidacao da cadeia nao financeira (2026-11-11)

- Os commits independentes de breadcrumbs `0cde8ea` e SEO `e6aecd6` foram aplicados sobre `777c8ab` numa worktree limpa como `4055b21` e `2888501`. Conflitos ocorreram apenas na insercao de scripts e passos de teste em `package.json`/workflow; todos os testes anteriores foram preservados e o SEO acrescentado. Branch `audit/nonfinancial-integration` limpa, sem alteracao na `main` suja.
- Teste SEO 3/3, 14 scripts nao financeiros adicionais sem falha, `npm run check`, UTF-8 (586 arquivos), diff check e revisao independente passaram. `test:agent-route` foi executado diretamente em ondas anteriores; nao estava no workflow antes desta integracao. Sem CI remoto, build completo ou runtime Next; nenhum pagamento/schema/store foi alterado na integracao.

## Escopo dos logs de auditoria (2026-11-11)

- **Achado:** GET `/api/audit-logs` exigia ator, mas com RBAC desligado aceitava qualquer papel e retornava logs gerais; com RBAC ligado, `finance_admin` tambem recebia todas as entidades.
- **Correcao local:** commit `2a7cf7c`, branch dependente `audit/nonfinancial-audit-log-scope`, exige `platform_admin` ou `finance_admin` em todo modo; admin recebe conjunto completo, financas so `Chargeback`, `Payment`, `PaymentConnector`, `Payout` e `Refund`, antes dos filtros de query. Respostas 200/401/403 sao privadas sem cache compartilhado. Contrato e teste/CI alinhados.
- **Prova e limites:** teste 3/3 com RBAC desligado, filtros adversarios e admin, `npm run check`, UTF-8 (587 arquivos), diff check e revisao independente passaram. A allowlist deixa `Commission` de fora conservadoramente; reavaliar apenas na fase financeira. Nao houve leitura de store financeiro, runtime Next, CI remoto, staging ou push.

## Escopo das elevacoes de privilegio (2026-11-11)

- **Achado:** `finance_admin` recebia fila completa e podia aprovar/rejeitar elevações nao financeiras por ID. A criacao tambem aceitava solicitacoes nao financeiras desse papel porque nivel de risco nao classificava dominio. Os tres POSTs nao aplicavam guarda de origem.
- **Correcao local:** commit `1eddf36`, branch dependente `audit/nonfinancial-elevation-scope`, usa predicado compartilhado de acao, tipo de entidade e papel elevado para `Payout` (`approved`, `rejected`, `paid`) e `Refund` (`approved`, `rejected`). A restricao vale para criacao, fila, historico pessoal financeiro e decisao antes da mutacao. Admin conserva acesso completo; demais papeis mantem historico proprio, sem decisao. Os POSTs chamam a guarda de origem e sucessos privados usam `private, no-store`.
- **Prova e limites:** teste de composicao 5/5, check, UTF-8 (589 arquivos), diff check e revisao independente passaram. O teste simula store/ator/CSRF, sem provar cookie/runtime Next; consulta por ID e decisao nao sao atomicas, para revisar na fase de persistencia. Nenhum store, schema, banco, pagamento ou CI remoto foi alterado; staging ainda nao existe, segundo o usuario. Headers/CSP/rate limit efetivamente entregues continuam sem prova ate haver deploy.

## Integracao da fila de cadastros e identidade publica (2026-11-11)

- **Achado prioritario:** a cadeia limpa ainda permitia leitura de todos os cadastros por suporte e exportacao CSV de PII; lembretes tambem aceitavam esse papel. O conjunto havia sido corrigido no worktree principal, mas nao integrado. Commit `e1a2699` integra a guarda compartilhada da fila/exportacao, restringe papeis, projeta metadata operacional, audita CSV sem PII, protege formulas e verifica origem do PATCH administrativo. Testes focados 10/10, check, UTF-8 (592 arquivos), diff check e revisao independente passaram. Sem store, banco, pagamento, Next runtime, cookie real ou CI remoto.
- **Identidade fabricada:** a rota `/artista/[slug]` da cadeia limpa transformava qualquer slug em nome e metadata de artista. Commit `9c93f0c` aplica 404 ate existir perfil verificado, sem links internos/sitemap encontrados. Teste focado 1/1, check, UTF-8 (593 arquivos), diff check e revisao independente passaram; HTTP 404/noindex em runtime Next publicado nao foi comprovado. Proximos candidatos: titularidade de tickets com RBAC desligado e rotulagem editorial de `/journal`.

## Titularidade de tickets e vitrine editorial (2026-11-11)

- **Achado de acesso:** `canReadTicketByCustomerId` retornava true com RBAC desligado antes de conferir ator. Isso expunha lista para papeis autenticados indevidos, detalhe por ID ate a anonimo e resposta por papel autenticado indevido. Commit `6df93a0` exige dono/suporte/admin em todo ambiente, autentica antes da busca no detalhe/resposta, usa 404 uniforme para ID ausente/fora do escopo, verifica origem em criacao/resposta e evita cache nos sucessos privados. Teste de politica e rotas 4/4, check, UTF-8 (594 arquivos), diff e revisao independente passaram. Exposicao em deploy nao foi provada; modo RBAC desligado foi confirmado no codigo. Stores e runtime Next nao foram exercidos.
- **Proximos limites de tickets:** GET lista ainda busca antes de filtrar; a cadeia limpa ainda devolve registro bruto, nao aplica limite de corpo nas mutacoes e nao contem a reabertura por resposta a ticket resolvido. A `main` pendente tem componentes candidatos, mas exige recorte separado e revisao de contratos; nao copiar arquivos mistos indiscriminadamente. Pagamentos/banco seguem fora.
- **Journal:** `c7c8845` remove a promessa de leituras/tempo de leitura de cartões sem artigo e os nomeia destaques editoriais. Check, UTF-8, diff e revisao independente passaram; sem prova visual em navegador. Campo `readTime` permanece na fonte de dados e nao e exibido nesta pagina; limpeza de dados nao foi feita neste recorte.

## Projecao e limites de tickets (2026-11-11)

- **Contrato integrado:** commit `ec7fd03`, branch dependente `audit/nonfinancial-ticket-contract`, aplica `toTicketApiView` nas quatro respostas de tickets. Cliente e suporte recebem somente campos de atendimento, sem `customerId`, ID de ator nas mensagens ou metadata interna; administrador recebe registro completo. `SupportTicketsPage` remove o uso de `customerId`. Criacao aceita ate 32 KiB e resposta ate 16 KiB de JSON pelo parser ja existente; erros 413/422 surgem antes de mutacao. Testes 6/6, check, UTF-8 (595 arquivos), diff e revisao independente passaram; `docs/API_CONTRACTS.md` da branch foi alinhado ao codigo.
- **Limites explicitos:** o teste usa atores/stores simulados; nao prova cookie, runtime Next ou comportamento de planilhas. GET da lista ainda consulta antes de filtrar, com custo/paginacao reservados para a fase de persistencia. Reabrir ticket resolvido por resposta do cliente foi aprovado, mas a transicao depende de alteracao no store; o teste existente simula a resposta do store e nao prova a transicao real. Nao foi incluida nesta fase. Nenhum banco, store ou pagamento foi modificado.

## Contrato de entrada do cadastro (2026-11-11)

- **Achado:** POST inicial aceitava objeto de rascunho quase arbitrario, e-mail sem formato validado e corpo sem limite; PATCH tinha allowlist diferente. O aceite no rascunho podia divergir do campo superior. A tela validava formatos de forma menos estrita que o servidor e dava erro generico para corpos grandes.
- **Correcao local:** commit `717a64b`, branch `audit/nonfinancial-registration-input`, adiciona contrato compartilhado de campos, formatos e limites de nome/senha/contato, ate 16 KiB de JSON por mutacao e consentimento superior canonico. A UI reutiliza validadores de contato, e-mail e URL, limita campos visiveis e orienta sobre 413. Os nomes e a resposta publica da API permanecem; entradas invalidas antes aceitas agora recebem 422. O contrato escrito e o workflow de testes foram alinhados.
- **Prova e limites:** contrato 12/12, edicao 6/6 + progresso 1/1, termos 3/3 + perfil 1/1 + auth/origem 8/8, `npm run check`, UTF-8 (598 arquivos) e diff check passaram. Revisao independente de auth, limites e compatibilidade sem bloqueio apos corrigir paridade da UI para valores brutos e feedback 413. Testes de rota simulam stores; sem navegador, runtime Next, CI remoto, staging ou push. Metadados legados invalidos podem exigir correcao pelo usuario; nao houve migracao nem alteracao de banco/store/pagamento.

## Contexto real dos gates de PR (2026-11-11)

- **Achado P1 reproduzido:** os tres gates de PR consultavam apenas `git diff` do working tree; em checkout limpo da cadeia com 25 commits, todos respondiam PASS sem examinar o delta do PR. O workflow tambem declarava `EXECUTED_CHECKS` antes de executar os checks.
- **Correcao local:** commit `fa6fa57`, branch `audit/nonfinancial-pr-gate-context`, prepara lista NUL merge-base->head e corpo do PR antes de rodar codigo do projeto, com checkout v4 `fetch-depth: 0`, `persist-credentials: false` e permissao `contents: read`. Helper compartilhado rejeita lista PR ausente, vazia ou sem delimitador final; premerge registra `check` e `pr:gate` apenas apos sucesso; push roda `check` separadamente. Template e governanca foram alinhados aos campos e a secao 2.1 exigidos. Os matchers de caminhos financeiros classificam arquivos, sem abrir suas implementacoes.
- **Prova e limites:** teste de 14 casos passou, inclusive ausencia/vazio, arquivo comum, rota auth e ordem real dos checks simulados; `pr:premerge` real passou com lista NUL benigna; `npm run check`, UTF-8 (601 arquivos), diff e revisao independente passaram. Nao houve CI remoto, PR de fork nem protecao de branch verificada. Caso base/head nao estejam no checkout, o preparo falha fechado. Como codigo do PR roda no mesmo job, esse gate nao e protecao isolada contra PR malicioso. `qa:coreops` e gates financeiros requeridos por dominios futuros ainda nao foram executados.
- **Proximos achados independentes:** na cadeia limpa, `POST /api/admin/suppliers/integrations/dimona/test` nao verifica origem, autoriza papeis alem de `platform_admin` e devolve payload externo bruto; o `main` pendente corrige parte, mas ainda grava payload bruto no log. Recorte deve limitar rota/handler/teste sem inspecionar cliente, store, banco ou pagamentos. A saida de conta na cadeia limpa limpa estado local mesmo se DELETE falhar e merece onda seguinte; o `main` contem candidato misto que exige recorte por hunk.

## Teste administrativo de conectividade Dimona (2026-11-11)

- **Achado:** rota POST sem guarda de origem; helper autorizava `finance_admin`/`support_agent`, retornava payload externo bruto e gravava o mesmo payload no log. Sem RBAC configurado, a busca de ator em rota admin lancava excecao nao tratada. Nenhum consumidor interno do campo `detail` foi encontrado.
- **Correcao local:** commit `123dc41`, branch `audit/nonfinancial-dimona-admin-test`, exige origem quando ha cookie antes do handler, RBAC configurado e ator `platform_admin` antes do ping. Respostas do handler sao privadas e contem somente estado/erro generico; log conserva status numerico, sucesso e erro generico com `responsePayload: null`. Contrato da API e CI de teste alinhados. O fallback de ator em desenvolvimento continua sujeito a opt-in explicito da politica existente.
- **Prova e limites:** 4 testes focados passaram (503/401/403 sem ping/log, 200/502 e rejeicao de promessa sem payload, CSRF real na rota antes do handler); `npm run check`, UTF-8 (602 arquivos), diff e revisao independente passaram. Cliente externo e store foram simulados e nao inspecionados; sem runtime Next, chamada real ao provedor, CI remoto, staging ou push. Nenhum modulo de banco ou pagamento foi alterado. Saida de conta nao confirmada segue como proxima onda independente.

## Confirmacao de logout no cliente (2026-11-11)

- **Achado P2:** na cadeia limpa, `UserContext.logout()` descartava identidade local mesmo quando DELETE falhava. `/account` redirecionava para login incondicionalmente e `/login` permitia continuar com a conta durante a tentativa. Um GET de sessao/cadastro iniciado antes da saida tambem poderia restaurar estado depois do reset.
- **Correcao local:** commit `450cfc6`, branch `audit/nonfinancial-logout-confirmation`. DELETE `2xx` confirma saida; em falha, um GET sem cache so confirma ausencia se retornar `authenticated:false` e `session:null`. Resultado inconclusivo preserva conta e oferece nova tentativa. Geracao de sessao invalida respostas antigas durante/depois do logout. Os dois consumidores exibem progresso/erro e impedem acao concorrente de saida; contrato e gate de teste foram alinhados.
- **Prova e limites:** 4/4 testes do contrato, 19/19 testes adjacentes de sessao/papel, `npm run check`, UTF-8 (605 arquivos), diff e revisao independente passaram. Chromium local com APIs simuladas passou 7/7 cenarios, inclusive resposta tardia de cadastro apos sucesso e falha; sem pageerrors. O GET de sessao antigo nao foi provocado via UI e foi verificado por revisao do codigo. Cookie/servidor reais, abas concorrentes, CI remoto, push e staging nao foram validados. Uma troca de papel ativa em paralelo pode reemitir cookie depois do DELETE; revogacao/serializacao confiavel depende de fronteira de sessao persistida, reservada para a fase final. Nenhum pagamento, store ou banco foi alterado.

## Sincronizacao de sessao entre abas (2026-11-11)

- **Achado P2:** a cadeia limpa de logout limpava apenas o `UserProvider` da aba iniciadora. Outra aba podia continuar exibindo nome e dados privados ja carregados; troca de papel alterava o cookie sem revalidar a UI das outras abas. Nao foi demonstrado bypass de autorizacao no servidor.
- **Correcao local:** commit `404aa2f`, branch `audit/nonfinancial-cross-tab-session`. Logout confirmado emite evento para limpar e redirecionar outras abas; PATCH de papel aceito emite evento para recarregar. `BroadcastChannel` identifica a origem para ignorar o proprio eco, com fallback por evento `storage`. A aba receptora invalida respostas antigas antes de reset/reload.
- **Prova e limites:** Chromium local em duas abas passou 5/5 cenarios, incluindo logout confirmado/incerto, troca de papel sem reload da emissora, fallback e GET de cadastro atrasado; APIs simuladas e nenhum pageerror. `npm run check`, teste de logout 4/4, UTF-8 (604 arquivos), diff e revisao independente passaram. Cookie real, CI remoto, staging e publicacao nao foram validados. PATCH concorrente ainda pode reemitir cookie apos DELETE; requer fronteira de sessao persistida na fase final.

## Escopo do CSV e do filtro da fila de cadastros (2026-11-11)

- **Achado P2:** o botao de exportacao iniciava URL com `limit=1200`, mas sobrescrevia por `limit=40` e enviava `offset` ignorado pelo endpoint. Assim, o CSV nunca excedia os primeiros 40 registros. A tela filtrava `Criticos 24h+` e calculava contagens apenas sobre a pagina atual sem explicitar esse escopo; podia anunciar zero com criticos em paginas seguintes.
- **Correcao local:** commit `383d3bf`, branch `audit/nonfinancial-registration-export-scope`, remove a sobrescrita e o parametro sem efeito. Botao e nota informam teto de 1.200 e filtro critico aplicado nesse lote; filtro, contagens e vazio na tela indicam a ultima pagina carregada, inclusive durante nova carga/erro. Nenhuma fonte de dados foi alterada.
- **Prova e limites:** teste do handler 8/8, `npm run check`, UTF-8 (604 arquivos), diff e revisao independente passaram. Chromium com cookie admin de desenvolvimento e APIs simuladas mostrou segunda pagina sem criticos e URL `limit=1200&status=incomplete&role=customer&quick=critical`, sem offset; nenhum pageerror. Filtro critico global e exportacao integral exigem filtro/paginacao na fonte de dados antes do corte e ficam para a fase final de persistencia. Sem store real, CI remoto, staging ou push.

## AUD-AGENT-CATALOG-20261128 — dependencia externa nao versionada no roteamento de agentes

- **Data e estado:** 2026-11-28; correcao proposta na branch `fix/agent-catalog-ci-dependency-20261128`, aguardando testes de CI e revisao. Nao concluida e nao integrada a `main`.
- **Baseline investigado:** `main@88804f9254673b04a658ca8970e0b48f630a890e`; workflow `Quality And Smoke`, execucao https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46150716977, etapa `Agent Route Tests`.
- **Fato observado:** cinco testes de `tests/agent-context.test.mjs` falharam por `Unable to locate skills/CATALOGO.md`. `scripts/lib/skill-catalog.mjs` procura o catalogo no diretorio `skills/` do repositorio ou de seu pai; a arvore versionada do commit investigado nao possui esse arquivo.
- **Causa comum:** uma dependencia de recomendacao de habilidades nao versionada impede `buildAgentRoute` de concluir inclusive a classificacao basica da missao. Cinco falhas sao sintomas da mesma causa.
- **Limite da decisao:** o projeto nao comprovou qual catalogo real deve ser instalado nem quais habilidades existem. Proibido criar um catalogo ficticio ou declarar recomendacoes disponiveis sem fonte.
- **Correcao proposta:** verificar explicitamente a disponibilidade do arquivo; quando ausente, continuar classificacao e retorno dos controles de frente ativa, com `skillCatalogStatus=missing`, `catalogSize=null`, `recommendedSkills=[]` e aviso visivel. A leitura explicita do catalogo por `loadSkillCatalog` permanece estrita e falha quando o arquivo e obrigatorio.
- **Prova requerida:** `npm run test:agent-route` com catalogo ausente/presente e `npm run check` no ambiente de CI; revisar o diff; nao inventar habilidade, nao alterar pagamentos, banco, catalogo comercial, UX, autorizacao nem outras rotas.
- **Risco residual:** o roteamento continua sem recomendacoes enquanto nao existir um catalogo genuino e validado. Esta proposta NAO verifica a qualidade/seguranca do conteudo de um catalogo futuro.
- **Condicao de encerramento:** somente apos PR revisado, CI aprovado, integracao comprovada na `main` e registro de resultado. Se a verificacao falhar, preservar o erro e investigar apenas a nova evidencia.

## AUD-CI-FINANCIAL-GATE-20261128 — verificação financeira indevida no CI de código

- **Estado:** análise confirmada, separação proposta em `ci/separate-financial-readiness-gate-20261128`; CI do commit `929d935b` em PASS (execução 46159932724). Revisão independente e integração ainda pendentes; qualquer commit posterior exige verificação própria. O registro não libera pagamento nem autoriza publicação.
- **Evidência:** `main@88804f9` e PR nº 2 (https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46155296978): `Agent Route Tests` e `Pre-Merge Gate` passaram; `Critical Alerts` reprovou devido a `CRIT-PAY-REAL-001` e `CRIT-PAY-REAL-002` sem prestador e MySQL configurados no executor de PR. `Build` e testes de navegação foram ignorados após a reprovação.
- **Causa comum:** `.github/workflows/quality-and-smoke.yml` invocava `npm run alert:critical` incondicionalmente em PR/push; o script `scripts/ops/critical-alerts.mjs` verifica configurações de pagamento e banco que não são condições para executar testes de código.
- **Decisão proposta:** CI comum conserva lint, tipos, testes, compilação e smoke; um teste reproduz a falha explícita do alerta financeiro sem credenciais. `npm run alert:critical` continua rigoroso, sem alteração da sua implementação, e é executado no fluxo manual `Financial Configuration Readiness` em `main` com ambiente `financial-readiness`. O runbook de cutover mantém esse alerta como precondição de operação.
- **Risco e limite:** o workflow manual e seu nome de ambiente não constituem, por si, revisão humana ou proteção real; administrador deve configurar revisores, restrições de branch e segredos do ambiente. `PASS` no alerta não prova credenciais válidas nem homologação. Não executar pagamento real, migration ou deploy por este trabalho.
- **Prova exigida:** `test:financial-gate-boundary` prova separação e falha fechada; CI deve executar testes, `pr:premerge`, build e smoke, e não deve depender de configuração financeira para testes de código. Executar o workflow manual somente com ambiente preparado, e manter bloqueio de cutover até validações externas.
- **Dependência de integração:** a branch parte de `fix/agent-catalog-ci-dependency-20261128` (PR nº 2). Integrar com ordem e revisão explícitas para não deixar duas linhas paralelas; não declarar merge antes de verificar `main`.

### Complemento de integracao do AUD-CI-FINANCIAL-GATE-20261128 — build e MySQL isolado (2026-11-28)

- **Nova evidência:** PR nº 3, execução https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46157031245: testes de agentes, fronteira financeira e `Pre-Merge Gate` passaram. O Next 15 compilou, mas `next build` falhou ao gerar `/` com `mysql_persistence_required_in_production_environment`; smoke não foi executado.
- **Redescoberta evitada:** `docs/NONFINANCIAL_AUDIT_STATUS.md` já registrava a mesma falha em `/`. Código confirmou `app/page.tsx -> getPublishedShopProducts -> listCatalogItems -> getMysqlPool -> shouldUseMysql`.
- **Correção delimitada proposta na mesma PR nº 3:** reutilizar `mysql:8.4` do runbook, com contêiner, banco e credenciais descartáveis por execução no GitHub Actions; verificar URL local antes da migração, executar o migrador existente, aplicar `PAYMENT_PERSISTENCE=mysql` somente nas etapas de compilação/execução e validar HTTP. A home passa a `force-dynamic` para ler catálogo publicado na requisição, sem congelar no artefato de compilação o resultado vazio do QA.
- **Regressão preventiva:** teste de fronteira verifica MySQL QA local, ausência de segredos reais na CI e home dinâmica. No catálogo vazio, `/product/1` deve responder `404`; esse resultado não prova compra de produto nem fluxo completo.
- **Status:** PROPOSTA EM PR, NÃO HOMOLOGADO. O commit `929d935b` passou em CI completo, build e smoke no MySQL isolado (execução 46159932724); verificação de HEAD posterior, revisão independente e integração comprovada ainda são necessárias. Se novas falhas surgirem, registrar a causa independente sem expandir para banco ou pagamento de produção.

### Complemento de prova da vitrine publicada — PR #3 (2026-11-28)

- **Escopo:** teste dirigido `scripts/qa/qa-storefront-live-published.mjs` na rotina de CI da PR #3, com `mysql:8.4` descartavel ja configurado; nao executa o fluxo administrativo de curadoria nem valida compra/pagamento.
- **Precondicoes obrigatorias:** GitHub Actions em evento `pull_request` ou `push`; flag `QA_DISPOSABLE_MYSQL=true`; URL local `127.0.0.1:3306/useruah_ci`, usuario QA e senha efemera conforme padrao do workflow. O script recusa ambiente nao correspondente antes de qualquer conexao ou escrita.
- **Prova planejada:** inserir um item QA inicialmente `draft`; confirmar ausencia na home e 404 na rota de produto; marcar `published` no banco efemero; confirmar nome na home, na loja e na rota de produto; alterar nome no banco e provar que uma nova resposta da home exibe o estado atualizado. Remover exclusivamente o registro criado no bloco `finally`.
- **Fonte da estrutura:** `infra/mysql/init/001_payments.sql`, `lib/catalog-item-store.ts`, e os campos de catalogo ja usados em `scripts/qa/qa-catalog-curation-integration.mjs`. A insercao direta existe somente para testar apresentacao HTTP com fixture e nao substitui regras de aprovacao de obra ou publicacao por API.
- **Evidencia executada:** o commit `5b42bc539c73164bbd3f0dfd5ccaa3fed377f180` passou no CI GitHub Actions [46177184835](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46177184835), inclusive testes de agentes, fronteira financeira, pre-merge, compilacao, smoke publico e `Published Storefront Smoke`. O log do ultimo registra PASS para `draft_hidden`, `draft_product_404`, `published_home`, `published_shop`, `published_product_page` e `home_refresh_after_update`.
- **Revisao tecnica local:** relato de segunda avaliacao sem bloqueio funcional comprovado e veredito APTA PARA REVISAO FORMAL; avaliou 11 arquivos, sem mutacoes ou integracao. Essa revisao por agentes nao substitui aprovacao formal independente no GitHub. Lacunas de visualizacao/hidratacao no navegador e falha/latencia do armazenamento nao foram validadas nesse teste e nao podem ser declaradas aprovadas.
- **Estado vigente:** provas tecnicas da PR nº 3 confirmadas no SHA acima; alteracoes documentais posteriores exigem nova CI propria. PR ainda nao integrada na branch da nº 2 nem na `main`; protecao da `main` e ambiente financeiro continuam condicionados a configuracao administrativa. Nao realizar homologacao financeira ou deploy por inferencia.
