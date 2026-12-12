# oSystems — Inbox em Obsidian Glassmorphism provada pela tela (Fases 61 e 62)

Capturas de `tests/e2e/osystems-layout.spec.ts`, build de produção (`pnpm e2e:build`) contra um Supabase
local ISOLADO (project_id `osys-x61`, API 56321, DB 56322, banco fresco do `supabase/baseline.sql`), app na
porta 3107. A spec grava "oSystems CRM" em `platform_branding.app_name` do banco de TESTE (e devolve o valor
anterior no fim). Dados fictícios criados pela própria spec (canal, 2 contatos, 2 conversas, 3 mensagens
cada) e apagados no fim. Toda captura espera a troca de conversa e as animações finitas terminarem.

Fase 62 (acabamento): marca sem logo, janela de vidro com margem 12 px/cantos 22 px, fila na largura real
da coluna, Nota interna na área inteira do compositor, pílula invertida, "Aberta" em sage, menu em caixa alta.

| Captura | O que prova |
|---|---|
| `0-marca-login-1366.png` | login e título da aba com o nome da instalação ("oSystems CRM") |
| `0-marca-barra-1366.png` | barra lateral: wordmark em texto (branco gelo) + símbolo neutro com a inicial; nenhum logo/símbolo do produto original |
| `1-inbox-quente-1366.png`, `1-inbox-quente-1920.png` | fundo Quente: janela de vidro (0,74) a 12 px da borda com cantos de 22 px, menu e fila (0,56), leitura (0,80), cartão claro do contato, nome do contato opaco e legível (AA) |
| `1-inbox-escuro-1366.png`, `1-inbox-escuro-1920.png` | fundo Escuro (`.ambient-dark`) |
| `1-inbox-aurora-1366.png`, `1-inbox-aurora-1920.png` | fundo Aurora (`.ambient-aurora`) |
| `2-conversa-selecionada-1366.png`, `2-conversa-selecionada-1920.png` | conversa selecionada: `rgba(255,255,255,0.1)` + pílula do canal invertida (branco, texto escuro) |
| `3-nota-interna-1366.png`, `3-nota-interna-1920.png` | Nota interna: faixa em areia (`rgba(229,212,190,0.1)`), campo com borda/fundo em areia, envio em areia, pílula ativa em areia |
| `4-painel-aberto-1366.png`, `4-painel-aberto-1920.png` | painel de CRM aberto (> 200 px) |
| `4-painel-recolhido-1366.png`, `4-painel-recolhido-1920.png` | painel recolhido (< 60 px) pela Command Palette (Ctrl+K → "Recolher ou abrir o painel do contato") |
| `5-padrao-sem-vidro-1366.png` | "Padrão": o botão do topo desliga o vidro e a casca volta ao visual de sempre (sem moldura) |

Contraste AA medido em `tests/unit/osystems-contraste.test.ts` (F61) e `tests/unit/osystems-acabamento.test.ts` (F62).
