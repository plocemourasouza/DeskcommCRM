/**
 * oSystems — o FUNDO AMBIENTE (layout "Obsidian Glassmorphism").
 *
 * Lógica pura (sem React): os quatro fundos, a ordem do botão que alterna, a
 * leitura tolerante do que o aparelho lembrou e a classe CSS de cada um. O
 * desenho mora em `app/osystems/osystems.css`; quem aplica no documento é
 * `components/osystems/useVidroDoApp.ts` (a casca do `/app` inteiro).
 *
 * Fase 66 — o VIDRO VEM LIGADO: quem nunca escolheu recebe o fundo padrão da
 * INSTALAÇÃO (`OSYS_AMBIENTE_PADRAO`, lido em runtime pelo layout raiz e
 * publicado no `<html data-osys-ambiente-padrao>`); sem a variável, vale o de
 * fábrica, `quente`. A escolha individual continua mandando: quem escolheu
 * "Padrão" (o visual de sempre, sem vidro) fica no Padrão — o aparelho lembra.
 * Desligar para todos sem rebuild: `OSYS_AMBIENTE_PADRAO=padrao` no `.env` e
 * recriar o app.
 */
export const AMBIENTES = ["padrao", "quente", "escuro", "aurora"] as const;
export type Ambiente = (typeof AMBIENTES)[number];

/** O fundo de quem nunca escolheu, quando a instalação não diz outro (Fase 66: vidro ligado). */
export const AMBIENTE_DE_FABRICA: Ambiente = "quente";

/**
 * O que o servidor e o PRIMEIRO render do cliente desenham: o servidor não lê o
 * `localStorage`, e os dois lados têm de bater na hidratação. O fundo de verdade
 * entra logo depois de montar (`useAmbiente`).
 */
export const AMBIENTE_ANTES_DE_MONTAR: Ambiente = "padrao";

/** Onde o aparelho lembra a escolha (por navegador, como a largura das colunas). */
export const CHAVE_DO_AMBIENTE = "osys:ambiente";

/** Evento da janela: avisa os outros ganchos da mesma aba que a escolha mudou. */
export const EVENTO_DO_AMBIENTE = "osys:ambiente";

/** Atributo do `<html>` com o fundo padrão da INSTALAÇÃO (escrito pelo layout raiz). */
export const ATRIBUTO_DO_PADRAO_DA_INSTALACAO = "data-osys-ambiente-padrao";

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

/** O padrão da instalação a partir do valor cru (variável/atributo); estranho ou ausente = o de fábrica. */
export function padraoDaInstalacao(valor: unknown): Ambiente {
  const limpo = typeof valor === "string" ? valor.trim().toLowerCase() : valor;
  return ehAmbiente(limpo) ? limpo : AMBIENTE_DE_FABRICA;
}

/**
 * Lê a escolha guardada. Sem escolha (ou valor estranho, ou armazenamento
 * bloqueado) = o padrão da instalação, que por fábrica é o vidro.
 */
export function lerAmbiente(
  armazenamento: Pick<Storage, "getItem"> | null,
  padrao: Ambiente = AMBIENTE_DE_FABRICA,
): Ambiente {
  try {
    const valor = armazenamento?.getItem(CHAVE_DO_AMBIENTE);
    return ehAmbiente(valor) ? valor : padrao;
  } catch {
    return padrao;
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
