import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ehMarcaOsystems, inicialDaMarca, MarcaEmTexto, SimboloNeutro } from "./MarcaEmTexto";

describe("MarcaEmTexto (oSystems, F62/F66)", () => {
  it("barra aberta da oSystems: wordmark com o nome e a ARTE do símbolo (decorativa)", () => {
    const { container } = render(<MarcaEmTexto nome="oSystems CRM" recolhida={false} />);
    expect(screen.getByText("oSystems CRM").hasAttribute("data-osys-wordmark")).toBe(true);
    const simbolo = container.querySelector("[data-osys-simbolo]")!;
    expect(simbolo.hasAttribute("data-osys-arte")).toBe(true);
    expect(simbolo.getAttribute("aria-hidden")).toBe("true");
    const svg = simbolo.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    // nunca um desenho com nome (o do produto é svg[role=img]) nem <img> de logo
    expect(container.querySelector("svg[role=img]")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("outra marca: símbolo neutro com a inicial, sem desenho", () => {
    const { container } = render(<MarcaEmTexto nome="Loja da Ana" recolhida={false} />);
    const simbolo = container.querySelector("[data-osys-simbolo]")!;
    expect(simbolo.textContent).toBe("L");
    expect(simbolo.hasAttribute("data-osys-arte")).toBe(false);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("barra recolhida: só o nome para leitor de tela", () => {
    const { container } = render(<MarcaEmTexto nome="oSystems CRM" recolhida />);
    expect(screen.getByText("oSystems CRM").className).toContain("sr-only");
    expect(container.querySelector("[data-osys-simbolo]")).toBeNull();
  });

  it("inicial: acento e emoji não partem no meio", () => {
    expect(inicialDaMarca("ótica Sol")).toBe("Ó");
    expect(inicialDaMarca("  acme")).toBe("A");
    expect([...inicialDaMarca("🦊 Loja")]).toHaveLength(1);
  });

  it("reconhece a marca oSystems e só ela", () => {
    expect(ehMarcaOsystems("oSystems CRM")).toBe(true);
    expect(ehMarcaOsystems("  OSYSTEMS")).toBe(true);
    expect(ehMarcaOsystems("oSystems — Atendimento")).toBe(true);
    expect(ehMarcaOsystems("oSystemsX")).toBe(false);
    expect(ehMarcaOsystems("Loja oSystems")).toBe(false);
  });

  it("o símbolo aceita a variação grande da barra recolhida", () => {
    const { container } = render(<SimboloNeutro nome="Loja" className="osys-simbolo-grande" />);
    expect(container.firstElementChild!.className).toBe("osys-simbolo osys-simbolo-grande");
    const arte = render(<SimboloNeutro nome="oSystems CRM" className="osys-simbolo-grande" />);
    expect(arte.container.firstElementChild!.className).toBe("osys-simbolo osys-simbolo-arte osys-simbolo-grande");
  });
});
