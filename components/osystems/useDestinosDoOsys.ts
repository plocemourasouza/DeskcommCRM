"use client";
/**
 * oSystems — os destinos que a Command Palette ganha (item 4.4 do layout):
 * alternar o fundo ambiente (em toda tela da casca, Fase 66), e — só com a
 * Inbox na tela — recolher/abrir o painel do contato, pedir a sugestão de
 * resposta e saltar para qualquer conversa carregada. Fora da casca a paleta é
 * exatamente a do produto.
 */
import { useMemo, useSyncExternalStore } from "react";

import type { DestinoDaPaleta, GrupoDaPaleta } from "@/components/shell/PaletaDeDestinos";
import { useT } from "@/hooks/i18n/useT";
import { AMBIENTES, ROTULO_DO_AMBIENTE } from "@/lib/osystems/ambiente";
import {
  assinarConversasDaPaleta,
  conversasDaPaleta,
  dispararComando,
} from "@/lib/osystems/comandos";
import { ChatCircle, IdentificationCard, PaintBrush, Sparkle } from "@/lib/ui/icons";
import { useAmbiente } from "./useAmbiente";
import { useCascaNaTela } from "./useCascaNaTela";
import { useInboxNaTela } from "./useInboxNaTela";

export const GRUPO_DO_OSYS: GrupoDaPaleta = { id: "osystems", label: "Inbox" };

const SEM_CONVERSAS: never[] = [];

export function useDestinosDoOsys(): DestinoDaPaleta[] {
  const t = useT();
  const naInbox = useInboxNaTela();
  const naCasca = useCascaNaTela();
  const { escolher } = useAmbiente();
  const conversas = useSyncExternalStore(assinarConversasDaPaleta, conversasDaPaleta, () => SEM_CONVERSAS);

  return useMemo(() => {
    const grupo = GRUPO_DO_OSYS.id;
    const fundos: DestinoDaPaleta[] = AMBIENTES.map((a) => ({
      href: `osys:ambiente:${a}`,
      label: `${t("Fundo ambiente")}: ${t(ROTULO_DO_AMBIENTE[a])}`,
      description: t("Alternar fundo ambiente"),
      group: grupo,
      icon: PaintBrush,
      acao: () => escolher(a),
    }));
    if (!naInbox) return naCasca ? fundos : [];
    return [
      {
        href: "osys:painel",
        label: t("Recolher ou abrir o painel do contato"),
        description: t("Painel de CRM"),
        group: grupo,
        icon: IdentificationCard,
        acao: () => dispararComando({ tipo: "alternar-painel" }),
      },
      {
        href: "osys:sugerir",
        label: t("Sugerir resposta"),
        description: t("Assistência do agente"),
        group: grupo,
        icon: Sparkle,
        acao: () => dispararComando({ tipo: "sugerir-resposta" }),
      },
      ...fundos,
      ...conversas.map((c) => ({
        href: `osys:conversa:${c.id}`,
        label: `${t("Abrir conversa")}: ${c.nome}`,
        description: t("Conversa carregada na Inbox"),
        group: grupo,
        icon: ChatCircle,
        acao: () => dispararComando({ tipo: "abrir-conversa", id: c.id }),
      })),
    ];
  }, [t, naInbox, naCasca, escolher, conversas]);
}
