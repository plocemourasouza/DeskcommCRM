"use client";
/**
 * oSystems — a escolha do fundo ambiente, por aparelho.
 *
 * Nasce no PADRÃO do produto (o servidor não lê o `localStorage`, e o primeiro
 * paint dos dois lados tem de bater) e lê a escolha guardada depois da
 * hidratação. Escolher grava e avisa os outros ganchos da aba pelo evento
 * `EVENTO_DO_AMBIENTE` — o botão do topo e a Inbox ficam sempre de acordo.
 */
import { useCallback, useEffect, useState } from "react";

import {
  AMBIENTE_PADRAO,
  CHAVE_DO_AMBIENTE,
  EVENTO_DO_AMBIENTE,
  ehAmbiente,
  lerAmbiente,
  type Ambiente,
} from "@/lib/osystems/ambiente";

function armazenamento(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useAmbiente(): { ambiente: Ambiente; escolher: (proximo: Ambiente) => void } {
  const [ambiente, setAmbiente] = useState<Ambiente>(AMBIENTE_PADRAO);

  useEffect(() => {
    setAmbiente(lerAmbiente(armazenamento()));
    const aoMudar = (evento: Event) => {
      const valor = (evento as CustomEvent<unknown>).detail;
      if (ehAmbiente(valor)) setAmbiente(valor);
    };
    const aoMudarEmOutraAba = (evento: StorageEvent) => {
      if (evento.key === CHAVE_DO_AMBIENTE) setAmbiente(lerAmbiente(armazenamento()));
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
