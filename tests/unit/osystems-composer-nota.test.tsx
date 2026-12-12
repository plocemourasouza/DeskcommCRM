/**
 * oSystems — modo Nota interna (item 4.3 do layout, Fase 61). A transição para o
 * tom Areia é do CSS (`[data-testid="composer"][data-modo="note"]` em
 * `app/osystems/osystems.css`); aqui se prova o gancho que ele lê: o compositor
 * declara o modo no DOM, e o placeholder deixa claro que a nota não vai ao cliente.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/inbox/useSendMessage", () => ({
  useSendMessage: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), enviarEmSequencia: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useCreateNote", () => ({
  useCreateNote: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useUploadMedia", () => ({
  useUploadMedia: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useMessageTemplates", () => ({
  useGruposDeRespostas: () => ({ data: [] }),
  useMessageTemplates: () => ({ data: [], isLoading: false }),
}));
vi.mock("@/hooks/inbox/useDraftReply", () => ({
  useDraftReply: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { Composer } from "@/components/inbox/Composer";

describe("Composer — modo declarado para o vidro oSystems", () => {
  it("nasce em `reply` e vai a `note` ao escolher Nota interna", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Composer conversationId="conv-1" />
      </QueryClientProvider>,
    );
    const raiz = screen.getByTestId("composer");
    expect(raiz.getAttribute("data-modo")).toBe("reply");
    fireEvent.click(screen.getByRole("button", { name: /nota interna/i }));
    expect(raiz.getAttribute("data-modo")).toBe("note");
    expect(screen.getByPlaceholderText(/nota interna/i)).toBeInTheDocument();
  });

  it("o CSS pinta a nota em areia, com transição de 200 ms", () => {
    const css = readFileSync("app/osystems/osystems.css", "utf8");
    expect(css).toMatch(/\[data-testid="composer"\]\[data-modo="note"\]\s*\{\s*background: rgba\(229, 212, 190, 0\.1\);\s*border-color: rgba\(229, 212, 190, 0\.3\);/);
    expect(css).toMatch(/background-color 200ms ease/);
  });
});
