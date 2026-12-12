"use client";
/**
 * oSystems — liga o vidro (Obsidian Glassmorphism) enquanto a Inbox está na tela.
 *
 * Com um fundo escolhido (não o `padrao`), o `<html>` ganha:
 *   - `data-osys-ambiente="<fundo>"` — é por ele que `app/osystems/osystems.css`
 *     pinta a casca (topo, menu) e as colunas em vidro;
 *   - `data-theme="dark"` — o vidro é escuro, e o TEMA ESCURO do produto (com as
 *     cores da marca e a trava de contraste do `feat/marca-aparencia`) é quem dá
 *     as cores de texto. O vidro troca só as SUPERFÍCIES, nunca o texto;
 *   - a classe `.ambient-*` no `<body>`.
 * Sair da Inbox (desmontar) devolve exatamente o tema que estava antes.
 */
import { useEffect } from "react";

import { classeDoAmbiente, temVidro, type Ambiente } from "@/lib/osystems/ambiente";
import { marcarInboxNaTela } from "@/lib/osystems/inbox-na-tela";
import { useAmbiente } from "./useAmbiente";

export function aplicarVidro(raiz: HTMLElement, corpo: HTMLElement, ambiente: Ambiente): () => void {
  if (!temVidro(ambiente)) return () => {};
  const temaAntes = raiz.getAttribute("data-theme");
  const classe = classeDoAmbiente(ambiente)!;
  raiz.setAttribute("data-osys-ambiente", ambiente);
  raiz.setAttribute("data-theme", "dark");
  corpo.classList.add(classe);
  return () => {
    raiz.removeAttribute("data-osys-ambiente");
    if (temaAntes === null) raiz.removeAttribute("data-theme");
    else raiz.setAttribute("data-theme", temaAntes);
    corpo.classList.remove(classe);
  };
}

export function useVidroDaInbox(): { ambiente: Ambiente; vidro: boolean } {
  const { ambiente } = useAmbiente();
  // Publica "a Inbox está na tela" (botão do topo e Command Palette leem daqui).
  useEffect(() => marcarInboxNaTela(), []);
  useEffect(() => aplicarVidro(document.documentElement, document.body, ambiente), [ambiente]);
  return { ambiente, vidro: temVidro(ambiente) };
}
