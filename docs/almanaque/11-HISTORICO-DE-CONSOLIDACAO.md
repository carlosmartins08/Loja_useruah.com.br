# 11 · Histórico de consolidação

Fotografia de 21/12/2026. Os links identificam as versões examinadas. Para decidir uma integração futura, confirmar novamente as referências e o estado da revisão no servidor.

| Marco | Versão examinada | Consequência |
|---|---|---|
| Base local | [88804f9](https://github.com/carlosmartins08/Loja_useruah.com.br/commit/88804f9254673b04a658ca8970e0b48f630a890e) | Referência inicial do almanaque |
| [PR 1](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/1) | `e0a1472f1b7e00824d0f46751a5dc7cec1d3a328` | Rascunho documental na fotografia. Rever README, matriz de agentes e mapa do código antes de integrar |
| [PR 3](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/3) | `56688aae2a1ca28db532caae285610695fdf0c36` | Incorporada à branch da PR 2 |
| [PR 2](https://github.com/carlosmartins08/Loja_useruah.com.br/pull/2) | `ed97c1310896937ebe1e7811180caaaf4aa0efa9` | Ainda aberta na fotografia. [CI registrada](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46179828279) |

As pontas examinadas das PRs 2 e 3 têm a árvore `7ba5135506983dbea4e055ea6e67811432f3c8b1`. Seus históricos diferem. Para reproduzir a comparação local com os objetos disponíveis, use `git diff --stat 56688aa ed97c13` e `git diff --stat 88804f9 ed97c13`. O segundo recorte inclui a home dinâmica. A [prova anterior da vitrine](https://github.com/carlosmartins08/Loja_useruah.com.br/actions/runs/46177184835) verificou produto publicado e atualização da home em uma revisão da PR 3.

## Preservação de trabalho local

O inventário inicial encontrou 69 worktrees e dois conjuntos de mudanças sem commit, relativos à janela de campanha e à reconciliação de suporte. Os backups foram conferidos naquela ocasião. Em retomada posterior, o Git marcou o worktree de revisão como `prunable`. Isso exige verificar a localização e a preservação do trabalho antes de qualquer limpeza.

A cópia de aplicação sem Git examinada separadamente tinha rotas próprias. Autoria, precedência e uso em produção ficaram sem comprovação. Os manifestos detalhados permanecem no inventário local. Consulte [divergências](10-DIVERGENCIAS-E-PENDENCIAS.md) antes de decidir que uma versão substitui outra.

[Índice](README.md) · [Próximo capítulo](12-PROTOCOLO-DE-ATUALIZACAO.md)
