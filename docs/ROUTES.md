# Routes

Data de revisao global: 2026-10-30
Revisao do inventario e destinos: 2026-10-30 — confronto com paginas, layouts, aliases e consumidores de navegacao.
Owner: Produto + Engenharia + Operacoes

## Regra de ouro
- Namespace canonico e a referencia interna.
- Alias legado existe so para compatibilidade transitória externa.
- Dashboard nao pode apontar para rota que o proprio guard bloqueia.

## Home canonica por papel
| Papel | Home canonica | Guard/layout |
| --- | --- | --- |
| `customer` | `/account` | `app/account/layout.tsx` |
| `artist` | `/artist` | `app/artist/layout.tsx` |
| `community_manager` | `/community` | `app/community/layout.tsx` |
| `affiliate` | `/affiliate` | `app/affiliate/layout.tsx` |
| `supplier` | `/supplier` | `app/supplier/layout.tsx` |
| `curator` | `/curation` | `app/curation/layout.tsx` |
| `support_agent` | `/support` | `app/support/layout.tsx` |
| `production_operator` | `/production` | `app/production/layout.tsx` |
| `finance_admin` | `/finance` | `app/finance/layout.tsx` |
| `platform_admin` | `/admin` | `app/admin/layout.tsx` + acesso aos namespaces operacionais canonicos |

## Namespaces canonicos por responsabilidade
- `/account/*`: jornada do cliente.
- `/artist/*`: ambiente autoral.
- `/community/*`: ambiente de campanhas e comunidade.
- `/affiliate/*`: ambiente de links e performance de afiliacao.
- `/supplier/*`: operacao do fornecedor.
- `/curation/*`: trabalho editorial de obra e catalogo.
- `/support/*`: atendimento operacional.
- `/production/*`: fila operacional de producao e envio.
- `/finance/*`: operacao financeira.
- `/admin/*`: cockpit e governanca de plataforma.

## Superficies cross-role
- `/admin/impact-reviews`: superficie canonica de governanca cross-role.
- `platform_admin` ve todos os dominios; `curator` ve catalogo/campanhas e `finance_admin` ve o dominio financeiro.
- `support_agent` nao acessa a fila geral enquanto nao existir uma projecao vinculada ao caso de atendimento.
- Esta rota nao deve redirecionar para `/curation`.

## Superficies publicas de atribuicao
- `/artista/[slug]`: atualmente retorna 404 para todos os slugs; somente deve resolver quando houver fonte autoritativa de perfis verificados.
- `/c/[campaignId]`: renderiza somente campanha com status ativo dentro da janela inclusiva de datas; estados indisponiveis sao genericos. A resposta usa `Cache-Control: no-store`.
- `/c/[campaignId]/shop`: valida status ativo e janela inclusiva `startsAt`/`endsAt` no fuso operacional antes de redirecionar para `/shop?campaignId=...`; campanhas ausentes, inativas ou fora da janela voltam para `/shop` sem contexto.
- `/af/[slug]`: captura contexto publico de referral e redireciona para o destino do link.
- Essas superficies nao viram namespaces operacionais; as rotas de redirecionamento conservam contexto publico para a proxima etapa da jornada.

## Aliases legados permitidos
- `/admin/support` -> `/support`
- `/admin/support/:orderId` -> `/support/:orderId`
- `/admin/production` -> `/production`
- `/admin/finance/payouts` -> `/finance/payouts`
- `/finance/dashboard` -> `/finance`
- `/account/artist` -> `/artist`
- `/account/community` -> `/community`
- `/account/supplier` -> `/supplier`
- `/account/affiliate` -> `/affiliate`
- `/support/escalations` -> `/support/tickets` (redirect from legacy entry; no impact-review queue for support)

## Regras de redirect
- Aliases de `next.config.ts` sao mantidos em um unico lugar; `/support/escalations` e uma pagina legada dedicada que chama `redirect('/support/tickets')`.
- Redirect legado nao legitima uso interno.
- Navegacao interna deve apontar direto para o namespace canonico.
- `platform_admin` pode usar as superficies operacionais canonicas sem depender de `/admin/support` ou `/admin/production`.
- As paginas legadas de `app/admin/support`, `app/admin/production`, `app/admin/shipments`, `app/admin/finance/payouts` e `app/finance/dashboard` nao devem mais existir montadas no app tree.

## Regras de dashboard
- Papel nao-customer nao aponta para `/account/*`.
- Quando a jornada propria ainda nao existir, o card deve ir para:
  - uma pagina neutra do proprio papel; ou
  - ser removido temporariamente.

## Regra de saneamento estrutural
- Nao reexportar pagina de outro papel para fingir jornada dedicada.
- Se o comportamento for realmente compartilhado, extrair view neutra em `components/**`.
- Se a semantica for diferente, criar pagina propria do papel com copy e contrato corretos.
