"use client";
/**
 * oSystems — o cross-fade ao trocar de conversa (item 4.2 do layout).
 *
 * Devolve `true` por `DURACAO_DA_TROCA_MS` depois que a chave (o id da conversa)
 * muda; a Inbox põe `data-osys-trocando` na conversa e no painel do contato e o
 * CSS aplica `opacity .25` + `blur(5px)` com transição. Com
 * `prefers-reduced-motion: reduce` não há efeito nenhum (e o CSS também desliga
 * a transição). A primeira montagem não pisca: só TROCA conta.
 */
import { useEffect, useRef, useState } from "react";

export const DURACAO_DA_TROCA_MS = 180;

function movimentoReduzido(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function useTrocaSuave(chave: string | null): boolean {
  const [trocando, setTrocando] = useState(false);
  const anterior = useRef(chave);

  useEffect(() => {
    if (anterior.current === chave) return;
    anterior.current = chave;
    if (chave === null || movimentoReduzido()) {
      setTrocando(false);
      return;
    }
    setTrocando(true);
    const t = window.setTimeout(() => setTrocando(false), DURACAO_DA_TROCA_MS);
    return () => window.clearTimeout(t);
  }, [chave]);

  return trocando;
}
