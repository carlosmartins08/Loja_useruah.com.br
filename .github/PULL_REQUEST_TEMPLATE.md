## Missao e resultado verificavel

- Missao:
- Resultado esperado:
- Tipo da mudanca: [selecione exatamente um e substitua este texto: feat | fix | docs | chore]
- Nivel de risco: [selecione exatamente um e substitua este texto: low | medium | high | critical]
- Documento fonte:

## Autoridade e escopo

- Frente ativa ou documento de dominio consultado:
- Secao de `docs/CODEBASE_MAP.md` consultada:
- Arquivos e camadas afetados:
- Contrato, estado, rota ou permissao alterados:
- Revisor responsavel pelo dominio:

## Validacao

- Se houver impacto na interface ou jornada, indicar as evidências e o resultado de cada aceite (visual e funcional) conforme `docs/FRONTEND_SCREEN_REVIEW_CHECKLIST.md`.

- [ ] `npm run check`
- [ ] `git diff --check`
- [ ] Gate de dominio executado ou nao aplicavel (informar):
- [ ] QA mutavel nao foi executado sem ambiente descartavel autorizado

## Risco e rollback

- Risco principal:
- Plano de rollback:
- Pendencias ou limites conhecidos:

## Checklist de governanca

- [ ] Segui `CONTRIBUTING.md`.
- [ ] Nao dupliquei rota, store, regra ou documento.
- [ ] Atualizei documentos fonte quando regra, contrato ou localizacao mudaram.
- [ ] Para mudanças críticas, conferi os dois registros exigidos na seção 9 de `docs/PR_TEMPLATE_EXECUTION_GOVERNANCE.md`.
- [ ] Para RBAC, rota ou contrato de papel, consultei `docs/USER_360_ROLE_ALIGNMENT.md` e `docs/PR_TEMPLATE_EXECUTION_GOVERNANCE.md`.

## 2.1) Validacao 360 de usuario/papel

- Papel(is) afetado(s):
- Documento de reconciliacao consultado:
- Papel no dominio (`docs/ROLES_MATRIX.md`) confere com runtime/sessao?:
  - [ ] Sim
  - [ ] Nao
- Papel no runtime/sessao confere com rota frontend (`docs/WORKFLOW_RBAC_ACCESS_MATRIX.md`)?:
  - [ ] Sim
  - [ ] Nao
- Papel confere com contrato/API (`docs/API_CONTRACTS.md`)?:
  - [ ] Sim
  - [ ] Nao
