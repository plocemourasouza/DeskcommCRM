/**
 * oSystems — acabamento da Fase 62: contraste AA dos pares NOVOS (marca sem logo,
 * janela de vidro no computador, menu, abas da fila, compositor em Nota interna,
 * estado "Aberta") e as regras de CSS que os sustentam.
 *
 * Mesmo método de `osystems-contraste.test.ts`: camadas compostas sobre o PIOR
 * ponto (o mais claro) de cada fundo ambiente; AA = 4,5:1 para texto normal.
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
const BRANCO: Rgb = [255, 255, 255];

const FUNDOS: Record<string, Rgb> = {
  quente: [140, 120, 105],
  escuro: [9, 9, 11],
  aurora: [40, 45, 85],
};
const SHELL: Camada = { cor: [14, 14, 18], alfa: 0.74 };
const PANE: Camada = { cor: [18, 18, 23], alfa: 0.56 };
const READING: Camada = { cor: [13, 13, 17], alfa: 0.8 };
const AREIA = hex("#e5d4be");

const TEXTO = hex("#f5f4ef");
const TEXTO_MUTED = hex("#a19e92");

const css = readFileSync("app/osystems/osystems.css", "utf8");

describe("Fase 62 — contraste AA dos pares novos", () => {
  it("símbolo neutro: inicial branca sobre todo o degradê cobalto", () => {
    for (const ponto of ["#2f6fe0", "#2563eb", "#1d4ed8"]) {
      expect(contraste(BRANCO, hex(ponto))).toBeGreaterThanOrEqual(4.5);
    }
    expect(css).toContain("linear-gradient(135deg, #2f6fe0 0%, #2563eb 55%, #1d4ed8 100%)");
  });

  for (const [nome, fundo] of Object.entries(FUNDOS)) {
    describe(`fundo ${nome}`, () => {
      // No computador o menu e a fila são painéis (0,56) DENTRO da janela (0,74).
      const painel = compor(fundo, SHELL, PANE);
      // Fase 66: a leitura do chat e SO a camada 0,80 (a janela virou moldura).
      const leitura = compor(fundo, READING);

      it("menu dentro da janela: texto, secundário, títulos (branco 60%) e wordmark gelo", () => {
        expect(contraste(TEXTO, painel)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, painel)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(compor(painel, { cor: BRANCO, alfa: 0.6 }), painel)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(hex("#f4f6fb"), painel)).toBeGreaterThanOrEqual(4.5);
        const ativo = compor(painel, { cor: BRANCO, alfa: 0.1 });
        expect(contraste(hex("#fafafa"), ativo)).toBeGreaterThanOrEqual(4.5);
      });

      it("fila: aba ativa clara, contador, select e busca no vidro", () => {
        const abaAtiva = compor(painel, { cor: BRANCO, alfa: 0.14 });
        expect(contraste(hex("#fafafa"), abaAtiva)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(hex("#09090b"), hex("#fafafa"))).toBeGreaterThanOrEqual(4.5);
        const controle = compor(painel, { cor: BRANCO, alfa: 0.06 });
        expect(contraste(TEXTO, controle)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(TEXTO_MUTED, controle)).toBeGreaterThanOrEqual(4.5);
      });

      it("compositor em Nota interna: texto e placeholder sobre a areia", () => {
        const area = compor(leitura, { cor: AREIA, alfa: 0.1 });
        const campo = compor(area, { cor: AREIA, alfa: 0.06 });
        expect(contraste(hex("#f4eadc"), campo)).toBeGreaterThanOrEqual(4.5);
        const placeholder = compor(campo, { cor: AREIA, alfa: 0.9 });
        expect(contraste(placeholder, campo)).toBeGreaterThanOrEqual(4.5);
      });

      it('estado "Aberta" em sage translúcido', () => {
        const selo = compor(leitura, { cor: hex("#c7d9c4"), alfa: 0.14 });
        expect(contraste(hex("#c7d9c4"), selo)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }

  it("envio da nota em areia sólida com ícone escuro", () => {
    expect(contraste(hex("#1c1917"), AREIA)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Fase 62 — regras de CSS do acabamento", () => {
  it("janela de vidro só no computador: margem 12 px, cantos 22 px, borda hairline", () => {
    const bloco = css.slice(css.indexOf("@media (min-width: 768px)"));
    expect(bloco).toMatch(/\[data-casca="raiz"\] \{[^}]*margin: 12px;[^}]*border-radius: 22px;[^}]*border: 1px solid rgba\(255, 255, 255, 0\.08\);/);
  });

  it("a pílula invertida vence a cor inline do canal", () => {
    expect(css).toMatch(/\[aria-current="true"\] \[data-osys-pilula\] \{\s*background: #ffffff !important;/);
  });

  it("Nota interna pinta o campo e o envio, não só a pílula", () => {
    expect(css).toMatch(/\[data-modo="note"\] textarea \{[^}]*border-color: rgba\(229, 212, 190, 0\.45\)/);
    expect(css).toMatch(/\[data-modo="note"\] :is\(button\[aria-label="Enviar"\]/);
  });

  it("abas da fila numa linha só, roláveis", () => {
    expect(css).toMatch(/\[role="tablist"\] \{\s*flex-wrap: nowrap;/);
  });

  it("o fundo Quente é o gradiente do arquivo de instruções", () => {
    expect(css).toContain("radial-gradient(ellipse 56% 52% at 14% 16%, rgba(229, 195, 166, 0.44)");
  });
});
