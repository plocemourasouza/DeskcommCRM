# oSystems CRM — estratégia de ramos do fork (Fase 61, 12/12/2026)

Repositório local: WSL Ubuntu `/home/paulo/Development/DeskcommCRM` (usuário `paulo`).
Remotos: `origin` = upstream `melgarafael/DeskcommCRM` (push DESABILITADO, fica assim);
`fork` = `plocemourasouza/DeskcommCRM` (o nosso).

| Ramo | O que é | Regra |
|---|---|---|
| `main` (no fork) | espelho FIEL do `main` do upstream | só avança por fast-forward; nunca recebe commit nosso |
| `osystems/main` | o PRODUTO oSystems = upstream + nossos commits | ramo padrão do fork; recebe o upstream só por PR de sync |
| `sync/upstream-AAAAMMDD` | merge do `main` (upstream) dentro de `osystems/main` | nasce de `osystems/main`; vira PR para `osystems/main`; só entra com o CI verde |
| `feat/*`, `fix/*` | trabalho nosso | nasce de `osystems/main`, volta por PR |
| `local/previa` | o ramo histórico do CRM em uso | congelado em f46d9aac41 (= ponto de partida de `osystems/main`); não apagar |

## Como mantemos o merge barato
- Mudança nossa em arquivo PRÓPRIO sempre que der:
  - tema/layout: `app/osystems/osystems.css` (tokens, vidro, `.ambient-*`), importado por UMA linha no `app/globals.css`;
  - componentes: `components/osystems/*`; lógica: `lib/osystems/*`;
  - marca: `lib/osystems/marca.ts` (UMA constante com o nome "oSystems CRM").
- Arquivo do upstream só ganha o gancho mínimo (um import, um atributo `data-*`, uma classe).
- Migration nossa sempre com número e carimbo DEPOIS do maior do upstream, conferida com
  `pnpm checar:colisao-de-migration`, e com o apêndice no fim do `supabase/baseline.sql`.
- Nunca renomear identificadores internos (pacote, containers, banco, rotas, migrations, tabelas).

## Sincronização
- Diária, automática: `.github/workflows/osystems-sync.yml` (no `osystems/main`, ramo padrão):
  1. avança `main` = `upstream/main` (fast-forward; se não for fast-forward, PARA e abre issue);
  2. cria `sync/upstream-AAAAMMDD` a partir de `osystems/main` e faz `git merge main`;
  3. sem conflito: roda a verificação (typecheck, lint, test:unit, cercas, checar migrations) e abre PR
     para `osystems/main` com o resultado; conflito: abre PR/issue com a lista de arquivos em conflito
     e NÃO resolve. Nunca faz merge sozinho.
- Manual (igual ao que a Fase 61 fez): ver `x61-conflitos.md`.
