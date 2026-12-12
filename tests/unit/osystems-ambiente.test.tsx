/**
 * oSystems — o fundo ambiente: escolha por aparelho, ciclo do botão e o vidro
 * que a Inbox liga e desliga no documento (Fase 61).
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/app/inbox" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import {
  AMBIENTE_PADRAO,
  CHAVE_DO_AMBIENTE,
  classeDoAmbiente,
  lerAmbiente,
  proximoAmbiente,
  temVidro,
} from "@/lib/osystems/ambiente";
import { useAmbiente } from "@/components/osystems/useAmbiente";
import { aplicarVidro, useVidroDaInbox } from "@/components/osystems/useVidroDaInbox";
import { SeletorDeAmbiente } from "@/components/osystems/SeletorDeAmbiente";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.setAttribute("data-theme", "light");
  document.documentElement.removeAttribute("data-osys-ambiente");
  document.body.className = "";
  nav.pathname = "/app/inbox";
});
afterEach(() => vi.restoreAllMocks());

describe("lib/osystems/ambiente", () => {
  it("sem escolha, valor estranho ou armazenamento quebrado = o padrão (Quente)", () => {
    expect(AMBIENTE_PADRAO).toBe("quente");
    expect(lerAmbiente(null)).toBe("quente");
    expect(lerAmbiente({ getItem: () => "neon" })).toBe("quente");
    expect(
      lerAmbiente({
        getItem: () => {
          throw new Error("SecurityError");
        },
      }),
    ).toBe("quente");
    expect(lerAmbiente({ getItem: () => "aurora" })).toBe("aurora");
  });

  it("o botão percorre Quente → Escuro → Aurora → Padrão → Quente", () => {
    expect(proximoAmbiente("quente")).toBe("escuro");
    expect(proximoAmbiente("escuro")).toBe("aurora");
    expect(proximoAmbiente("aurora")).toBe("padrao");
    expect(proximoAmbiente("padrao")).toBe("quente");
  });

  it("cada fundo tem a sua classe .ambient-*; o padrão não tem vidro", () => {
    expect(classeDoAmbiente("quente")).toBe("ambient-warm");
    expect(classeDoAmbiente("escuro")).toBe("ambient-dark");
    expect(classeDoAmbiente("aurora")).toBe("ambient-aurora");
    expect(classeDoAmbiente("padrao")).toBeNull();
    expect(temVidro("padrao")).toBe(false);
  });
});

describe("aplicarVidro", () => {
  it("liga o vidro e devolve exatamente o tema de antes", () => {
    const desfazer = aplicarVidro(document.documentElement, document.body, "aurora");
    expect(document.documentElement.getAttribute("data-osys-ambiente")).toBe("aurora");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.body.classList.contains("ambient-aurora")).toBe(true);
    desfazer();
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.body.classList.contains("ambient-aurora")).toBe(false);
  });

  it("no visual padrão não mexe em nada", () => {
    aplicarVidro(document.documentElement, document.body, "padrao")();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
  });
});

describe("useVidroDaInbox + useAmbiente", () => {
  it("lê a escolha guardada, liga o vidro e desliga ao sair da Inbox", () => {
    window.localStorage.setItem(CHAVE_DO_AMBIENTE, "escuro");
    const { result, unmount } = renderHook(() => useVidroDaInbox());
    expect(result.current).toEqual({ ambiente: "escuro", vidro: true });
    expect(document.body.classList.contains("ambient-dark")).toBe(true);
    unmount();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.body.classList.contains("ambient-dark")).toBe(false);
  });

  it("escolher grava, avisa os outros ganchos da aba e troca o vidro", () => {
    const vidro = renderHook(() => useVidroDaInbox());
    const outro = renderHook(() => useAmbiente());
    act(() => outro.result.current.escolher("padrao"));
    expect(window.localStorage.getItem(CHAVE_DO_AMBIENTE)).toBe("padrao");
    expect(vidro.result.current.vidro).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    act(() => outro.result.current.escolher("aurora"));
    expect(vidro.result.current.ambiente).toBe("aurora");
    expect(document.documentElement.getAttribute("data-osys-ambiente")).toBe("aurora");
    vidro.unmount();
  });
});

describe("SeletorDeAmbiente (botão do topo)", () => {
  it("na Inbox mostra o fundo atual e alterna a cada clique", () => {
    render(<SeletorDeAmbiente />);
    const botao = screen.getByTestId("osys-seletor-de-ambiente");
    expect(botao.getAttribute("data-ambiente")).toBe("quente");
    expect(botao.getAttribute("aria-label")).toBe("Fundo ambiente: Quente");
    fireEvent.click(botao);
    expect(botao.getAttribute("data-ambiente")).toBe("escuro");
    expect(window.localStorage.getItem(CHAVE_DO_AMBIENTE)).toBe("escuro");
  });

  it("fora da Inbox não aparece", () => {
    nav.pathname = "/app/kanban";
    const { container } = render(<SeletorDeAmbiente />);
    expect(container.innerHTML).toBe("");
  });
});
