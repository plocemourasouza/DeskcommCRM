# Layout oSystems — pontos tocados no código do upstream (para o sync)

Fases 61, 62 e 66. Tudo o mais está em arquivos próprios do fork: `components/osystems/*`,
`lib/osystems/*`, `app/osystems/osystems.css`, `tests/unit/osystems-*`, `tests/e2e/osystems-layout.spec.ts`.

## Fase 66 (vidro por padrão, fora da Inbox, cartão escuro, etiquetas fixas, arte do símbolo)

| Arquivo do upstream | O que mudou | Se conflitar no sync |
|---|---|---|
| `app/layout.tsx` | +1 import (`ambientePadraoDaInstalacao`) e +1 atributo no `<html>`: `data-osys-ambiente-padrao={ambientePadraoDaInstalacao()}` | manter o lado do upstream e reaplicar as 2 linhas logo depois de `data-theme="light"` |
| `app/app/_components/AppShell.tsx` | +1 import (`useVidroDoApp`) e +1 chamada `useVidroDoApp();` | reaplicar a chamada no corpo do `AppShell`, antes do `return` |
| `components/inbox/CRMSidePanel.tsx` | +1 import (`AlternarTomDoCartao`); o título "Contato" da seção `inbox-contato` fica num `div flex` com o botão ao lado | reaplicar o `div`; o `Card` continua filho DIRETO da `section` (o CSS do cartão depende disso) |
| `components/inbox/ConversationTagsEditor.tsx` | +1 import e +1 bloco `<SugestoesFixasDeEtiqueta …/>` antes do `DialogoDeNovaEtiqueta` | reaplicar o bloco; se o upstream renomear `suggestions`/`draft`/`setSugestao`/`add`, ajustar as props |
| `lib/i18n/dicionario.ts` | +4 chaves no bloco `// oSystems (fork)` | ficar com os dois lados |

Não mudou: `DEFAULT_APP_NAME` (o upstream proíbe), o catálogo do menu (o produto já tem os grupos e a
ordem do arquivo de instruções; `tests/unit/osystems-layout-3.test.tsx` prende isso), banco/migrations.

## Ligar/desligar o vidro padrão da instalação

`OSYS_AMBIENTE_PADRAO` no `.env` do app: `quente` (de fábrica, sem a variável), `escuro`, `aurora` ou
`padrao` (sem vidro para quem nunca escolheu). Lido em runtime pelo layout raiz — basta recriar o
container do app, sem rebuild. A escolha de cada pessoa (botão do topo / Ctrl+K) continua valendo por
cima do padrão, e fica guardada no navegador.

## Capturas da Fase 66

Provas visuais do layout 3 (tiradas pela `tests/e2e/osystems-layout.spec.ts` na pilha isolada, depois das
transições; 1366 e 1920 px): vidro padrão, os três fundos, conversa selecionada, nota interna, painel
aberto/recolhido, cartão do contato claro/escuro, telas fora da Inbox, menu, tema claro com vidro, "Padrão" e marca.

- `evidence/osystems-layout-3/0-marca-barra-1366.png`
- `evidence/osystems-layout-3/0-marca-login-1366.png`
- `evidence/osystems-layout-3/1-inbox-aurora-1366.png`
- `evidence/osystems-layout-3/1-inbox-aurora-1920.png`
- `evidence/osystems-layout-3/1-inbox-escuro-1366.png`
- `evidence/osystems-layout-3/1-inbox-escuro-1920.png`
- `evidence/osystems-layout-3/1-inbox-quente-1366.png`
- `evidence/osystems-layout-3/1-inbox-quente-1920.png`
- `evidence/osystems-layout-3/2-conversa-selecionada-1366.png`
- `evidence/osystems-layout-3/2-conversa-selecionada-1920.png`
- `evidence/osystems-layout-3/3-nota-interna-1366.png`
- `evidence/osystems-layout-3/3-nota-interna-1920.png`
- `evidence/osystems-layout-3/4-painel-aberto-1366.png`
- `evidence/osystems-layout-3/4-painel-aberto-1920.png`
- `evidence/osystems-layout-3/4-painel-recolhido-1366.png`
- `evidence/osystems-layout-3/4-painel-recolhido-1920.png`
- `evidence/osystems-layout-3/5-padrao-sem-vidro-1366.png`
- `evidence/osystems-layout-3/6-cartao-claro-1366.png`
- `evidence/osystems-layout-3/6-cartao-claro-1920.png`
- `evidence/osystems-layout-3/6-cartao-escuro-1366.png`
- `evidence/osystems-layout-3/6-cartao-escuro-1920.png`
- `evidence/osystems-layout-3/6-fora-da-inbox-contatos-1366.png`
- `evidence/osystems-layout-3/6-fora-da-inbox-contatos-1920.png`
- `evidence/osystems-layout-3/6-menu-1366.png`
- `evidence/osystems-layout-3/6-menu-1920.png`
- `evidence/osystems-layout-3/6-padrao-tema-claro-1366.png`
- `evidence/osystems-layout-3/6-padrao-tema-claro-1920.png`
- `evidence/osystems-layout-3/6-padrao-tema-escuro-1366.png`
- `evidence/osystems-layout-3/6-padrao-tema-escuro-1920.png`
- `evidence/osystems-layout-3/6-tema-claro-com-vidro-1366.png`
- `evidence/osystems-layout-3/6-tema-claro-com-vidro-1920.png`
- `evidence/osystems-layout-3/6-vidro-padrao-1366.png`
- `evidence/osystems-layout-3/6-vidro-padrao-1920.png`
