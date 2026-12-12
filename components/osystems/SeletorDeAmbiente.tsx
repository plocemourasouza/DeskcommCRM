"use client";
/**
 * oSystems — o botão do topo que alterna o fundo ambiente (Quente / Escuro /
 * Aurora / Padrão). Só aparece na Inbox, que é a tela desenhada em vidro.
 */
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { proximoAmbiente, ROTULO_DO_AMBIENTE } from "@/lib/osystems/ambiente";
import { PaintBrush } from "@/lib/ui/icons";
import { useAmbiente } from "./useAmbiente";

export function SeletorDeAmbiente() {
  const t = useT();
  const pathname = usePathname() ?? "";
  const { ambiente, escolher } = useAmbiente();
  if (!pathname.startsWith("/app/inbox")) return null;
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
