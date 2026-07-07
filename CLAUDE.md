# Instruções para a IA — geodemo-brasil

As regras globais de `~/.claude/CLAUDE.md` valem aqui (pt-BR, comandos de
1 linha em sintaxe cmd, commits sem cara de IA), **com um regime de git
diferente**, descrito abaixo.

## Regime de git deste projeto

- Aqui a IA **pode** operar o git (o `.claude/settings.json` define
  `CLAUDE_GIT_LIBERADO=1`, liberando o hook global), mas com fronteiras:
  - Trabalhar em branch de feature/fix; **nunca** commitar direto na `main`.
  - `push`, abertura de PR (via `gh`) e `merge` **só com autorização
    explícita do usuário no turno** — o padrão do projeto é: push da
    branch + PR → usuário revisa → CI verde → usuário autoriza o merge.
- Deploy: GitHub Pages via `npm run deploy` (gh-pages a partir de `dist/`).

## Fluxo de trabalho

- Validação: `npm run lint` → `npm run format:check` → `npm run test` →
  `npm run build`. E2E: `npm run test:e2e` (Playwright, usa o preview do
  Vite na porta 4173 — se a porta ficar presa, matar via PowerShell,
  nunca `taskkill /PID` no bash).
- Stack: Vite + JS puro, testes com `node --test`, e2e com Playwright,
  CI no GitHub Actions (`gh run list`/`gh run watch` para acompanhar).
