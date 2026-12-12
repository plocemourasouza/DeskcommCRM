# Especificação de Redesign: oSystems Inbox & CRM (Next.js + Tailwind CSS + shadcn/ui)

Atue como um Engenheiro Frontend Sênior e Product Designer especialista em **Next.js (App Router), Tailwind CSS e shadcn/ui**. Atualize a tela de **Atendimento Omnichannel (Inbox) + Painel Contextual de CRM** para adotar a estética **Obsidian Glassmorphism Editorial**: janela principal em vidro fosco escuro translúcido sobre fundo ambiente quente desfocado, camadas de opacidade calibradas por função (leitura confortável no chat), contraste editorial no card principal de contato e micro-interações fluidas.

---

## 1. Stack, Tipografia e Ícones

* **Framework:** Next.js (App Router) + TypeScript.
* **Estilização:** Tailwind CSS + `clsx` + `tailwind-merge` (`cn`).
* **Componentes Base (`shadcn/ui`):** `ResizablePanelGroup`, `ScrollArea`, `Badge`, `Button`, `Input`, `Select`, `Tabs`, `Checkbox`, `Avatar`, `Command` (`cmdk`), `Tooltip`, `Sonner` (toasts).
* **Ícones:** `lucide-react` com `strokeWidth={1.6}` ou `1.7`.
* **Tipografia (`app/layout.tsx`):**
  * Fonte principal: **Geist** (`next/font/google` ou `geist/font/sans`), fallback `Inter`, `system-ui`, `sans-serif`.
  * Aplique `tabular-nums` (`font-variant-numeric: tabular-nums`) em horários de mensagens, contadores de fila (`Automático 56`, `Todas 164`), telefones, tempos de demanda (`há 291h`) e badges de não lidos.

---

## 2. Design Tokens e Camadas de Vidro (`app/globals.css`)

A hierarquia de opacidade é essencial para evitar fadiga visual durante o atendimento: a **sidebar** e a **fila** são mais translúcidas (`0.56`), enquanto a **área de leitura do chat** sobe para `0.80` para garantir alto contraste no texto.

```css
@layer base {
  :root,
  .dark {
    --background: 240 10% 4%;
    --foreground: 240 5% 96%;
    --card: 240 10% 10%;
    --card-foreground: 240 5% 96%;
    --popover: 240 10% 8%;
    --popover-foreground: 240 5% 96%;
    --primary: 0 0% 100%;
    --primary-foreground: 240 10% 7%;
    --secondary: 240 6% 15%;
    --secondary-foreground: 240 5% 96%;
    --muted: 240 5% 16%;
    --muted-foreground: 240 5% 60%;
    --border: 0 0% 100% / 0.08;
    --input: 0 0% 100% / 0.08;
    --ring: 0 0% 100% / 0.2;
    --radius: 1.25rem;

    /* Camadas Obsidian Glassmorphism */
    --glass-shell: rgba(14, 14, 18, 0.74);
    --glass-pane: rgba(18, 18, 23, 0.56);
    --glass-reading: rgba(13, 13, 17, 0.80);
    --glass-card: rgba(255, 255, 255, 0.035);
    --glass-elevated: rgba(255, 255, 255, 0.10);
    --glass-light: rgba(248, 248, 250, 0.93);

    /* Paleta Pastel Fosca & Acentos */
    --pastel-sage: #c7d9c4;     /* Status Aberta / Não lidos */
    --pastel-sand: #e5d4be;     /* Nota Interna / Demanda vigente */
    --pastel-lavender: #cfc8e8; /* Assistência de IA */
    --pastel-rose: #e6c8cc;     /* Alertas / Urgente */
    --cobalt: #3b82f6;          /* Símbolo oSystems / Bolhas de saída */
  }
}

/* Fundos Ambientes Alternáveis */
.ambient-warm {
  background:
    radial-gradient(ellipse 56% 52% at 14% 16%, rgba(229, 195, 166, 0.44), rgba(205, 142, 112, 0.22) 45%, transparent 74%),
    radial-gradient(ellipse 54% 58% at 86% 24%, rgba(240, 224, 204, 0.36), rgba(205, 142, 112, 0.18) 46%, transparent 76%),
    radial-gradient(ellipse 62% 52% at 54% 90%, rgba(229, 195, 166, 0.28), transparent 72%),
    #110f0e;
}

.ambient-dark {
  background: #09090b;
}

.ambient-aurora {
  background:
    radial-gradient(ellipse 55% 50% at 18% 18%, rgba(59, 130, 246, 0.24), transparent 65%),
    radial-gradient(ellipse 52% 52% at 82% 24%, rgba(139, 92, 246, 0.20), transparent 65%),
    #09090e;
}

.glass-shell {
  background: var(--glass-shell);
  backdrop-filter: blur(40px) saturate(140%);
  -webkit-backdrop-filter: blur(40px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.glass-pane {
  background: var(--glass-pane);
}

.glass-reading {
  background: var(--glass-reading);
}

.glass-card-light {
  background: var(--glass-light);
  color: #111114;
  border: 1px solid rgba(255, 255, 255, 0.72);
}
```

---

## 3. Arquitetura de Layout (Shell + 4 Colunas Independentes)

Envolva a aplicação em um container `h-screen w-screen p-3 overflow-hidden` com o fundo ambiente selecionado e renderize o `.glass-shell` (`rounded-[22px] flex flex-col h-full overflow-hidden`). Todas as colunas internas devem possuir rolagem independente (`ScrollArea`) com scrollbars ultrafinas (`5px`, `rgba(255,255,255,0.12)`).

### 3.1. Header Superior (`h-[52px]`, `border-b border-white/[0.06]`)
* **Esquerda:** Logo `oSystems` (wordmark em branco gelo + símbolo vetorial em vidro azul cobalto translúcido com borda especular) + botão `«` para recolher/expandir a sidebar.
* **Centro:** Botão de busca global (`Buscar...` + badge `⌘K`) que abre o `CommandDialog`.
* **Direita:** Ícone de notificações com ponto vermelho, seletor de idioma (`PT`), botão de alternância de fundo ambiente (`Quente` / `Escuro` / `Aurora`) e avatar do agente (`PS`).

### 3.2. Coluna 1 — Sidebar Esquerda (`w-[220px]` ↔ `w-[60px]` recolhida)
* Fundo `.glass-pane`, `border-r border-white/[0.06]`.
* Grupos com títulos em caixa alta discreta (`text-[10.5px] uppercase tracking-wider text-white/35`):
  * **Atendimento:** Inbox (ativo: `bg-white/10 border-white/[0.08] text-white`), Radar, Agenda, Respostas rápidas.
  * **CRM:** Funis, Contatos, Tarefas, `→ Ver tudo em CRM`.
  * **Agente de IA:** Agentes, Follow-ups, Casos, `→ Ver tudo em IA`.
  * **Canais:** Conexões (com indicador verde pulsante), Webhooks.
  * **Análise:** Desempenho, Meta Ads, Atividades, `→ Ver tudo em Análise`.
* **Rodapé fixo:** Configurações.

### 3.3. Coluna 2 — Fila de Conversas (`w-[330px]`, `.glass-pane`)
* **Topo fixo:**
  * Botão full-width `+ Iniciar conversa`.
  * Barra de busca por nome/telefone + pílulas toggle `Não lidos` e `Grupos`.
  * Selects compactos lado a lado: `Todas as tags` e `Todos os atendentes`.
  * Abas de fila com `tabular-nums`: `Automático 56`, `Fila`, `Minhas`, `Todas 164`, `Fechadas 108`, `Arquivadas`.
  * Linha `Selecionar todas` com checkbox e contador.
* **Lista de Conversas:**
  * Cada item exibe checkbox, avatar com mini-badge do canal (WhatsApp), nome truncado, horário (`tabular-nums`), prévia da última mensagem, pílula da fila/atendente e contador de não lidos (`bg-[#c7d9c4] text-zinc-950`).

### 3.4. Coluna 3 — Área de Chat (`flex-1`, `.glass-reading`)
* **Header do Chat:**
  * Linha 1: Ícone do canal, nome do contato, badge `Aberta` (tom *Sage* translúcido) e número bruto.
  * Linha 2: Badge da fila (`Automático` / `Assumido · PS`) e telefone formatado.
  * Linha 3 (Barra de Ações): Busca na conversa, botão primário branco `Assumir` (muda para *Sage* quando assumido), `Transferir`, `Lembrar`, `Fechar`, `Arquivar`, `Marcar como pessoal`.
* **Stream de Mensagens:**
  * Divisor de data centralizado (`Ontem`).
  * **Mensagens recebidas (esquerda):** `bg-white/[0.06] border border-white/[0.08] rounded-2xl rounded-tl-sm`.
  * **Mensagens enviadas (direita):** `bg-blue-600/25 border border-blue-400/30 rounded-2xl rounded-tr-sm` com rótulo de origem (`Celular`) e checks de leitura (`✓✓`).
  * **Notas internas (centralizadas):** `bg-[#e5d4be]/13 border border-[#e5d4be]/28 text-[#f4eadc] rounded-xl`.
* **Faixa de IA (`Assistência do agente`):**
  * Ícone sparkle em *Lavender* (`#cfc8e8`) + botão `Sugerir resposta` que preenche o input do composer.
* **Composer Inferior:**
  * Seletor de modo: `Responder` (padrão) vs `Nota interna`.
  * Input com botões de anexo (`+`), emoji e envio.

### 3.5. Coluna 4 — Painel Contextual de CRM (`w-[310px]`, recolhível)
* Topo com botão `« Recolher` (quando recolhido, exibe botão `CRM »` no header do chat).
* **Card 1 — Contato (`.glass-card-light`):** Único ponto focal claro da tela para ancorar visualmente os dados do cliente (nome, telefone, link `Marcar compromisso`, `Tags do contato`, botões `Novo Lead` e `Ver contato →`), com opção de alternar para escuro.
* **Card 2 — Sobre a empresa:** Botão `Enriquecer com IA` + resumo da empresa.
* **Card 3 — Tags da conversa:** Lista de tags aplicadas removíveis (`×`), input `Nova tag...` e pílulas de sugestão rápida (`+ devolução`, `+ dúvida`, `+ elogio`, `+ orçamento`, `+ pós-venda`, `+ reclamação`, `+ troca`, `+ urgente`).
* **Card 4 — Demandas abertas:** Cards internos com status `Aberta`, tempo decorrido (`há 1535h`, `há 291h`), badge `Demanda vigente neste canal` (tom *Sand*) e botão `Encerrar demanda`.
* **Card 5 — Tarefas desta demanda:** Botão `+ Nova tarefa` que abre formulário inline + checklist interativo.
* **Card 6 — Memória do contato:** Fatos duráveis registrados nas notas.
* **Card 7 — Leads recentes:** Título do lead, select `Etapa do funil` (`Pedido novo`, `Qualificação`, `Proposta enviada`, `Negociação`, `Ganho`), botões `→ Abrir no funil` e `Levar para outro funil`.

---

## 4. Micro-interações Obrigatórias

1. **Seleção de Conversa na Fila:**
   * Item selecionado recebe `bg-white/[0.10] border-white/[0.18]`.
   * **Inversão de Pílula:** a `Badge` de fila/atendente dentro da conversa selecionada inverte automaticamente para `bg-white text-zinc-950 font-semibold`.
2. **Transição ao Trocar de Conversa (`150ms–200ms`):**
   * Aplique `opacity-25 blur-[5px]` brevemente na Área de Chat e no Painel CRM ao alternar entre conversas para um *cross-fade* editorial suave.
3. **Modo Nota Interna no Composer:**
   * Ao clicar em `Nota interna`, toda a área do composer transita suavemente para o tom *Areia Suave* (`bg-[#e5d4be]/10 border-[#e5d4be]/30`), alterando o botão de envio e o placeholder para deixar inequívoco que a mensagem não será enviada ao cliente.
4. **Command Palette (`⌘K` / `Ctrl+K`):**
   * Permite saltar para qualquer conversa, acionar a sugestão de IA, recolher o painel CRM ou alternar o fundo ambiente sem tirar as mãos do teclado.

---

## 5. Boas Práticas de Implementação

* Use `ResizablePanelGroup` do `shadcn/ui` caso queira permitir que o atendente redimensione a largura da Fila e do Painel CRM manualmente.
* Mantenha `strokeWidth={1.6}` em todos os ícones `lucide-react` para preservar a leveza visual.
* Evite bordas sólidas saturadas ou sombras neon; toda a hierarquia deve vir da diferença de opacidade do vidro, linhas *hairline* (`white/6%`) e contraste tipográfico.