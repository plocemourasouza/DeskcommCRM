/**
 * oSystems — o layout Obsidian Glassmorphism provado pela tela (Fases 61, 62 e 66).
 *
 * Capturas em `evidence/osystems-layout/`, em 1366×768 e 1920×1080:
 *   0. a MARCA da instalação ("oSystems CRM", sem logo): login e barra lateral
 *      com wordmark em texto + a ARTE do símbolo oSystems (nunca o logo do produto);
 *   1. a Inbox nos 3 fundos (Quente, Escuro, Aurora) com uma conversa aberta,
 *      dentro da janela de vidro (margem 12 px, cantos 22 px, borda hairline);
 *   2. a conversa SELECIONADA na fila (vidro claro + pílula invertida);
 *   3. o modo Nota interna (a ÁREA do compositor em areia, campo e envio também);
 *   4. o painel de CRM recolhido e aberto — pela Command Palette (Ctrl+K);
 *   6. Fase 66: o VIDRO PADRÃO (ninguém escolheu nada), o cartão do contato claro
 *      e escuro, as etiquetas fixas, o menu do arquivo (admin), uma tela fora
 *      da Inbox e os temas claro/escuro do produto (com vidro e no Padrão).
 * e as medidas que sustentam cada captura. Toda captura espera a troca de
 * conversa (cross-fade) e as animações finitas TERMINAREM (achado 5 da F62).
 * O "Padrão" (sem vidro) prova que a escolha individual de desligar continua.
 *
 * Fixtures: canal, contato, duas conversas e mensagens da organização do `agent`,
 * criados no `beforeAll` e apagados no `afterAll` (como em `inbox-varios-anexos`).
 * A marca: `platform_branding.app_name` = "oSystems CRM" no banco de TESTE, e o
 * valor anterior volta no `afterAll` (as specs de marca medem o padrão).
 */
import { randomInt, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { test, expect, type Page } from "./helpers/test";
import { lerCreds, loginComoAdmin } from "./helpers/login-admin";
import { credenciaisSupabaseDeTeste } from "../../scripts/lib/env-de-teste";

interface E2ECreds {
  password: string;
  users: Record<string, { id: string; email: string; role: string }>;
}

const creds = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".e2e-creds.json"), "utf8")) as E2ECreds;
const EVIDENCIA = path.join(process.cwd(), "evidence", "osystems-layout");
const credenciais = credenciaisSupabaseDeTeste();
const db = createClient(credenciais.url, credenciais.serviceRole, { auth: { persistSession: false } });

const MARCA = "oSystems CRM";
const SUFIXO = randomUUID().slice(0, 8);
let orgId = "";
let canal = "";
const contatos: string[] = [];
const conversas: string[] = [];
let nomeAntes: string | null = null;
let tinhaLinhaDeMarca = false;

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

/**
 * Espera a tela ASSENTAR antes de medir ou capturar (achado 5 da F62): nenhuma
 * coluna em troca (`data-osys-trocando`), fontes carregadas e nenhuma animação
 * FINITA rodando (as infinitas — indicador pulsante, spinner — não contam).
 */
async function assentar(page: Page): Promise<void> {
  await expect(page.locator("[data-osys-trocando]")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => {
      const vezes = a.effect?.getComputedTiming().iterations ?? 1;
      return vezes === Infinity || a.playState !== "running";
    }),
  );
  // a transição CSS do cross-fade (180 ms) também é uma animação; folga de 1 quadro
  await page.waitForTimeout(50);
}

/**
 * Abre a Inbox na aba Fila (as conversas da spec são abertas e sem atendente) com
 * a conversa escolhida e espera o compositor. "Todas" não é aba do papel `agent`:
 * com `filter=all` nenhuma aba ficava ativa na captura (achado 2 da F62).
 */
async function abrirInbox(page: Page, conversa: string): Promise<void> {
  await page.goto(`/app/inbox?filter=queue&id=${conversa}`);
  await expect(page.getByRole("textbox", { name: "Mensagem" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("message-bubble").first()).toBeVisible({ timeout: 30_000 });
  await assentar(page);
}

async function comFundo(page: Page, fundo: string): Promise<void> {
  await page.addInitScript((f) => window.localStorage.setItem("osys:ambiente", f), fundo);
}

/** O tema do PRODUTO (claro/escuro), como o seletor do produto grava. */
async function comTema(page: Page, tema: "light" | "dark"): Promise<void> {
  // só na 1ª carga: o script de init roda de novo a cada reload e desfaria a troca feita no meio do teste
  await page.addInitScript((t) => {
    if (!window.localStorage.getItem("deskcomm-theme")) window.localStorage.setItem("deskcomm-theme", t);
  }, tema);
}

/** Contraste WCAG entre uma cor CSS `rgb(...)` e um fundo [r,g,b]. */
function contraste(cor: string, fundo: [number, number, number]): number {
  const [r, g, b] = (cor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number) as [number, number, number];
  const lum = ([x, y, z]: number[]) => {
    const c = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * c(x!) + 0.7152 * c(y!) + 0.0722 * c(z!);
  };
  const [a1, a2] = [lum([r, g, b]), lum(fundo)].sort((m, n) => n - m) as [number, number];
  return (a1 + 0.05) / (a2 + 0.05);
}
// O ponto mais claro que a leitura do chat alcança no fundo Quente. Fase 66: a
// leitura é só a camada 0,80 (sem a casca embaixo) sobre o pior ponto, com folga.
const LEITURA_PIOR: [number, number, number] = [40, 36, 36];

/** Nenhuma aba da fila cortada no INÍCIO da faixa (o "omático" da revisão). */
async function nenhumaAbaCortadaNoInicio(page: Page): Promise<void> {
  const cortadas = await page.locator('[data-coluna="lista"] [role="tablist"]').first().evaluate((lista) => {
    const l = lista.getBoundingClientRect();
    const inicio = l.left + 18; // depois do degradê
    return [...lista.querySelectorAll('[role="tab"]')]
      .map((el) => el.getBoundingClientRect())
      .filter((a) => a.width > 0 && a.left < inicio - 1 && a.right > inicio + 1).length;
  });
  expect(cortadas, "nenhuma aba pela metade no começo da faixa").toBe(0);
}

test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  const { data: linha } = await db.from("platform_branding").select("id, app_name").eq("id", 1).maybeSingle();
  tinhaLinhaDeMarca = Boolean(linha);
  nomeAntes = (linha as { app_name: string | null } | null)?.app_name ?? null;
  const { error: erroMarca } = await db.from("platform_branding").upsert({ id: 1, app_name: MARCA });
  if (erroMarca) throw new Error(`platform_branding: ${erroMarca.message}`);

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
  if (tinhaLinhaDeMarca) await db.from("platform_branding").update({ app_name: nomeAntes }).eq("id", 1);
  else await db.from("platform_branding").delete().eq("id", 1);
});

test("(0) marca da instalação sem logo: login, aba, PWA e barra com o nome e a arte do símbolo", async ({ page }) => {
  // A marca do servidor é lida com memo de ~30 s: espera o manifest refletir o nome.
  test.setTimeout(150_000);
  await expect
    .poll(
      async () => {
        const r = await page.request.get("/manifest.webmanifest");
        return ((await r.json()) as { name?: string }).name;
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(MARCA);

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await expect(page).toHaveTitle(new RegExp(MARCA));
  await expect(page.getByText(MARCA).first()).toBeVisible();
  await page.screenshot({ path: evidencia("0-marca-login-1366.png") });

  await page.locator("#email").fill(creds.users.agent!.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/app\//);
  await expect(page).toHaveTitle(new RegExp(MARCA));
  const barra = page.locator('[data-casca="menu"]');
  await expect(barra.locator("[data-osys-wordmark]")).toHaveText(MARCA);
  // Fase 66: a arte vetorial oSystems no ladrilho de vidro cobalto (decorativa)
  const simbolo = barra.locator("[data-osys-simbolo][data-osys-arte]").first();
  await expect(simbolo.locator("svg[aria-hidden=true]")).toHaveCount(1);
  // nem o logotipo/símbolo do produto (svg com nome), nem <img> de logo
  await expect(barra.locator("svg[role=img]")).toHaveCount(0);
  await expect(barra.locator("img[data-logo]")).toHaveCount(0);

  // com o vidro (agora o padrão) o wordmark fica branco gelo
  await abrirInbox(page, conversas[0]!);
  await expect(barra.locator("[data-osys-wordmark]")).toHaveCSS("color", "rgb(244, 246, 251)");
  await page.screenshot({ path: evidencia("0-marca-barra-1366.png") });
});

for (const tela of TELAS) {
  test.describe(`tela ${tela.nome}`, () => {
    test.use({ viewport: { width: tela.width, height: tela.height } });

    test("(6a) sem escolha nenhuma o vidro vem LIGADO (Quente) — o padrão para todos", async ({ page }) => {
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const html = page.locator("html");
      await expect(html).toHaveAttribute("data-osys-ambiente-padrao", "quente");
      await expect(html).toHaveAttribute("data-osys-ambiente", "quente");
      await expect(html).toHaveAttribute("data-theme", "dark");
      await expect(page.locator("body")).toHaveClass(/ambient-warm/);
      await expect(page.getByTestId("osys-seletor-de-ambiente")).toHaveAttribute("data-ambiente", "quente");
      expect(await page.evaluate(() => window.localStorage.getItem("osys:ambiente"))).toBeNull();
      // fundo quente VISÍVEL: a janela é só moldura e a leitura do chat é uma camada só
      const fundoDe = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await fundoDe('[data-casca="raiz"]')).toBe("rgba(0, 0, 0, 0)");
      expect(await fundoDe('[data-coluna="conversa"]')).toBe("rgba(13, 13, 17, 0.8)");
      await nenhumaAbaCortadaNoInicio(page);
      await page.screenshot({ path: evidencia(`6-vidro-padrao-${tela.nome}.png`) });
    });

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
        // a leitura do chat (0,80) é mais densa que a fila (painel 0,56 sobre a casca 0,74)
        const camadas = (sel: string) =>
          page.locator(sel).first().evaluate((el) => {
            const s = getComputedStyle(el);
            return `${s.backgroundImage} | ${s.backgroundColor}`;
          });
        expect(await camadas('[data-coluna="conversa"]')).toContain("0.8");
        const lista = await camadas('[data-coluna="lista"]');
        expect(lista).toContain("0.56");
        expect(lista).toContain("0.74");
        await expect(page.getByTestId("osys-seletor-de-ambiente")).toHaveAttribute("data-ambiente", fundo);

        // a janela de vidro: margem 12 px sobre o fundo, cantos 22 px, borda hairline
        const raiz = page.locator('[data-casca="raiz"]');
        await expect(raiz).toHaveCSS("border-top-left-radius", "22px");
        await expect(raiz).toHaveCSS("margin-left", "12px");
        await expect(raiz).toHaveCSS("border-top-color", "rgba(255, 255, 255, 0.08)");
        const caixa = await raiz.boundingBox();
        expect(caixa!.x).toBe(12);
        expect(caixa!.y).toBe(12);
        expect(Math.round(caixa!.height)).toBe(tela.height - 24);
        // o compositor inteiro cabe na janela (nada cortado embaixo)
        const comp = await page.getByTestId("composer").boundingBox();
        expect(comp!.y + comp!.height).toBeLessThanOrEqual(tela.height - 12);
        if (fundo !== "escuro") {
          expect(await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
            "radial-gradient",
          );
        }

        // fila: a busca na largura da coluna, abas numa linha só
        const busca = page.getByRole("textbox", { name: "Buscar conversas" });
        expect((await busca.boundingBox())!.width).toBeGreaterThan(200);
        const topos = await page
          .locator('[data-coluna="lista"] [role="tablist"] [role="tab"]:visible')
          .evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))]);
        expect(topos).toHaveLength(1);
        // a aba ativa é a pílula clara e está INTEIRA dentro da faixa visível
        const ativa = page.locator('[data-coluna="lista"] [role="tab"][data-state="active"]');
        await expect(ativa).toHaveCount(1);
        await expect(ativa).toHaveCSS("background-color", "rgba(255, 255, 255, 0.14)");
        const dentro = await ativa.evaluate((el) => {
          const a = el.getBoundingClientRect();
          const l = el.closest('[role="tablist"]')!.getBoundingClientRect();
          return a.left >= l.left - 1 && a.right <= l.right + 1;
        });
        expect(dentro).toBe(true);
        await nenhumaAbaCortadaNoInicio(page);

        // cabeçalho do chat no estado final: nome opaco, sem desfoque e legível (AA)
        const nome = page.locator('[data-coluna="conversa"] h2').first();
        const estado = await nome.evaluate((el) => {
          let opacidade = 1;
          let filtro = "none";
          for (let n: Element | null = el; n; n = n.parentElement) {
            const s = getComputedStyle(n);
            opacidade *= Number(s.opacity);
            if (s.filter !== "none") filtro = s.filter;
          }
          return { opacidade, filtro, cor: getComputedStyle(el).color };
        });
        expect(estado.opacidade).toBe(1);
        expect(estado.filtro).toBe("none");
        expect(contraste(estado.cor, LEITURA_PIOR)).toBeGreaterThanOrEqual(4.5);
        await expect(page.locator('[data-coluna="conversa"] [data-osys-status="aberta"]').first()).toHaveCSS(
          "color",
          "rgb(199, 217, 196)",
        );
        await page.screenshot({ path: evidencia(`1-inbox-${fundo}-${tela.nome}.png`) });
      });
    }

    test("(2) conversa selecionada: item em vidro claro e pílula invertida", async ({ page }) => {
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const outra = page.locator(`[data-conversation-id="${conversas[1]}"]`).first();
      await outra.click();
      await assentar(page);
      const atual = page.locator('[data-coluna="lista"] [aria-current="true"]');
      await expect(atual).toHaveCount(1);
      const fundo = await atual.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fundo).toBe("rgba(255, 255, 255, 0.1)");
      // a pílula do canal (cor por style inline) inverte para branco com texto escuro
      const pilula = atual.locator(".rounded-full.border").filter({ hasText: /Canal oSystems/ }).first();
      await expect(pilula).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(pilula).toHaveCSS("color", "rgb(9, 9, 11)");
      await page.screenshot({ path: evidencia(`2-conversa-selecionada-${tela.nome}.png`) });
    });

    test("(3) modo Nota interna: a área do compositor em areia", async ({ page }) => {
      await login(page);
      await abrirInbox(page, conversas[0]!);
      const compositor = page.getByTestId("composer");
      await expect(compositor).toHaveAttribute("data-modo", "reply");
      await compositor.getByRole("button", { name: /nota interna/i }).click();
      await expect(compositor).toHaveAttribute("data-modo", "note");
      const campo = page.getByPlaceholder(/nota interna/i);
      await expect(campo).toBeVisible();
      // a pílula ativa vira areia com texto escuro (o par do tema escuro não passava de 4,5:1)
      await expect
        .poll(() =>
          compositor.getByRole("button", { name: /nota interna/i }).evaluate((el) => getComputedStyle(el).color),
        )
        .toBe("rgb(28, 25, 23)");
      await expect
        .poll(() => compositor.evaluate((el) => getComputedStyle(el).backgroundColor))
        .toBe("rgba(229, 212, 190, 0.1)");
      // o campo e o envio também mudam (não só a pílula)
      await expect.poll(() => campo.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(
        "rgba(229, 212, 190, 0.45)",
      );
      await expect.poll(() => campo.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
        "rgba(229, 212, 190, 0.06)",
      );
      await campo.fill("Combinado com o time: retorno amanhã.");
      await expect(compositor.getByRole("button", { name: "Enviar" })).toHaveCSS(
        "background-color",
        "rgb(229, 212, 190)",
      );
      await assentar(page);
      await page.screenshot({ path: evidencia(`3-nota-interna-${tela.nome}.png`) });
      await campo.fill("");
    });

    test("(4) painel de CRM recolhido e aberto pela Command Palette", async ({ page }) => {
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
      await assentar(page);
      await page.screenshot({ path: evidencia(`4-painel-recolhido-${tela.nome}.png`) });
      await alternar();
      await expect.poll(largura).toBeGreaterThan(200);
    });

    test("(6b) cartão do contato claro e escuro + etiquetas fixas", async ({ page }) => {
      await login(page);
      await abrirInbox(page, conversas[1]!);
      const cartao = page.locator('[data-testid="inbox-contato"] > [class*="rounded"]').first();
      await expect(cartao).toHaveCSS("background-color", "rgba(248, 248, 250, 0.93)");
      // as oito etiquetas do arquivo estão SEMPRE à mão: pela sugestão do produto (quando a
      // organização já as usa) ou pela linha fixa — e nunca as duas vezes
      const tagsDaConversa = page.getByTestId("inbox-tags");
      await tagsDaConversa.scrollIntoViewIfNeeded();
      for (const tag of ["devolução", "dúvida", "elogio", "orçamento", "pós-venda", "reclamação", "troca", "urgente"]) {
        const doProduto = tagsDaConversa.getByRole("button", { name: `+ ${tag}`, exact: true });
        const fixa = tagsDaConversa.getByRole("button", { name: `Sugestão rápida: ${tag}`, exact: true });
        await expect.poll(async () => (await doProduto.count()) + (await fixa.count()), { message: tag }).toBe(1);
      }
      await assentar(page);
      await page.screenshot({ path: evidencia(`6-cartao-claro-${tela.nome}.png`) });

      const alternar = page.getByTestId("osys-tom-do-cartao");
      await alternar.click();
      await expect(alternar).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-osys-cartao", "escuro");
      await expect(cartao).toHaveCSS("background-color", "rgba(255, 255, 255, 0.1)");
      await assentar(page);
      await page.screenshot({ path: evidencia(`6-cartao-escuro-${tela.nome}.png`) });
      // a escolha fica no navegador
      await page.reload();
      await expect(page.getByTestId("osys-tom-do-cartao")).toHaveAttribute("aria-pressed", "true");
      await page.getByTestId("osys-tom-do-cartao").click();
      await expect(page.locator("html")).not.toHaveAttribute("data-osys-cartao", /.+/);

      // a sugestão aplica a etiqueta (some da lista e vira chip da conversa)
      if (tela.nome === "1920") {
        const urgente = page
          .getByTestId("inbox-tags")
          .getByRole("button", { name: /^(\+ urgente|Sugestão rápida: urgente)$/ });
        await urgente.first().click();
        await expect(page.getByRole("button", { name: "Remover tag urgente" })).toBeVisible();
        await expect(urgente).toHaveCount(0);
      }
    });

    test("(6c) vidro fora da Inbox: Contatos na janela de vidro", async ({ page }) => {
      await login(page);
      await page.goto("/app/contacts");
      await expect(page.locator("html")).toHaveAttribute("data-osys-ambiente", "quente");
      await expect(page.locator("[data-osys-inbox]")).toHaveCount(0);
      const raiz = page.locator('[data-casca="raiz"]');
      await expect(raiz).toHaveCSS("margin-left", "12px");
      await expect(raiz).toHaveCSS("border-top-left-radius", "22px");
      const main = page.locator('[data-casca="conteudo"] > main');
      // fora da Inbox o <main> mantém o respiro e a rolagem do produto, com o vidro de leitura
      await expect(main).not.toHaveCSS("padding-left", "0px");
      expect(await main.evaluate((el) => getComputedStyle(el).overflowY)).toBe("auto");
      expect(await main.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("linear-gradient");
      await expect(page.getByTestId("osys-seletor-de-ambiente")).toBeVisible();
      await page.waitForLoadState("networkidle").catch(() => undefined);
      await assentar(page);
      await page.screenshot({ path: evidencia(`6-fora-da-inbox-contatos-${tela.nome}.png`) });
    });

    test("(6d) temas do produto: claro com vidro, e o Padrão no claro e no escuro", async ({ page }) => {
      await comTema(page, "light");
      await login(page);
      await abrirInbox(page, conversas[0]!);
      // o vidro é escuro: com o tema claro escolhido no produto, a casca vira escura enquanto houver vidro
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.screenshot({ path: evidencia(`6-tema-claro-com-vidro-${tela.nome}.png`) });
      // desligar (Padrão) devolve o tema claro da pessoa
      await page.getByTestId("osys-seletor-de-ambiente").click(); // quente -> escuro
      await page.getByTestId("osys-seletor-de-ambiente").click(); // escuro -> aurora
      await page.getByTestId("osys-seletor-de-ambiente").click(); // aurora -> padrao
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
      await assentar(page);
      await page.screenshot({ path: evidencia(`6-padrao-tema-claro-${tela.nome}.png`) });
      await page.evaluate(() => window.localStorage.setItem("deskcomm-theme", "dark"));
      await page.reload();
      await expect(page.getByRole("textbox", { name: "Mensagem" })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
      await assentar(page);
      await page.screenshot({ path: evidencia(`6-padrao-tema-escuro-${tela.nome}.png`) });
    });

    test("(6e) menu do arquivo (admin) com o vidro", async ({ page }) => {
      await loginComoAdmin(page, lerCreds());
      await page.goto("/app/inbox");
      await expect(page.locator("html")).toHaveAttribute("data-osys-ambiente", "quente");
      const nav = page.getByRole("navigation", { name: "Navegação principal" });
      await expect(nav.getByRole("heading")).toHaveText(["Atendimento", "CRM", "Agente de IA", "Canais", "Análise"]);
      await expect(nav.locator(".nav-grupo-canais a")).toHaveText(["Conexões", "Webhooks"]);
      await expect(nav.locator(".nav-grupo-ia a")).toHaveText(["Agentes", "Follow-ups", "Casos", "Ver tudo em IA"]);
      await assentar(page);
      await page.locator('[data-casca="menu"]').screenshot({ path: evidencia(`6-menu-${tela.nome}.png`) });
    });
  });
}

test("(5) o botão do topo alterna o fundo, e o Padrão desliga o vidro (escolha que fica)", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await comFundo(page, "aurora");
  await login(page);
  await abrirInbox(page, conversas[0]!);
  const botao = page.getByTestId("osys-seletor-de-ambiente");
  await botao.click(); // aurora -> padrao
  await expect(botao).toHaveAttribute("data-ambiente", "padrao");
  await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
  await expect(page.locator("[data-osys-inbox]")).not.toHaveAttribute("data-osys-vidro", /.*/);
  // sem vidro, a casca volta ao desenho de sempre (sem moldura)
  await expect(page.locator('[data-casca="raiz"]')).toHaveCSS("margin-left", "0px");
  await assentar(page);
  await page.screenshot({ path: evidencia("5-padrao-sem-vidro-1366.png") });
  await botao.click(); // padrao -> quente
  await expect(page.locator("html")).toHaveAttribute("data-osys-ambiente", "quente");
});

test("(5b) quem desligou (Padrão) continua desligado depois de recarregar e em outra tela", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await login(page);
  await abrirInbox(page, conversas[0]!);
  await expect(page.locator("html")).toHaveAttribute("data-osys-ambiente", "quente");
  await page.keyboard.press("Control+k");
  const busca = page.getByRole("dialog").getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first();
  await busca.fill("Fundo ambiente: Padrão");
  await page.getByRole("dialog").getByText("Fundo ambiente: Padrão").first().click();
  await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
  expect(await page.evaluate(() => window.localStorage.getItem("osys:ambiente"))).toBe("padrao");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Mensagem" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("osys-seletor-de-ambiente")).toHaveAttribute("data-ambiente", "padrao");
  await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
  await page.goto("/app/contacts");
  await expect(page.getByTestId("osys-seletor-de-ambiente")).toHaveAttribute("data-ambiente", "padrao");
  await expect(page.locator("html")).not.toHaveAttribute("data-osys-ambiente", /.+/);
});
