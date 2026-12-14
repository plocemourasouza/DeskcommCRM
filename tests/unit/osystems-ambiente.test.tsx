/**
 * oSystems — o fundo ambiente: escolha por aparelho, ciclo do botão e o vidro
 * que a casca do /app liga e desliga no documento (Fases 61 e 66).
 *
 * Fase 66: o vidro vem LIGADO para quem nunca escolheu (padrão da instalação no
 * `<html data-osys-ambiente-padrao>`, de fábrica `quente`), e quem escolheu
 * "Padrão" continua no visual de sempre.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AMBIENTE_ANTES_DE_MONTAR,
  AMBIENTE_DE_FABRICA,
  ATRIBUTO_DO_PADRAO_DA_INSTALACAO,
  CHAVE_DO_AMBIENTE,
  classeDoAmbiente,
  lerAmbiente,
  padraoDaInstalacao,
  proximoAmbiente,
  temVidro,
} from "@/lib/osystems/ambiente";
import { ambientePadraoDaInstalacao } from "@/lib/osystems/ambiente-da-instalacao";
import { useAmbiente } from "@/components/osystems/useAmbiente";
import { aplicarVidro, useVidroDoApp } from "@/components/osystems/useVidroDoApp";
import { useVidroDaInbox } from "@/components/osystems/useVidroDaInbox";
import { SeletorDeAmbiente } from "@/components/osystems/SeletorDeAmbiente";
import { inboxNaTela } from "@/lib/osystems/inbox-na-tela";
import { CASCA_DO_APP } from "@/lib/osystems/marcador";

let desmarcar: (() => void) | null = null;

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.setAttribute("data-theme", "light");
  document.documentElement.removeAttribute("data-osys-ambiente");
  document.documentElement.removeAttribute(ATRIBUTO_DO_PADRAO_DA_INSTALACAO);
  document.body.className = "";
});
afterEach(() => {
  desmarcar?.();
  desmarcar = null;
  vi.restoreAllMocks();
});

describe("lib/osystems/ambiente", () => {
  it("sem escolha, valor estranho ou armazenamento quebrado = o padrão (de fábrica: vidro Quente)", () => {
    expect(AMBIENTE_DE_FABRICA).toBe("quente");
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

  it("a escolha individual 'Padrão' vence o padrão da instalação", () => {
    expect(lerAmbiente({ getItem: () => "padrao" })).toBe("padrao");
    expect(lerAmbiente({ getItem: () => "padrao" }, "aurora")).toBe("padrao");
    expect(lerAmbiente({ getItem: () => null }, "aurora")).toBe("aurora");
  });

  it("padrão da instalação: valor da variável/atributo, tolerante; estranho = de fábrica", () => {
    expect(padraoDaInstalacao("padrao")).toBe("padrao");
    expect(padraoDaInstalacao(" Escuro ")).toBe("escuro");
    expect(padraoDaInstalacao("neon")).toBe("quente");
    expect(padraoDaInstalacao(null)).toBe("quente");
    expect(ambientePadraoDaInstalacao(undefined)).toBe("quente");
    expect(ambientePadraoDaInstalacao("padrao")).toBe("padrao");
  });

  it("antes de montar (servidor e 1º render) o desenho é o do produto, sem vidro", () => {
    expect(AMBIENTE_ANTES_DE_MONTAR).toBe("padrao");
    expect(temVidro(AMBIENTE_ANTES_DE_MONTAR)).toBe(false);
  });

  it("o botão percorre Padrão → Quente → Escuro → Aurora → Padrão", () => {
    expect(proximoAmbiente("padrao")).toBe("quente");
    expect(proximoAmbiente("quente")).toBe("escuro");
    expect(proximoAmbiente("escuro")).toBe("aurora");
    expect(proximoAmbiente("aurora")).toBe("padrao");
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

  it("se o tema do produto reescreve o data-theme, o vidro segura o escuro e devolve a escolha nova", async () => {
    const desfazer = aplicarVidro(document.documentElement, document.body, "quente");
    document.documentElement.setAttribute("data-theme", "light"); // o ThemeProvider aplicando a escolha da pessoa
    await Promise.resolve();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    document.documentElement.setAttribute("data-theme", "dark");
    desfazer();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("no visual padrão não mexe em nada", () => {
    aplicarVidro(document.documentElement, document.body, "padrao")();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
  });
});

describe("useVidroDoApp (casca do /app) + useAmbiente", () => {
  it("sem escolha nenhuma o vidro vem LIGADO (Quente) e sai junto com a casca", () => {
    const { result, unmount } = renderHook(() => useVidroDoApp());
    expect(result.current).toEqual({ ambiente: "quente", vidro: true });
    expect(document.documentElement.getAttribute("data-osys-ambiente")).toBe("quente");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.body.classList.contains("ambient-warm")).toBe(true);
    unmount();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.body.classList.contains("ambient-warm")).toBe(false);
  });

  it("a instalação pode nascer em outro fundo — ou sem vidro — pelo atributo do <html>", () => {
    document.documentElement.setAttribute(ATRIBUTO_DO_PADRAO_DA_INSTALACAO, "padrao");
    const sem = renderHook(() => useVidroDoApp());
    expect(sem.result.current).toEqual({ ambiente: "padrao", vidro: false });
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
    sem.unmount();
    document.documentElement.setAttribute(ATRIBUTO_DO_PADRAO_DA_INSTALACAO, "aurora");
    const com = renderHook(() => useVidroDoApp());
    expect(com.result.current.ambiente).toBe("aurora");
    com.unmount();
  });

  it("lê a escolha guardada, liga o vidro e desliga ao sair", () => {
    window.localStorage.setItem(CHAVE_DO_AMBIENTE, "escuro");
    const { result, unmount } = renderHook(() => useVidroDoApp());
    expect(result.current).toEqual({ ambiente: "escuro", vidro: true });
    expect(document.body.classList.contains("ambient-dark")).toBe(true);
    unmount();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.body.classList.contains("ambient-dark")).toBe(false);
  });

  it("quem escolheu 'Padrão' continua sem vidro mesmo com o padrão ligado", () => {
    window.localStorage.setItem(CHAVE_DO_AMBIENTE, "padrao");
    const { result, unmount } = renderHook(() => useVidroDoApp());
    expect(result.current).toEqual({ ambiente: "padrao", vidro: false });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
    unmount();
  });

  it("escolher grava, avisa os outros ganchos da aba e troca o vidro", () => {
    const vidro = renderHook(() => useVidroDoApp());
    const inbox = renderHook(() => useVidroDaInbox());
    const outro = renderHook(() => useAmbiente());
    act(() => outro.result.current.escolher("padrao"));
    expect(window.localStorage.getItem(CHAVE_DO_AMBIENTE)).toBe("padrao");
    expect(vidro.result.current.vidro).toBe(false);
    expect(inbox.result.current.vidro).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    act(() => outro.result.current.escolher("aurora"));
    expect(vidro.result.current.ambiente).toBe("aurora");
    expect(inbox.result.current.ambiente).toBe("aurora");
    expect(document.documentElement.getAttribute("data-osys-ambiente")).toBe("aurora");
    vidro.unmount();
    inbox.unmount();
  });

  it("a Inbox só publica que está na tela; quem aplica o vidro é a casca", () => {
    const inbox = renderHook(() => useVidroDaInbox());
    expect(inboxNaTela()).toBe(true);
    expect(inbox.result.current.vidro).toBe(true);
    expect(document.documentElement.hasAttribute("data-osys-ambiente")).toBe(false);
    inbox.unmount();
    expect(inboxNaTela()).toBe(false);
  });
});

describe("SeletorDeAmbiente (botão do topo)", () => {
  it("em toda tela da casca mostra o fundo atual (Quente de fábrica) e alterna a cada clique", () => {
    desmarcar = CASCA_DO_APP.marcar();
    render(<SeletorDeAmbiente />);
    const botao = screen.getByTestId("osys-seletor-de-ambiente");
    expect(botao.getAttribute("data-ambiente")).toBe("quente");
    expect(botao.getAttribute("aria-label")).toBe("Fundo ambiente: Quente");
    fireEvent.click(botao);
    expect(botao.getAttribute("data-ambiente")).toBe("escuro");
    expect(window.localStorage.getItem(CHAVE_DO_AMBIENTE)).toBe("escuro");
  });

  it("fora da casca do /app não aparece", () => {
    expect(CASCA_DO_APP.ativo()).toBe(false);
    const { container } = render(<SeletorDeAmbiente />);
    expect(container.innerHTML).toBe("");
  });

  it("aparece quando a casca monta e some quando ela desmonta (sem depender da rota)", () => {
    const { container } = render(<SeletorDeAmbiente />);
    expect(container.innerHTML).toBe("");
    const casca = renderHook(() => useVidroDoApp());
    expect(screen.getByTestId("osys-seletor-de-ambiente")).toBeTruthy();
    act(() => casca.unmount());
    expect(container.innerHTML).toBe("");
  });
});
