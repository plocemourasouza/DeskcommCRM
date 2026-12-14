"use client";
/**
 * oSystems — a Inbox na tela.
 *
 * Desde a Fase 66 quem LIGA o vidro é a casca do `/app` (`useVidroDoApp`); a
 * Inbox só publica que está na tela (os comandos dela na Command Palette leem
 * daqui) e lê o fundo atual para o atributo `data-osys-vidro` da janela.
 * `aplicarVidro` continua exportado daqui para quem já o importava.
 */
import { useEffect } from "react";

import { temVidro, type Ambiente } from "@/lib/osystems/ambiente";
import { marcarInboxNaTela } from "@/lib/osystems/inbox-na-tela";
import { useAmbiente } from "./useAmbiente";

export { aplicarVidro } from "./useVidroDoApp";

export function useVidroDaInbox(): { ambiente: Ambiente; vidro: boolean } {
  const { ambiente } = useAmbiente();
  useEffect(() => marcarInboxNaTela(), []);
  return { ambiente, vidro: temVidro(ambiente) };
}
