---
trigger: always_on
description: Regras do layout oSystems (Obsidian Glassmorphism) para a Inbox e o painel de CRM
---

# oSystems CRM — regras de UI para o agente (Antigravity)

Este repositório é o FORK **oSystems CRM** do DeskcommCRM. O produto recebe o upstream todo dia
(`docs/osystems/ramos.md`); por isso toda mudança visual segue estas regras.

## Fonte do desenho
- Especificação: `docs/osystems/instrucoes-osystems-inbox-crm.md` (Obsidian Glassmorphism Editorial).
- Implementação de referência (Fase 61): `app/osystems/osystems.css`, `components/osystems/*`,
  `lib/osystems/*`, testes `tests/unit/osystems-*.test.ts(x)` e `tests/e2e/osystems-layout.spec.ts`.

## Regras de adaptação (obrigatórias)
1. **Só reestilizar o que EXISTE.** Item da especificação sem funcionalidade no produto (ver
   `docs/osystems/lacunas.md`) NÃO é inventado: ou mapeia para a rota/feature real, ou fica fora.
2. **Arquivos próprios.** Tokens, camadas de vidro e fundos em `app/osystems/osystems.css` (importado
   por UMA linha do `app/globals.css`); componentes em `components/osystems/`; lógica em `lib/osystems/`.
   Em arquivo do upstream, só o gancho mínimo (um import, um atributo `data-*`). Nunca renomear
   identificadores internos (pacote, containers, banco, rotas, migrations, tabelas).
3. **Tema por classe/atributo.** O vidro só vale com a Inbox na tela e um fundo escolhido
   (`.ambient-warm|dark|aurora` no `<body>`, `data-osys-ambiente` no `<html>`); a escolha é do usuário
   (botão do topo e Ctrl/Cmd+K). "Padrão" = o visual de sempre.
4. **Cores da marca e trava de contraste.** O vidro troca SUPERFÍCIES; o texto vem do tema escuro do
   produto (Configurações › Marca, cores do tema com trava de contraste). Não fixe cor de texto que
   ignore o tema, exceto nos pares já medidos em `tests/unit/osystems-contraste.test.ts`.
5. **Acessibilidade.** Contraste AA (4,5:1) no chat e nos cards — acrescente o par no teste de
   contraste; foco visível; `prefers-reduced-motion` desliga transições.
6. **Tipografia e ícones.** Geist (`components/osystems/fonte-geist.ts`, pacote `geist`, sem rede no
   build); `tabular-nums` em horários, contadores, telefones e tempos; ícones pelo barril
   `@/lib/ui/icons` (nunca direto do pacote), traço 1.6.
7. **Micro-interações com teste.** Seleção na fila, cross-fade 150–200 ms, modo Nota interna,
   Command Palette — cada mudança vem com teste unitário e captura no e2e visual.
8. **Provas antes de entregar:** `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, `pnpm cercas` e o
   e2e visual em banco ISOLADO (nunca o Supabase do CRM em uso, portas 54321-54324).

## O que pedir ao agente
- "Revise o visual da Inbox contra `docs/osystems/instrucoes-osystems-inbox-crm.md` seguindo
  `.agent/rules/osystems-ui.md`; proponha ajustes só em `app/osystems/osystems.css` e
  `components/osystems/`, sem inventar funcionalidade."
