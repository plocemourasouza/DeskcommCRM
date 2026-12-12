/**
 * oSystems — os comandos da Inbox na Command Palette (Ctrl/Cmd+K), item 4.4 do layout.
 *
 * A paleta (`components/shell/CommandPalette.tsx`) mora na casca e não enxerga o
 * estado da Inbox. A ponte é um evento da janela: a paleta DISPARA o comando e a
 * Inbox (`useComandosDaInbox`) executa — recolher o painel do contato, pedir a
 * sugestão de resposta, abrir uma conversa. Fora da Inbox ninguém escuta e os
 * comandos que dependem dela nem aparecem.
 *
 * As conversas que a paleta oferece são as que a Inbox já carregou na lista: ela
 * publica um resumo (id + nome) aqui, e a paleta lê. Nada de busca nova.
 */
export const EVENTO_DO_COMANDO = "osys:comando";

export type ComandoDaInbox =
  | { tipo: "alternar-painel" }
  | { tipo: "sugerir-resposta" }
  | { tipo: "abrir-conversa"; id: string };

export function dispararComando(comando: ComandoDaInbox): void {
  window.dispatchEvent(new CustomEvent<ComandoDaInbox>(EVENTO_DO_COMANDO, { detail: comando }));
}

export function lerComando(evento: Event): ComandoDaInbox | null {
  const c = (evento as CustomEvent<unknown>).detail as Partial<ComandoDaInbox> | null;
  if (!c || typeof c !== "object") return null;
  if (c.tipo === "alternar-painel" || c.tipo === "sugerir-resposta") return { tipo: c.tipo };
  if (c.tipo === "abrir-conversa" && typeof (c as { id?: unknown }).id === "string") {
    return { tipo: "abrir-conversa", id: (c as { id: string }).id };
  }
  return null;
}

export interface ConversaDaPaleta {
  id: string;
  nome: string;
}

/** Teto de conversas oferecidas na paleta: o bastante para "saltar", sem afogar a busca. */
export const MAXIMO_DE_CONVERSAS_NA_PALETA = 50;

let publicadas: ConversaDaPaleta[] = [];
const ouvintes = new Set<() => void>();

/** A Inbox publica as conversas carregadas; `[]` ao sair. */
export function publicarConversasDaPaleta(conversas: ConversaDaPaleta[]): void {
  publicadas = conversas.slice(0, MAXIMO_DE_CONVERSAS_NA_PALETA);
  for (const ouvir of ouvintes) ouvir();
}

export function conversasDaPaleta(): ConversaDaPaleta[] {
  return publicadas;
}

export function assinarConversasDaPaleta(ouvir: () => void): () => void {
  ouvintes.add(ouvir);
  return () => {
    ouvintes.delete(ouvir);
  };
}
