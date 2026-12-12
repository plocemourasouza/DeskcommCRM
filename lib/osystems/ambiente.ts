/**
 * oSystems — o FUNDO AMBIENTE da Inbox (layout "Obsidian Glassmorphism").
 *
 * Lógica pura (sem React): os quatro fundos, a ordem do botão que alterna, a
 * leitura tolerante do que o aparelho lembrou e a classe CSS de cada um. O
 * desenho mora em `app/osystems/osystems.css`; quem aplica no documento é
 * `components/osystems/useVidroDaInbox.ts`.
 *
 * `padrao` = o visual de sempre do produto (sem vidro), e é o que vale para quem
 * nunca escolheu (ou com o armazenamento bloqueado). POR QUE não nasce em vidro:
 * o vidro força o tema escuro na Inbox, e o produto (e a suíte e2e do upstream,
 * que roda a cada sync) mede a Inbox também no tema claro — ligar por padrão
 * mudaria a tela de quem escolheu o claro e deixaria o CI do sync vermelho.
 * Um clique no botão do topo (ou Ctrl/Cmd+K) liga, e o aparelho lembra.
 */
export const AMBIENTES = ["padrao", "quente", "escuro", "aurora"] as const;
export type Ambiente = (typeof AMBIENTES)[number];

/** O fundo de quem nunca escolheu: o visual de sempre (ver o porquê acima). */
export const AMBIENTE_PADRAO: Ambiente = "padrao";

/** Onde o aparelho lembra a escolha (por navegador, como a largura das colunas). */
export const CHAVE_DO_AMBIENTE = "osys:ambiente";

/** Evento da janela: avisa os outros ganchos da mesma aba que a escolha mudou. */
export const EVENTO_DO_AMBIENTE = "osys:ambiente";

/** Rótulo em português — é a CHAVE do dicionário (`t()`). */
export const ROTULO_DO_AMBIENTE: Record<Ambiente, string> = {
  quente: "Quente",
  escuro: "Escuro",
  aurora: "Aurora",
  padrao: "Padrão",
};

const CLASSE: Record<Ambiente, string | null> = {
  quente: "ambient-warm",
  escuro: "ambient-dark",
  aurora: "ambient-aurora",
  padrao: null,
};

export function ehAmbiente(valor: unknown): valor is Ambiente {
  return typeof valor === "string" && (AMBIENTES as readonly string[]).includes(valor);
}

/** Lê a escolha guardada; valor estranho, ausente ou armazenamento bloqueado = o padrão. */
export function lerAmbiente(armazenamento: Pick<Storage, "getItem"> | null): Ambiente {
  try {
    const valor = armazenamento?.getItem(CHAVE_DO_AMBIENTE);
    return ehAmbiente(valor) ? valor : AMBIENTE_PADRAO;
  } catch {
    return AMBIENTE_PADRAO;
  }
}

/** O botão do topo percorre os quatro (Padrão → Quente → Escuro → Aurora) e volta ao primeiro. */
export function proximoAmbiente(atual: Ambiente): Ambiente {
  const i = AMBIENTES.indexOf(atual);
  return AMBIENTES[(i + 1) % AMBIENTES.length]!;
}

/** A classe `.ambient-*` do fundo, ou `null` no visual padrão (sem vidro). */
export function classeDoAmbiente(ambiente: Ambiente): string | null {
  return CLASSE[ambiente];
}

/** Com vidro = qualquer fundo que não seja o padrão do produto. */
export function temVidro(ambiente: Ambiente): boolean {
  return CLASSE[ambiente] !== null;
}
