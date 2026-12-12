/**
 * oSystems — a marca da instalação SEM logo enviado (Fase 62, achado 1).
 *
 * Quando a instalação tem NOME próprio (ex.: "oSystems CRM" em
 * `platform_branding.app_name`) e nenhum logo, a barra lateral mostrava o nome
 * num `<span>` simples. Aqui ele vira um wordmark em texto (branco gelo com o
 * vidro ligado) ao lado de um SÍMBOLO NEUTRO: um ladrilho de vidro cobalto com a
 * inicial da própria marca — nunca o desenho do produto original
 * (`components/branding/MarcaDoProduto.tsx`), que só aparece quando a marca é a
 * do produto (`marcaEhADoProduto`).
 *
 * O símbolo é `<span aria-hidden>` e não `<svg role="img">`: o nome já é lido no
 * wordmark (ou no `sr-only` da barra recolhida), e a regra do upstream
 * (`tests/unit/marca-do-produto.test.tsx`) mede "nenhum svg[role=img]" para quem
 * tem nome próprio. O desenho mora em `app/osystems/osystems.css`
 * (`.osys-simbolo`, `.osys-wordmark`): CSS próprio, sem utilitário arbitrário.
 */
import { cn } from "@/lib/utils";

/** A inicial da marca — spread, e não `[0]`, para não partir emoji/acento composto. */
export function inicialDaMarca(nome: string): string {
  return ([...nome.trim()][0] ?? "").toUpperCase();
}

export function SimboloNeutro({ nome, className }: { nome: string; className?: string }) {
  return (
    <span aria-hidden data-osys-simbolo="" className={cn("osys-simbolo", className)}>
      {inicialDaMarca(nome)}
    </span>
  );
}

/**
 * Símbolo + nome com a barra aberta; recolhida (64px), só o nome para leitor de
 * tela — o símbolo da barra recolhida é desenhado ao lado pela própria Sidebar.
 */
export function MarcaEmTexto({ nome, recolhida }: { nome: string; recolhida: boolean }) {
  if (recolhida) {
    return <span className="sr-only">{nome}</span>;
  }
  return (
    <span data-osys-marca="" className="flex min-w-0 items-center gap-2">
      <SimboloNeutro nome={nome} />
      <span data-osys-wordmark="" className="osys-wordmark min-w-0 truncate" title={nome}>
        {nome}
      </span>
    </span>
  );
}
