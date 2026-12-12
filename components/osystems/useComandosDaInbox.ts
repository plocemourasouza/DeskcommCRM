"use client";
/**
 * oSystems — a Inbox executa os comandos que a Command Palette dispara
 * (ver `lib/osystems/comandos.ts`) e publica as conversas carregadas para a
 * paleta oferecer "Abrir conversa: <nome>".
 */
import { useEffect, useRef } from "react";

import {
  EVENTO_DO_COMANDO,
  lerComando,
  publicarConversasDaPaleta,
  type ConversaDaPaleta,
} from "@/lib/osystems/comandos";

export interface AcoesDaInbox {
  alternarPainel: () => void;
  abrirConversa: (id: string) => void;
  /** Rótulo acessível do botão "Sugerir resposta" já traduzido (é por ele que o botão é achado). */
  rotuloSugerir: string;
}

/** Aciona o botão de sugestão que o compositor já desenha — a paleta não duplica a regra dele. */
export function acionarSugestao(raiz: ParentNode, rotulo: string): boolean {
  const botao = Array.from(
    raiz.querySelectorAll<HTMLButtonElement>('[data-testid="composer"] button[aria-label]'),
  ).find((b) => b.getAttribute("aria-label") === rotulo && !b.disabled);
  if (!botao) return false;
  botao.click();
  return true;
}

export function useComandosDaInbox(acoes: AcoesDaInbox, conversas: ConversaDaPaleta[]): void {
  const ref = useRef(acoes);
  useEffect(() => {
    ref.current = acoes;
  });

  useEffect(() => {
    const aoComando = (evento: Event) => {
      const comando = lerComando(evento);
      if (!comando) return;
      if (comando.tipo === "alternar-painel") ref.current.alternarPainel();
      else if (comando.tipo === "abrir-conversa") ref.current.abrirConversa(comando.id);
      else acionarSugestao(document, ref.current.rotuloSugerir);
    };
    window.addEventListener(EVENTO_DO_COMANDO, aoComando);
    return () => window.removeEventListener(EVENTO_DO_COMANDO, aoComando);
  }, []);

  const assinatura = conversas.map((c) => `${c.id}:${c.nome}`).join("|");
  useEffect(() => {
    publicarConversasDaPaleta(conversas);
    // a lista é republicada só quando muda de fato (a assinatura), não a cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura]);
  useEffect(() => () => publicarConversasDaPaleta([]), []);
}
