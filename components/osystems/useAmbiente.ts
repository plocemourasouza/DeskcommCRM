"use client";
/**
 * oSystems — a escolha do fundo ambiente, por aparelho.
 *
 * Nasce em `AMBIENTE_ANTES_DE_MONTAR` (o servidor não lê o `localStorage`, e o
 * primeiro paint dos dois lados tem de bater) e lê a escolha guardada depois da
 * hidratação. Sem escolha, vale o padrão da INSTALAÇÃO que o layout raiz
 * publicou no `<html>` (Fase 66: por fábrica, o vidro). Escolher grava e avisa
 * os outros ganchos da aba pelo evento `EVENTO_DO_AMBIENTE` — o botão do topo, a
 * casca e a Inbox ficam sempre de acordo.
 */
import { useCallback, useEffect, useState } from "react";

import {
  AMBIENTE_ANTES_DE_MONTAR,
  ATRIBUTO_DO_PADRAO_DA_INSTALACAO,
  CHAVE_DO_AMBIENTE,
  EVENTO_DO_AMBIENTE,
  ehAmbiente,
  lerAmbiente,
  padraoDaInstalacao,
  type Ambiente,
} from "@/lib/osystems/ambiente";

function armazenamento(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** O padrão da instalação, como o servidor o escreveu no `<html>`. */
export function padraoDoDocumento(): Ambiente {
  return padraoDaInstalacao(document.documentElement.getAttribute(ATRIBUTO_DO_PADRAO_DA_INSTALACAO));
}

export function useAmbiente(): { ambiente: Ambiente; escolher: (proximo: Ambiente) => void } {
  const [ambiente, setAmbiente] = useState<Ambiente>(AMBIENTE_ANTES_DE_MONTAR);

  useEffect(() => {
    setAmbiente(lerAmbiente(armazenamento(), padraoDoDocumento()));
    const aoMudar = (evento: Event) => {
      const valor = (evento as CustomEvent<unknown>).detail;
      if (ehAmbiente(valor)) setAmbiente(valor);
    };
    const aoMudarEmOutraAba = (evento: StorageEvent) => {
      if (evento.key === CHAVE_DO_AMBIENTE) setAmbiente(lerAmbiente(armazenamento(), padraoDoDocumento()));
    };
    window.addEventListener(EVENTO_DO_AMBIENTE, aoMudar);
    window.addEventListener("storage", aoMudarEmOutraAba);
    return () => {
      window.removeEventListener(EVENTO_DO_AMBIENTE, aoMudar);
      window.removeEventListener("storage", aoMudarEmOutraAba);
    };
  }, []);

  const escolher = useCallback((proximo: Ambiente) => {
    setAmbiente(proximo);
    try {
      armazenamento()?.setItem(CHAVE_DO_AMBIENTE, proximo);
    } catch {
      // armazenamento bloqueado: vale só nesta visita
    }
    window.dispatchEvent(new CustomEvent(EVENTO_DO_AMBIENTE, { detail: proximo }));
  }, []);

  return { ambiente, escolher };
}
