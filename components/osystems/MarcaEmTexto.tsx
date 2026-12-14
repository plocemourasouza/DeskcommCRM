/**
 * oSystems — a marca da instalação SEM logo enviado (Fase 62, achado 1).
 *
 * Quando a instalação tem NOME próprio (ex.: "oSystems CRM" em
 * `platform_branding.app_name`) e nenhum logo, a barra lateral mostrava o nome
 * num `<span>` simples. Aqui ele vira um wordmark em texto (branco gelo com o
 * vidro ligado) ao lado de um SÍMBOLO — nunca o desenho do produto original
 * (`components/branding/MarcaDoProduto.tsx`), que só aparece quando a marca é a
 * do produto (`marcaEhADoProduto`).
 *
 * Fase 66 — a ARTE do símbolo: quando a marca é a oSystems, o ladrilho de vidro
 * cobalto translúcido (borda especular) leva o desenho vetorial oSystems (um "o"
 * em anel com o ponto em órbita — o "sistema"). Qualquer outra marca continua
 * com a inicial dela (símbolo neutro). O desenho é `<svg aria-hidden>` dentro
 * de um `<span aria-hidden>`, nunca `svg[role=img]`: o nome já é lido no
 * wordmark (ou no `sr-only` da barra recolhida), e a regra do upstream
 * (`tests/unit/marca-do-produto.test.tsx`) mede "nenhum svg[role=img]" para quem
 * tem nome próprio. Estilo em `app/osystems/osystems.css` (`.osys-simbolo*`).
 */
import { cn } from "@/lib/utils";

/** A inicial da marca — spread, e não `[0]`, para não partir emoji/acento composto. */
export function inicialDaMarca(nome: string): string {
  return ([...nome.trim()][0] ?? "").toUpperCase();
}

/** A marca é a oSystems? ("oSystems", "oSystems CRM", "OSYSTEMS — Atendimento"…) */
export function ehMarcaOsystems(nome: string): boolean {
  return /^osystems(?![a-z0-9])/i.test(nome.trim());
}

/** O desenho vetorial oSystems: anel ("o") com uma órbita elíptica e o satélite. Decorativo. */
export function ArteDoSimbolo() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-osys-arte-svg=""
      fill="none"
    >
      <circle cx="12" cy="12" r="4.6" stroke="currentColor" strokeWidth="2.2" />
      <ellipse cx="12" cy="12" rx="9.6" ry="3.8" transform="rotate(-28 12 12)" stroke="currentColor" strokeWidth="1.1" opacity="0.75" />
      <circle cx="19.9" cy="7.6" r="1.7" fill="currentColor" />
    </svg>
  );
}

export function SimboloNeutro({ nome, className }: { nome: string; className?: string }) {
  if (ehMarcaOsystems(nome)) {
    return (
      <span aria-hidden data-osys-simbolo="" data-osys-arte="" className={cn("osys-simbolo osys-simbolo-arte", className)}>
        <ArteDoSimbolo />
      </span>
    );
  }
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
