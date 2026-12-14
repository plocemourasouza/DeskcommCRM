"use client";
/**
 * oSystems — a linha das pílulas fixas (`+ devolução`, `+ dúvida`…) sob as
 * sugestões do produto nas tags da conversa (Fase 66, instrução §3.5).
 *
 * O "+" é ícone, não texto: o nome acessível é "Sugestão rápida: <tag>", e as
 * listas "+ <tag>" do produto (que os testes dele leem pelo texto) continuam
 * sendo só as dele.
 */
import { useT } from "@/hooks/i18n/useT";
import { etiquetasFixasParaMostrar } from "@/lib/osystems/etiquetas-fixas";
import { Plus } from "@/lib/ui/icons";

export function SugestoesFixasDeEtiqueta({
  selecionadas,
  jaSugeridas,
  digitado,
  disabled,
  onEscolher,
}: {
  selecionadas: readonly string[];
  jaSugeridas: readonly string[];
  digitado: string;
  disabled?: boolean;
  onEscolher: (tag: string) => void;
}) {
  const t = useT();
  const fixas = etiquetasFixasParaMostrar({ selecionadas, jaSugeridas, digitado });
  if (fixas.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1" data-osys-etiquetas-fixas="" aria-label={t("Sugestões rápidas")} role="group">
      {fixas.map((tag) => (
        <button
          key={tag}
          type="button"
          data-osys-etiqueta-fixa={tag}
          aria-label={`${t("Sugestão rápida")}: ${tag}`}
          onClick={() => onEscolher(tag)}
          disabled={disabled}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:border-solid hover:text-foreground disabled:opacity-50"
        >
          <Plus size={10} strokeWidth={1.6} aria-hidden />
          <span>{tag}</span>
        </button>
      ))}
    </div>
  );
}
