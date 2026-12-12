# oSystems — lacunas do layout (Fase 61, para o Paulo decidir)

Regra: só reestilizar o que EXISTE. Conferido item a item contra o produto (upstream de 12/12 + o nosso).
Quase tudo do arquivo de instruções já existe no produto; o vidro foi aplicado sobre as peças reais.

## Mapeado para o que existe (nenhuma funcionalidade nova)
| Item do arquivo | No produto |
|---|---|
| Sidebar (Atendimento, CRM, Agente de IA, Canais, Análise; "Ver tudo em …") | o menu do produto (`lib/navigation/catalogo.ts`): Inbox, Radar, Agenda, Respostas rápidas, Funis, Contatos, Tarefas, Agentes, Follow-ups, Casos, Conexões, Webhooks, Desempenho, Meta Ads, Atividades, Configurações — todos existem; a ORDEM e os grupos são os do produto (não reordenados) |
| Recolher a sidebar (220 ↔ 60 px) | o recolher que já existe (trilho de 64 px) |
| Busca global "Buscar… ⌘K" no centro do topo | `SearchTrigger` + Command Palette existentes |
| Notificações com ponto, idioma "PT", avatar | sino, seletor de idioma e menu do usuário existentes |
| Botão de fundo ambiente (Quente/Escuro/Aurora) | NOVO só como estilo: `SeletorDeAmbiente` (+ "Padrão" = visual de sempre) |
| Fila: Iniciar conversa, busca, Não lidos/Grupos, etiquetas/atendentes, abas com contagem, Selecionar todas | `InboxFilters`, `BotaoIniciarConversa`, `BarraDeAcoesEmLote` existentes |
| Abas "Automático, Fila, Minhas, Todas, Fechadas, Arquivadas" | as abas do produto (também Pessoal); contagens com `tabular-nums` |
| Cabeçalho do chat: Assumir, Transferir, Lembrar, Fechar, Arquivar, Marcar como pessoal | `ConversationHeader` existente |
| Faixa "Assistência do agente" + "Sugerir resposta" | existente no compositor; a paleta (Ctrl/Cmd+K) ganhou "Sugerir resposta" |
| Composer Responder / Nota interna, anexo, emoji, enviar | existente; Nota interna ganhou o tom Areia |
| Painel CRM recolhível | o recolher do painel do contato (#3004) existente; Ctrl/Cmd+K também alterna |
| Card Contato (claro), Marcar compromisso, Tags do contato, Novo Lead, Ver contato | `CRMSidePanel` seção `inbox-contato` (agora o cartão claro) |
| Sobre a empresa + "Enriquecer com IA" | existente (`LeadEnrichment`) |
| Tags da conversa + sugestões | `ConversationTagsEditor` existente (as sugestões são as do produto) |
| Demandas abertas + "Encerrar demanda" | seção `inbox-demandas` existente |
| Tarefas + "+ Nova tarefa" | `NovaTarefaDaConversa`/checklist existentes |
| Memória do contato | seção `inbox-memoria` existente |
| "Leads recentes" com etapa do funil, "Abrir no funil", "Levar para outro funil" | a seção de NEGÓCIOS do painel (mesmas ações, nome do produto) |
| `ResizablePanelGroup` | as divisórias arrastáveis do produto (#2579) já fazem isso |

## Fica FORA (decisão do Paulo)
1. **Símbolo vetorial "em vidro azul cobalto" e wordmark oSystems**: o produto mostra o logo da MARCA
   (Configurações › Marca). Não há arte nova; para o símbolo oSystems, subir o arquivo do logo lá.
2. **Card do contato "com opção de alternar para escuro"**: não existe hoje; pede uma preferência nova.
3. **Pílulas de sugestão fixas** (`+ devolução`, `+ dúvida`…): o produto sugere as etiquetas da organização.
4. **Reorganizar o menu nos grupos exatos do arquivo**: o menu é do produto e muda no upstream quase todo
   dia; reordenar geraria conflito a cada sync.
5. **Vidro nas outras telas** (Funis, Contatos, Configurações): o arquivo trata só da Inbox.
6. **Vidro ligado por padrão para todo mundo**: nasce em "Padrão" (visual de sempre) e cada atendente liga no
   botão do topo/Ctrl+K (o navegador lembra). Ligar para todos pede um padrão por instalação/organização
   (configuração nova) — sem ele, o vidro forçaria o tema escuro na Inbox de quem usa o claro e deixaria
   vermelha a suíte e2e do upstream no sync diário. Proposta: "Fundo padrão da Inbox" em Configurações › Marca.
7. **Nome "oSystems CRM" como padrão do código**: o upstream proíbe trocar `DEFAULT_APP_NAME` (teste
   `marca-do-produto-nao-se-edita-no-codigo`) e manda usar a marca da instalação. O nome entra por
   configuração (Configurações › Marca / `APP_NAME`).
