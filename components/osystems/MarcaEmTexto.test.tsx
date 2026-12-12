import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { inicialDaMarca, MarcaEmTexto, SimboloNeutro } from "./MarcaEmTexto";

describe("MarcaEmTexto (oSystems, F62)", () => {
  it("barra aberta: wordmark com o nome e o símbolo neutro com a inicial", () => {
    const { container } = render(<MarcaEmTexto nome="oSystems CRM" recolhida={false} />);
    expect(screen.getByText("oSystems CRM").hasAttribute("data-osys-wordmark")).toBe(true);
    const simbolo = container.querySelector("[data-osys-simbolo]")!;
    expect(simbolo.textContent).toBe("O");
    expect(simbolo.getAttribute("aria-hidden")).toBe("true");
    // nunca um desenho com nome (o do produto é svg[role=img])
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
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

  it("o símbolo aceita a variação grande da barra recolhida", () => {
    const { container } = render(<SimboloNeutro nome="Loja" className="osys-simbolo-grande" />);
    expect(container.firstElementChild!.className).toBe("osys-simbolo osys-simbolo-grande");
  });
});
