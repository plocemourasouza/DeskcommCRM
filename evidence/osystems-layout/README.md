# oSystems — Inbox em Obsidian Glassmorphism provada pela tela (Fase 61, 12/12/2026)

Capturas de `tests/e2e/osystems-layout.spec.ts`, build de produção (`pnpm e2e:build`) contra um Supabase
local ISOLADO (project_id `osys-x61`, API 56321, DB 56322, banco fresco do `supabase/baseline.sql`), app na
porta 3107, nome da instalação de teste "oSystems CRM" em `platform_branding.app_name`. Dados fictícios
criados pela própria spec (canal, 2 contatos, 2 conversas, 3 mensagens cada) e apagados no fim.

| Captura | O que prova |
|---|---|
| `1-inbox-quente-1366.png`, `1-inbox-quente-1920.png` | fundo Quente: casca de vidro (0,74), fila (0,56) e leitura (0,80) — medidas no teste —, cartão claro do contato, bolhas recebida/enviada |
| `1-inbox-escuro-1366.png`, `1-inbox-escuro-1920.png` | fundo Escuro (`.ambient-dark`) |
| `1-inbox-aurora-1366.png`, `1-inbox-aurora-1920.png` | fundo Aurora (`.ambient-aurora`) |
| `2-conversa-selecionada-1366.png`, `2-conversa-selecionada-1920.png` | conversa selecionada na fila: `rgba(255,255,255,0.1)` + pílula invertida |
| `3-nota-interna-1366.png`, `3-nota-interna-1920.png` | modo Nota interna: compositor em areia (`rgba(229,212,190,0.1)`) e pílula ativa em areia com texto escuro |
| `4-painel-aberto-1366.png`, `4-painel-aberto-1920.png` | painel de CRM aberto (> 200 px) |
| `4-painel-recolhido-1366.png`, `4-painel-recolhido-1920.png` | painel recolhido (< 60 px) pela Command Palette (Ctrl+K → "Recolher ou abrir o painel do contato") |
| `5-padrao-sem-vidro-1366.png` | "Padrão": o botão do topo desliga o vidro e a Inbox volta ao visual de sempre |

Resultado: 13/13 na rodada final (junto com `marca-aparencia`, 26/26).
