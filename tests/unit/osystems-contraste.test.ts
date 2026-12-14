/**
 * oSystems — contraste AA do vidro (Fase 61). O vidro só troca SUPERFÍCIES; o
 * texto continua o do tema escuro do produto. Aqui se mede, com as camadas
 * compostas sobre o PIOR ponto de cada fundo ambiente, que os pares de leitura
 * passam de 4,5:1 (WCAG AA, texto normal).
 *
 * Pior ponto = o mais claro que o gradiente alcança (o centro das elipses
 * somadas, com folga para cima). Valores conferidos com `app/osystems/osystems.css`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Rgb = [number, number, number];
type Camada = { cor: Rgb; alfa: number };

function compor(fundo: Rgb, ...camadas: Camada[]): Rgb {
  return camadas.reduce<Rgb>(
    (base, { cor, alfa }) => [0, 1, 2].map((i) => cor[i]! * alfa + base[i]! * (1 - alfa)) as Rgb,
    fundo,
  );
}
function luminancia([r, g, b]: Rgb): number {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}
function contraste(a: Rgb, b: Rgb): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

// Pior ponto (mais claro) de cada fundo, com folga.
const FUNDOS: Record<string, Rgb> = {
  quente: [140, 120, 105],
  escuro: [9, 9, 11],
  aurora: [40, 45, 85],
};
const SHELL: Camada = { cor: [14, 14, 18], alfa: 0.74 };
const PANE: Camada = { cor: [18, 18, 23], alfa: 0.56 };
const READING: Camada = { cor: [13, 13, 17], alfa: 0.8 };
const MENU: Camada = { cor: [14, 14, 18], alfa: 0.8 };

// Texto do tema escuro do produto (app/globals.css, [data-theme="dark"]).
const TEXTO = hex("#f5f4ef");
const TEXTO_MUTED = hex("#a19e92");

describe("contraste AA do vidro oSystems", () => {
  for (const [nome, fundo] of Object.entries(FUNDOS)) {
    describe(`fundo ${nome}`, () => {
      // Fase 66: a leitura do chat e SO a camada 0,80 (a janela virou moldura).
      const leitura = compor(fundo, READING);
      const foraDaInbox = compor(fundo, SHELL, PANE);
      const lista = compor(fundo, SHELL, PANE);
      const menu = compor(fundo, MENU);

      it("texto e texto secundário do chat", () => {
        expect(contraste(TEXTO, leitura)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, leitura)).toBeGreaterThanOrEqual(4.5);
      });
      it("bolha recebida (branco 6%) e enviada (azul 25%)", () => {
        const recebida = compor(leitura, { cor: [255, 255, 255], alfa: 0.06 });
        const enviada = compor(leitura, { cor: [37, 99, 235], alfa: 0.25 });
        expect(contraste(TEXTO, recebida)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(hex("#f4f4f5"), enviada)).toBeGreaterThanOrEqual(4.5);
      });
      it("nota interna em areia", () => {
        const nota = compor(leitura, { cor: hex("#e5d4be"), alfa: 0.13 });
        expect(contraste(hex("#f4eadc"), nota)).toBeGreaterThanOrEqual(4.5);
      });
      it("fila e painel (texto e secundário) e item selecionado", () => {
        expect(contraste(TEXTO_MUTED, lista)).toBeGreaterThanOrEqual(4.5);
        const selecionado = compor(lista, { cor: [255, 255, 255], alfa: 0.1 });
        expect(contraste(TEXTO, selecionado)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, selecionado)).toBeGreaterThanOrEqual(4.5);
      });
      it("menu lateral direto sobre o fundo", () => {
        expect(contraste(TEXTO, menu)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, menu)).toBeGreaterThanOrEqual(4.5);
      });
      it("telas fora da Inbox (casca + painel) e o cartão escuro (branco 10%)", () => {
        expect(contraste(TEXTO_MUTED, foraDaInbox)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, compor(foraDaInbox, { cor: [255, 255, 255], alfa: 0.1 }))).toBeGreaterThanOrEqual(4.5);
        const escuro = compor(lista, { cor: [255, 255, 255], alfa: 0.1 });
        expect(contraste(TEXTO, escuro)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, escuro)).toBeGreaterThanOrEqual(4.5);
      });
      it("cartão claro do contato", () => {
        const cartao = compor(lista, { cor: [248, 248, 250], alfa: 0.93 });
        expect(contraste(hex("#111114"), cartao)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(hex("#4b4b52"), cartao)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }

  it("pílulas sólidas: não lidas (sage), Nota interna ativa (areia) e fila selecionada (invertida)", () => {
    expect(contraste(hex("#09090b"), hex("#c7d9c4"))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex("#1c1917"), hex("#e5d4be"))).toBeGreaterThanOrEqual(4.5);
    expect(readFileSync("app/osystems/osystems.css", "utf8")).toMatch(
      /button\.bg-warning \{\s*background: var\(--pastel-sand\);\s*color: #1c1917;/,
    );
    expect(contraste(hex("#09090b"), hex("#ffffff"))).toBeGreaterThanOrEqual(4.5);
  });

  it("as camadas medidas são as do CSS", () => {
    const css = readFileSync("app/osystems/osystems.css", "utf8");
    expect(css).toContain("--glass-shell: rgba(14, 14, 18, 0.74)");
    expect(css).toContain("--glass-pane: rgba(18, 18, 23, 0.56)");
    expect(css).toContain("--glass-reading: rgba(13, 13, 17, 0.8)");
    expect(css).toContain("background: rgba(14, 14, 18, 0.8);");
    expect(css).toContain("--glass-light: rgba(248, 248, 250, 0.93)");
  });

  it("o CSS próprio entra pelo globals e desliga o movimento quando pedido", () => {
    expect(readFileSync("app/globals.css", "utf8")).toContain('@import "./osystems/osystems.css";');
    const css = readFileSync("app/osystems/osystems.css", "utf8");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none !important/);
    expect(css).toContain(":focus-visible");
  });
});
