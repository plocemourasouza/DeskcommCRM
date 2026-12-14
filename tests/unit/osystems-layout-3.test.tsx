/**
 * oSystems — Fase 66: vidro por padrão e em todo o /app, acabamentos (aba cortada,
 * fundo quente visível) e os itens que tinham ficado de fora (arte do símbolo,
 * cartão do contato escuro, etiquetas fixas, menu do arquivo).
 */
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Sidebar } from "@/components/shell/Sidebar";
import type { ActiveOrg, AuthUser } from "@/lib/auth/types";
import { CHAVE_DO_AMBIENTE } from "@/lib/osystems/ambiente";
import {
  aplicarTomDoCartao,
  ATRIBUTO_DO_CARTAO,
  CHAVE_DO_CARTAO,
  lerTomDoCartao,
} from "@/lib/osystems/cartao";
import { ETIQUETAS_FIXAS, etiquetasFixasParaMostrar } from "@/lib/osystems/etiquetas-fixas";
import { CASCA_DO_APP } from "@/lib/osystems/marcador";
import { AlternarTomDoCartao } from "@/components/osystems/AlternarTomDoCartao";
import { SugestoesFixasDeEtiqueta } from "@/components/osystems/SugestoesFixasDeEtiqueta";
import { useDestinosDoOsys } from "@/components/osystems/useDestinosDoOsys";

const authRef: { user: Pick<AuthUser, "is_platform_admin">; activeOrg: ActiveOrg | null } = {
  user: { is_platform_admin: false },
  activeOrg: null,
};
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => authRef,
  usePermission: () => false,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch: vi.fn() }),
  usePathname: () => "/app/inbox",
}));
vi.mock("@/components/connections/ConnectionHealthDot", () => ({ ConnectionHealthDot: () => null }));
vi.mock("@/components/shell/ContadorDeCasos", () => ({ ContadorDeCasos: () => null }));
vi.mock("@/components/shell/ContadorDaFila", () => ({ ContadorDaFila: () => null }));
vi.mock("@/components/shell/ContadorDeTarefas", () => ({ ContadorDeTarefas: () => null }));
vi.mock("@/app/actions/shell/toggleSidebar", () => ({ toggleSidebar: vi.fn() }));
vi.mock("@/components/shell/VersionFooter", () => ({ VersionFooter: () => null }));

const css = readFileSync("app/osystems/osystems.css", "utf8");

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute(ATRIBUTO_DO_CARTAO);
});
afterEach(() => cleanup());

describe("etiquetas fixas (instrução §3.5, Card 3)", () => {
  it("são as oito do arquivo", () => {
    expect([...ETIQUETAS_FIXAS]).toEqual([
      "devolução",
      "dúvida",
      "elogio",
      "orçamento",
      "pós-venda",
      "reclamação",
      "troca",
      "urgente",
    ]);
  });

  it("não repetem o que a conversa tem nem o que o produto já sugere (sem caixa/acento) e filtram pelo digitado", () => {
    const fixas = etiquetasFixasParaMostrar({
      selecionadas: ["Urgente"],
      jaSugeridas: ["duvida", "carteira-ana"],
      digitado: "",
    });
    expect(fixas).toEqual(["devolução", "elogio", "orçamento", "pós-venda", "reclamação", "troca"]);
    expect(etiquetasFixasParaMostrar({ selecionadas: [], jaSugeridas: [], digitado: "ORCA" })).toEqual(["orçamento"]);
    expect(etiquetasFixasParaMostrar({ selecionadas: [], jaSugeridas: [], digitado: "carteira" })).toEqual([]);
  });

  it("a linha mostra as pílulas com nome acessível próprio e o clique devolve a etiqueta", () => {
    const escolher = vi.fn();
    render(<SugestoesFixasDeEtiqueta selecionadas={[]} jaSugeridas={[]} digitado="" onEscolher={escolher} />);
    const botoes = screen.getAllByRole("button");
    expect(botoes).toHaveLength(8);
    // o "+" é ícone: o texto da pílula não começa com "+ " (a lista do produto é lida assim)
    expect(botoes.every((b) => !(b.textContent ?? "").startsWith("+ "))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Sugestão rápida: urgente" }));
    expect(escolher).toHaveBeenCalledWith("urgente");
  });

  it("o editor de tags do produto monta a linha e passa pelo mesmo caminho da sugestão", () => {
    const fonte = readFileSync("components/inbox/ConversationTagsEditor.tsx", "utf8");
    expect(fonte).toContain("<SugestoesFixasDeEtiqueta");
    expect(fonte).toMatch(/onEscolher=\{\(tag\) =>\s*podeDefinirCor \? setSugestao\(/);
  });
});

describe("cartão do contato claro/escuro (instrução §3.5)", () => {
  it("lê e aplica o tom (só o escuro marca o documento)", () => {
    expect(lerTomDoCartao(null)).toBe("claro");
    expect(lerTomDoCartao({ getItem: () => "escuro" })).toBe("escuro");
    expect(lerTomDoCartao({ getItem: () => "roxo" })).toBe("claro");
    aplicarTomDoCartao(document.documentElement, "escuro");
    expect(document.documentElement.getAttribute(ATRIBUTO_DO_CARTAO)).toBe("escuro");
    aplicarTomDoCartao(document.documentElement, "claro");
    expect(document.documentElement.hasAttribute(ATRIBUTO_DO_CARTAO)).toBe(false);
  });

  it("o botão aparece com o vidro (padrão) e alterna, gravando a escolha", () => {
    render(<AlternarTomDoCartao />);
    const botao = screen.getByTestId("osys-tom-do-cartao");
    expect(botao).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(CHAVE_DO_CARTAO)).toBe("escuro");
    expect(document.documentElement.getAttribute(ATRIBUTO_DO_CARTAO)).toBe("escuro");
    fireEvent.click(botao);
    expect(document.documentElement.hasAttribute(ATRIBUTO_DO_CARTAO)).toBe(false);
  });

  it("no visual Padrão (sem vidro) não há o que alternar", () => {
    window.localStorage.setItem(CHAVE_DO_AMBIENTE, "padrao");
    const { container } = render(<AlternarTomDoCartao />);
    expect(container.innerHTML).toBe("");
  });

  it("o painel do produto monta o botão no cabeçalho Contato; o CSS respeita a escolha", () => {
    const fonte = readFileSync("components/inbox/CRMSidePanel.tsx", "utf8");
    expect(fonte).toMatch(/\{t\("Contato"\)\}\s*<\/h3>\s*<AlternarTomDoCartao \/>/);
    expect(css).toContain('html[data-osys-ambiente]:not([data-osys-cartao="escuro"]) [data-osys-inbox] [data-testid="inbox-contato"]');
    expect(css).toMatch(/\[data-osys-cartao="escuro"\] \[data-osys-inbox\] \[data-testid="inbox-contato"\] > \[class\*="rounded"\] \{\s*background: var\(--glass-elevated\);/);
  });
});

describe("menu: os grupos e a ordem do arquivo de instruções (§3.2)", () => {
  it("admin vê Atendimento / CRM / Agente de IA / Canais / Análise com os itens do arquivo, e Configurações no rodapé", () => {
    authRef.activeOrg = { orgId: "org-1", name: "Org", role: "admin" };
    const { container } = render(<Sidebar collapsed={false} />);
    const itens = (id: string) =>
      [...container.querySelectorAll(`.nav-grupo-${id} a`)].map((a) => (a.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(itens("atendimento")).toEqual(["Inbox", "Radar", "Agenda", "Respostas rápidas"]);
    expect(itens("crm")).toEqual(["Funis", "Contatos", "Tarefas", "Ver tudo em CRM"]);
    expect(itens("ia")).toEqual(["Agentes", "Follow-ups", "Casos", "Ver tudo em IA"]);
    expect(itens("canais")).toEqual(["Conexões", "Webhooks"]);
    expect(itens("analise")).toEqual(["Desempenho", "Meta Ads", "Atividades", "Ver tudo em Análise"]);
    expect(itens("organizacao")[0]).toBe("Configurações");
  });

  it("Conexões ganha o indicador verde pulsante com o vidro (sem movimento quando pedido)", () => {
    expect(css).toContain('[data-casca="menu"] a[href="/app/connections"] .bg-success {\n  animation: osys-pulso');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*html\[data-osys-ambiente\] \[data-casca="menu"\] a\[href="\/app\/connections"\] \.bg-success \{\s*animation: none;/);
  });
});

describe("vidro em todo o /app", () => {
  it("a casca do /app liga o vidro; o layout raiz publica o padrão da instalação", () => {
    expect(readFileSync("app/app/_components/AppShell.tsx", "utf8")).toMatch(/\n  useVidroDoApp\(\);\n/);
    expect(readFileSync("app/layout.tsx", "utf8")).toContain(
      "data-osys-ambiente-padrao={ambientePadraoDaInstalacao()}",
    );
  });

  it("a paleta oferece os fundos em qualquer tela da casca (os comandos da Inbox, só nela)", () => {
    const desmarcar = CASCA_DO_APP.marcar();
    const { result } = renderHook(() => useDestinosDoOsys());
    const rotulos = result.current.map((d) => d.label);
    expect(rotulos.filter((r) => r.startsWith("Fundo ambiente: "))).toHaveLength(4);
    expect(rotulos).not.toContain("Sugerir resposta");
    act(() => desmarcar());
  });

  it("regras só da Inbox ficam presas a ela; as outras telas ganham o vidro de leitura", () => {
    expect(css).toContain('[data-casca="conteudo"] > main:has([data-osys-inbox]) {\n    padding: 0;\n    overflow: hidden;');
    expect(css).not.toMatch(/\[data-casca="conteudo"\] > main \{/);
    expect(css).toMatch(/\[data-casca="conteudo"\] > main:not\(:has\(\[data-osys-inbox\]\)\) \{\s*background: var\(--glass-stack\);/);
  });
});

describe("acabamentos da F62 revistos", () => {
  it("abas: encaixe no começo de cada aba, depois do degradê (a 1ª nunca fica cortada)", () => {
    expect(css).toMatch(/\[role="tablist"\] \{\s*flex-wrap: nowrap;[^}]*padding: 2px 18px 8px;[^}]*scroll-padding-inline: 18px;[^}]*scroll-snap-type: x mandatory;/);
    expect(css).toMatch(/:is\(\[role="tab"\], \[data-testid="menu-das-abas"\]\) \{\s*scroll-snap-align: start;/);
    // o degradê das bordas cobre exatamente o recuo
    expect(css).toContain("linear-gradient(to right, transparent 0, #000 18px, #000 calc(100% - 18px), transparent 100%)");
  });

  it("fundo quente visível: a janela é só moldura, a leitura do chat tem uma camada", () => {
    const bloco = css.slice(css.indexOf("@media (min-width: 768px)"));
    expect(bloco).toMatch(/\[data-casca="raiz"\] \{[^}]*background: transparent;/);
    expect(bloco).toMatch(/\[data-casca="topo"\] \{\s*background: var\(--glass-shell\);/);
    expect(bloco).toMatch(/\[data-casca="menu"\] \{[^}]*background: var\(--glass-stack\);/);
    expect(bloco).toMatch(/\[data-coluna="ficha"\] \{\s*background: var\(--glass-stack\);/);
    expect(css).toContain("--glass-stack: linear-gradient(var(--glass-pane), var(--glass-pane)), var(--glass-shell);");
  });

  it("arte do símbolo: vidro cobalto translúcido com borda especular", () => {
    expect(css).toMatch(/\.osys-simbolo-arte \{[^}]*border: 1px solid rgba\(255, 255, 255, 0\.55\);[^}]*rgba\(59, 130, 246, 0\.78\)[^}]*inset 0 1px 0 rgba\(255, 255, 255, 0\.6\)/);
  });
});
