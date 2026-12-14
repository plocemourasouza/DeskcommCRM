"use client";
/**
 * oSystems — o botão que alterna o cartão do contato entre CLARO (o ponto focal
 * do vidro, instrução §3.5) e ESCURO (Fase 66). Só aparece com o vidro ligado:
 * no visual Padrão o cartão é o do produto e não há o que alternar.
 */
import { useCallback, useEffect, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { temVidro } from "@/lib/osystems/ambiente";
import {
  aplicarTomDoCartao,
  CHAVE_DO_CARTAO,
  lerTomDoCartao,
  TOM_DO_CARTAO_PADRAO,
  type TomDoCartao,
} from "@/lib/osystems/cartao";
import { Moon, Sun } from "@/lib/ui/icons";
import { useAmbiente } from "./useAmbiente";

function armazenamento(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useTomDoCartao(): { tom: TomDoCartao; alternar: () => void } {
  const [tom, setTom] = useState<TomDoCartao>(TOM_DO_CARTAO_PADRAO);
  useEffect(() => {
    setTom(lerTomDoCartao(armazenamento()));
  }, []);
  useEffect(() => {
    aplicarTomDoCartao(document.documentElement, tom);
  }, [tom]);
  const alternar = useCallback(() => {
    setTom((atual) => {
      const proximo: TomDoCartao = atual === "claro" ? "escuro" : "claro";
      try {
        armazenamento()?.setItem(CHAVE_DO_CARTAO, proximo);
      } catch {
        // armazenamento bloqueado: vale só nesta visita
      }
      return proximo;
    });
  }, []);
  return { tom, alternar };
}

export function AlternarTomDoCartao() {
  const t = useT();
  const { ambiente } = useAmbiente();
  const { tom, alternar } = useTomDoCartao();
  if (!temVidro(ambiente)) return null;
  const escuro = tom === "escuro";
  return (
    <button
      type="button"
      data-testid="osys-tom-do-cartao"
      data-tom={tom}
      aria-pressed={escuro}
      aria-label={t("Cartão do contato escuro")}
      title={escuro ? t("Cartão do contato claro") : t("Cartão do contato escuro")}
      onClick={alternar}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {escuro ? <Sun size={14} strokeWidth={1.6} aria-hidden /> : <Moon size={14} strokeWidth={1.6} aria-hidden />}
    </button>
  );
}
