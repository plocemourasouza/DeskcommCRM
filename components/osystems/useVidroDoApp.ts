"use client";
/**
 * oSystems — liga o vidro (Obsidian Glassmorphism) na casca do `/app` inteiro
 * (Fase 66: antes só a Inbox). Montado pela `AppShell`.
 *
 * Com um fundo escolhido (não o `padrao`), o `<html>` ganha:
 *   - `data-osys-ambiente="<fundo>"` — é por ele que `app/osystems/osystems.css`
 *     pinta a casca (janela, topo, menu, conteúdo) e as colunas da Inbox;
 *   - `data-theme="dark"` — o vidro é escuro, e o TEMA ESCURO do produto (com as
 *     cores da marca e a trava de contraste do `feat/marca-aparencia`) é quem dá
 *     as cores de texto. O vidro troca só as SUPERFÍCIES, nunca o texto;
 *   - a classe `.ambient-*` no `<body>`.
 * Sair do `/app` (desmontar) devolve exatamente o tema que estava antes.
 */
import { useEffect } from "react";

import { classeDoAmbiente, temVidro, type Ambiente } from "@/lib/osystems/ambiente";
import { CASCA_DO_APP } from "@/lib/osystems/marcador";
import { useAmbiente } from "./useAmbiente";

export function aplicarVidro(raiz: HTMLElement, corpo: HTMLElement, ambiente: Ambiente): () => void {
  if (!temVidro(ambiente)) return () => {};
  let temaAntes = raiz.getAttribute("data-theme");
  const classe = classeDoAmbiente(ambiente)!;
  raiz.setAttribute("data-osys-ambiente", ambiente);
  raiz.setAttribute("data-theme", "dark");
  corpo.classList.add(classe);
  // O tema do produto (ThemeProvider / seletor de tema) pode reescrever o
  // `data-theme` DEPOIS do vidro (medido no e2e com o tema claro escolhido).
  // Enquanto houver vidro o documento fica escuro, e a escolha da pessoa é
  // guardada para voltar exatamente a ela quando o vidro sair.
  const vigia =
    typeof MutationObserver === "undefined"
      ? null
      : new MutationObserver(() => {
          const agora = raiz.getAttribute("data-theme");
          if (agora === "dark") return;
          temaAntes = agora;
          raiz.setAttribute("data-theme", "dark");
        });
  vigia?.observe(raiz, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    vigia?.disconnect();
    raiz.removeAttribute("data-osys-ambiente");
    if (temaAntes === null) raiz.removeAttribute("data-theme");
    else raiz.setAttribute("data-theme", temaAntes);
    corpo.classList.remove(classe);
  };
}

export function useVidroDoApp(): { ambiente: Ambiente; vidro: boolean } {
  const { ambiente } = useAmbiente();
  // Publica "a casca está na tela" (o botão do topo e a Command Palette leem daqui).
  useEffect(() => CASCA_DO_APP.marcar(), []);
  useEffect(() => aplicarVidro(document.documentElement, document.body, ambiente), [ambiente]);
  return { ambiente, vidro: temVidro(ambiente) };
}
