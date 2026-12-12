/**
 * oSystems — micro-interações da Inbox (Fase 61): o cross-fade ao trocar de
 * conversa e os comandos da Command Palette (Ctrl/Cmd+K).
 */
import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/app/inbox" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { DURACAO_DA_TROCA_MS, useTrocaSuave } from "@/components/osystems/useTrocaSuave";
import { acionarSugestao, useComandosDaInbox } from "@/components/osystems/useComandosDaInbox";
import { useDestinosDoOsys } from "@/components/osystems/useDestinosDoOsys";
import {
  conversasDaPaleta,
  dispararComando,
  MAXIMO_DE_CONVERSAS_NA_PALETA,
  publicarConversasDaPaleta,
} from "@/lib/osystems/comandos";

function movimento(reduzido: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (q: string) =>
      ({ matches: reduzido && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
  });
}

beforeEach(() => {
  nav.pathname = "/app/inbox";
  publicarConversasDaPaleta([]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useTrocaSuave (cross-fade de 150–200 ms)", () => {
  it("a duração está na faixa pedida", () => {
    expect(DURACAO_DA_TROCA_MS).toBeGreaterThanOrEqual(150);
    expect(DURACAO_DA_TROCA_MS).toBeLessThanOrEqual(200);
  });

  it("não pisca na montagem; liga na troca e desliga sozinho", () => {
    vi.useFakeTimers();
    movimento(false);
    const { result, rerender } = renderHook(({ id }) => useTrocaSuave(id), { initialProps: { id: "a" as string | null } });
    expect(result.current).toBe(false);
    rerender({ id: "b" });
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(DURACAO_DA_TROCA_MS));
    expect(result.current).toBe(false);
  });

  it("com prefers-reduced-motion não há efeito", () => {
    movimento(true);
    const { result, rerender } = renderHook(({ id }) => useTrocaSuave(id), { initialProps: { id: "a" as string | null } });
    rerender({ id: "b" });
    expect(result.current).toBe(false);
  });

  it("fechar a conversa (id nulo) não pisca", () => {
    movimento(false);
    const { result, rerender } = renderHook(({ id }) => useTrocaSuave(id), { initialProps: { id: "a" as string | null } });
    rerender({ id: null });
    expect(result.current).toBe(false);
  });
});

describe("useComandosDaInbox", () => {
  it("executa os comandos que a paleta dispara", () => {
    const alternarPainel = vi.fn();
    const abrirConversa = vi.fn();
    renderHook(() => useComandosDaInbox({ alternarPainel, abrirConversa, rotuloSugerir: "Sugerir resposta" }, []));
    act(() => dispararComando({ tipo: "alternar-painel" }));
    act(() => dispararComando({ tipo: "abrir-conversa", id: "c-2" }));
    expect(alternarPainel).toHaveBeenCalledTimes(1);
    expect(abrirConversa).toHaveBeenCalledWith("c-2");
  });

  it("publica as conversas carregadas para a paleta e limpa ao sair", () => {
    const { unmount } = renderHook(() =>
      useComandosDaInbox({ alternarPainel: vi.fn(), abrirConversa: vi.fn(), rotuloSugerir: "x" }, [
        { id: "c-1", nome: "Contato de teste" },
      ]),
    );
    expect(conversasDaPaleta()).toEqual([{ id: "c-1", nome: "Contato de teste" }]);
    unmount();
    expect(conversasDaPaleta()).toEqual([]);
  });

  it("o teto de conversas na paleta é respeitado", () => {
    publicarConversasDaPaleta(Array.from({ length: 80 }, (_, i) => ({ id: `c-${i}`, nome: `n${i}` })));
    expect(conversasDaPaleta()).toHaveLength(MAXIMO_DE_CONVERSAS_NA_PALETA);
  });

  it("'Sugerir resposta' aciona o botão que o compositor já desenha", () => {
    const clicou = vi.fn();
    const { container } = render(
      <div data-testid="composer">
        <button aria-label="Sugerir resposta" onClick={clicou} />
      </div>,
    );
    expect(acionarSugestao(container, "Sugerir resposta")).toBe(true);
    expect(clicou).toHaveBeenCalledTimes(1);
    expect(acionarSugestao(container, "Outro")).toBe(false);
  });
});

describe("useDestinosDoOsys (itens da paleta)", () => {
  it("na Inbox: painel, sugestão, os 4 fundos e as conversas carregadas", () => {
    publicarConversasDaPaleta([{ id: "c-9", nome: "Contato de teste" }]);
    const { result } = renderHook(() => useDestinosDoOsys());
    const rotulos = result.current.map((d) => d.label);
    expect(rotulos).toContain("Recolher ou abrir o painel do contato");
    expect(rotulos).toContain("Sugerir resposta");
    expect(rotulos.filter((r) => r.startsWith("Fundo ambiente: "))).toHaveLength(4);
    expect(rotulos).toContain("Abrir conversa: Contato de teste");
    const ouvir = vi.fn();
    window.addEventListener("osys:comando", ouvir);
    result.current.find((d) => d.href === "osys:conversa:c-9")!.acao!();
    window.removeEventListener("osys:comando", ouvir);
    expect((ouvir.mock.calls[0]![0] as CustomEvent).detail).toEqual({ tipo: "abrir-conversa", id: "c-9" });
  });

  it("fora da Inbox só os fundos", () => {
    nav.pathname = "/app/kanban";
    const { result } = renderHook(() => useDestinosDoOsys());
    expect(result.current.every((d) => d.href.startsWith("osys:ambiente:"))).toBe(true);
  });
});
