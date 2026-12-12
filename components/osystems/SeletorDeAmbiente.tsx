"use client";
/**
 * oSystems — o botão do topo que alterna o fundo ambiente (Padrão / Quente /
 * Escuro / Aurora). Só aparece com a Inbox na tela (a tela desenhada em vidro);
 * quem diz isso é `useInboxNaTela`, não a rota — sem depender de `next/navigation`.
 */
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { proximoAmbiente, ROTULO_DO_AMBIENTE } from "@/lib/osystems/ambiente";
import { PaintBrush } from "@/lib/ui/icons";
import { useAmbiente } from "./useAmbiente";
import { useInboxNaTela } from "./useInboxNaTela";

export function SeletorDeAmbiente() {
  const t = useT();
  const naInbox = useInboxNaTela();
  const { ambiente, escolher } = useAmbiente();
  if (!naInbox) return null;
  const rotulo = t(ROTULO_DO_AMBIENTE[ambiente]);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-testid="osys-seletor-de-ambiente"
      data-ambiente={ambiente}
      aria-label={`${t("Fundo ambiente")}: ${rotulo}`}
      title={t("Alternar fundo ambiente")}
      onClick={() => escolher(proximoAmbiente(ambiente))}
      className="hidden gap-1.5 px-2 text-xs md:inline-flex"
    >
      <PaintBrush size={16} strokeWidth={1.6} aria-hidden />
      <span>{rotulo}</span>
    </Button>
  );
}
