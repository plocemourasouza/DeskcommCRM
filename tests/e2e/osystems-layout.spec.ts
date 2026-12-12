/**
 * oSystems — o layout Obsidian Glassmorphism da Inbox provado pela tela (Fase 61).
 *
 * Capturas em `evidence/osystems-layout/`, em 1366×768 e 1920×1080:
 *   1. a Inbox nos 3 fundos (Quente, Escuro, Aurora) com uma conversa aberta;
 *   2. a conversa SELECIONADA na fila (vidro claro + pílula invertida);
 *   3. o modo Nota interna (compositor em areia);
 *   4. o painel de CRM recolhido e aberto — pela Command Palette (Ctrl+K);
 * e as medidas que sustentam cada captura (atributos que o CSS lê). O "Padrão"
 * (sem vidro) prova que o visual de sempre continua disponível.
 *
 * Fixtures: canal, contato, duas conversas e mensagens da organização do `agent`,
 * criados no `beforeAll` e apagados no `afterAll` (como em `inbox-varios-anexos`).
 */
import { randomInt, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { test, expect, type Page } from "./helpers/test";
import { credenciaisSupabaseDeTeste } from "../../scripts/lib/env-de-teste";

interface E2ECreds {
  password: string;
  users: Record<string, { id: string; email: string; role: string }>;
}

const creds = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".e2e-creds.json"), "utf8")) as E2ECreds;
const EVIDENCIA = path.join(process.cwd(), "evidence", "osystems-layout");
const credenciais = credenciaisSupabaseDeTeste();
const db = createClient(credenciais.url, credenciais.serviceRole, { auth: { persistSession: false } });

const SUFIXO = randomUUID().slice(0, 8);
let orgId = "";
let canal = "";
const contatos: string[] = [];
const conversas: string[] = [];

const TELAS = [
  { nome: "1366", width: 1366, height: 768 },
  { nome: "1920", width: 1920, height: 1080 },
] as const;

function evidencia(nome: string): string {
  fs.mkdirSync(EVIDENCIA, { recursive: true });
  return path.join(EVIDENCIA, nome);
}

async function insere(tabela: string, valores: Record<string, unknown>): Promise<string> {
  const { data, error } = await db.from(tabela).insert(valores).select("id").single();
  if (error) throw new Error(`${tabela}: ${error.message}`);
  return (data as { id: string }).id;
}

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.locator("#email").fill(creds.users.agent!.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/app\//);
}

/** Abre a Inbox (aba Todas) com a conversa escolhida e espera o compositor. */
async function abrirInbox(page: Page, conversa: string): Promise<void> {
  await page.goto(`/app/inbox?filter=all&id=${conversa}`);
  await expect(page.getByRole("textbox", { name: "Mensagem" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("message-bubble").first()).toBeVisible({ timeout: 30_000 });
}

async function comFundo(page: Page, fundo: string): Promise<void> {
  await page.addInitScript((f) => window.localStorage.setItem("osys:ambiente", f), fundo);
}

test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  const { data, error } = await db
    .from("user_organizations")
    .select("organization_id")
    .eq("user_id", creds.users.agent!.id)
    .limit(1)
    .single();
  if (error || !data) throw new Error(`org do agent: ${error?.message ?? "sem vínculo"}`);
  orgId = (data as { organization_id: string }).organization_id;
  canal = await insere("channel_sessions", {
    organization_id: orgId,
    waha_session_name: `osys-${SUFIXO}`,
    display_name: `Canal oSystems ${SUFIXO}`,
    status: "WORKING",
    webhook_secret_encrypted: "\\x00",
  });
  for (const nome of ["Ana Vidro", "Bruno Aurora"]) {
    const contato = await insere("contacts", {
      organization_id: orgId,
      name: `${nome} ${SUFIXO}`,
      phone_number: `+5511${randomInt(100000000, 1000000000)}`,
    });
    contatos.push(contato);
    const conversa = await insere("conversations", {
      organization_id: orgId,
      contact_id: contato,
      channel_session_id: canal,
      status: "open",
      last_message_at: new Date().toISOString(),
    });
    conversas.push(conversa);
    const falas: [string, string][] = [
      ["inbound", "Oi! Queria saber o prazo de entrega do pedido."],
      ["outbound", "Olá! O prazo é de 3 dias úteis a partir da confirmação."],
      ["inbound", "Perfeito, obrigado pelo retorno."],
    ];
    for (const [i, [direcao, texto]] of falas.entries()) {
      await insere("messages", {
        organization_id: orgId,
        conversation_id: conversa,
        contact_id: contato,
        channel_session_id: canal,
        direction: direcao,
        type: "text",
        body: texto,
        status: direcao === "inbound" ? "received" : "sent",
        sent_at: new Date(Date.now() - (falas.length - i) * 60_000).toISOString(),
        external_id: `osys-${SUFIXO}-${conversa.slice(0, 6)}-${i}`,
      });
    }
  }
});

test.afterAll(async () => {
  for (const c of conversas) await db.from("messages").delete().eq("conversation_id", c);
  for (const c of conversas) await db.from("conversations").delete().eq("id", c);
  for (const c of contatos) await db.from("contacts").delete().eq("id", c);
  if (canal) await db.from("channel_sessions").delete().eq("id", canal);
});

for (const tela of TELAS) {
  test.describe(`tela ${tela.nome}`, () => {
    test.use({ viewport: { width: tela.width, height: tela.height } });

    for (const fundo of ["quente", "escuro", "aurora"] as const) {
      test(`(1) Inbox em vidro — fundo ${fundo}`, async ({ page }) => {
        await comFundo(page, fundo);
        await login(page);
        await abrirInbox(page, conversas[0]!);
        const html = page.locator("html");
        await expect(html).toHaveAttribute("data-osys-ambiente", fundo);
        await expect(html).toHaveAttribute("data-theme", "dark");
        await expect(page.locator("body")).toHaveClass(
          new RegExp({ quente: "ambient-warm", escuro: "ambient-dark", aurora: "ambient-aurora" }[fundo]),
        );
        await expect(page.locator("[data-osys-inbox]")).toHaveAttribute("data-osys-vidro", "");
        // a leitura do chat (0,80) é mais densa que a fila (0,56)
        const fundoDe = (sel: string) =>
          page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(await fundoDe('[data-coluna="conversa"]')).toContain("0.8");
        expect(await fundoDe('[data-coluna="lista"]')).toContain("0.56");
        await expect(page.getByTestId("osys-seletor-de-ambiente")).toHaveAttribute("data-ambiente", fundo);
        await page.screenshot({ path: evidencia(`1-inbox-${fundo}-${tela.nome}.png`) });
      });
    }

    test("(2) conversa selecionada: item em vidro claro e pílula invertida", async ({ page }) => {
      await comFundo(page, "quente");
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const outra = page.locator(`[data-conversation-id="${conversas[1]}"]`).first();
      await outra.click();
      const atual = page.locator('[data-coluna="lista"] [aria-current="true"]');
      await expect(atual).toHaveCount(1);
      const fundo = await atual.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fundo).toBe("rgba(255, 255, 255, 0.1)");
      await page.screenshot({ path: evidencia(`2-conversa-selecionada-${tela.nome}.png`) });
    });

    test("(3) modo Nota interna: compositor em areia", async ({ page }) => {
      await comFundo(page, "quente");
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const compositor = page.getByTestId("composer");
      await expect(compositor).toHaveAttribute("data-modo", "reply");
      await compositor.getByRole("button", { name: /nota interna/i }).click();
      await expect(compositor).toHaveAttribute("data-modo", "note");
      await expect(page.getByPlaceholder(/nota interna/i)).toBeVisible();
      // a pílula ativa vira areia com texto escuro (o par do tema escuro não passava de 4,5:1)
      await expect
        .poll(() =>
          compositor.getByRole("button", { name: /nota interna/i }).evaluate((el) => getComputedStyle(el).color),
        )
        .toBe("rgb(28, 25, 23)");
      await expect
        .poll(() => compositor.evaluate((el) => getComputedStyle(el).backgroundColor))
        .toBe("rgba(229, 212, 190, 0.1)");
      await page.screenshot({ path: evidencia(`3-nota-interna-${tela.nome}.png`) });
    });

    test("(4) painel de CRM recolhido e aberto pela Command Palette", async ({ page }) => {
      await comFundo(page, "quente");
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const ficha = page.getByTestId("ficha-em-coluna");
      const largura = () => ficha.evaluate((el) => el.getBoundingClientRect().width);
      expect(await largura()).toBeGreaterThan(200);
      await page.screenshot({ path: evidencia(`4-painel-aberto-${tela.nome}.png`) });

      const alternar = async () => {
        await page.keyboard.press("Control+k");
        const busca = page.getByRole("dialog").getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first();
        await busca.fill("Recolher ou abrir o painel");
        await page.getByRole("dialog").getByText("Recolher ou abrir o painel do contato").first().click();
      };
      await alternar();
      await expect.poll(largura).toBeLessThan(60);
      await page.screenshot({ path: evidencia(`4-painel-recolhido-${tela.nome}.png`) });
      await alternar();
      await expect.poll(largura).toBeGreaterThan(200);
    });
  });
}

test("(5) o botão do topo alterna o fundo, e o Padrão desliga o vidro", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await comFundo(page, "aurora");
  await login(page);
  await abrirInbox(page, conversas[0]!);
  const botao = page.getByTestId("osys-seletor-de-ambiente");
  await botao.click(); // aurora -> padrao
  await expect(botao).toHaveAttribute("data-ambiente", "padrao");
  await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
  await expect(page.locator("[data-osys-inbox]")).not.toHaveAttribute("data-osys-vidro", /.*/);
  await page.screenshot({ path: evidencia("5-padrao-sem-vidro-1366.png") });
  await botao.click(); // padrao -> quente
  await expect(page.locator("html")).toHaveAttribute("data-osys-ambiente", "quente");
});
