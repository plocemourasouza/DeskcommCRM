/**
 * oSystems — SITE: formulário (API) e chat no site, ponta a ponta, no ambiente ISOLADO.
 *
 * ═══ Fora do CI (como `aviso-de-caso-chega-no-whatsapp.spec.ts`) ═══
 * Precisa de três coisas que a suíte padrão não sobe, e a falta é COBRADA, não pulada:
 *  - `OSYS_SITE_ORIGENS=http://localhost:4321` e `OSYS_SITE_TIPO_DE_AGENDA=<slug>` no `.env.e2e`
 *    (o servidor sob teste lê os dois);
 *  - `OSYS_E2E_SMTP_HOST` = endereço do mailpit do Supabase local (porta SMTP 1025);
 *  - a porta do `WAHA_API_BASE_URL` livre: esta spec sobe ali um RECEPTOR HTTP de verdade.
 * O módulo do chat (`MODULO_CANAL_WEBCHAT`) e a conexão do chat são criados pela própria spec.
 *
 * Roteiro: (1) horário impossível -> `horario_indisponivel` + 3 sugestões reais; (2) a 1ª
 * sugestão -> `agendado`, compromisso na agenda, negócio no funil, nota interna na conversa,
 * e-mail no mailpit e WhatsApp no receptor; (3) o mesmo envio de novo (mesma Idempotency-Key)
 * -> replay, nada duplicado; (4) o chat embutido numa página em localhost:4321 -> a mensagem
 * cai na Inbox (conversa `webchat`) e o despacho do agente é pedido.
 */
import { createServer, type Server } from "node:http";
import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";

import type { APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { expect, test } from "./helpers/test";
import { carregarEnvLocal } from "../../scripts/lib/env-de-teste";

test.describe.configure({ mode: "serial" });

const env = carregarEnvLocal();
const creds = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".e2e-creds.json"), "utf8")) as { org_id: string };
const ORG = creds.org_id;
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const BASE = `http://localhost:${process.env.E2E_PORT ?? env.E2E_PORT ?? "3107"}`;
const SITE = "http://localhost:4321";
const MAILPIT = process.env.MAILPIT_URL ?? env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const EVIDENCIA = path.join(process.cwd(), "evidence", "osystems-site");
const sufixo = Date.now().toString(36);
const EMAIL = `e2e-site-${sufixo}@osystems.test`;
const TELEFONE_LOCAL = `(31) 9${String(Date.now()).slice(-8, -4)}-${String(Date.now()).slice(-4)}`;

const recebidos: Array<{ caminho: string; corpo: Record<string, unknown> }> = [];
let receptor: Server | null = null;
let site: Server | null = null;
let fonteId: string | null = null;
let chave = "";
let chaveDoChat = "";

function exigir(nome: string, valor: string | undefined): string {
  expect(valor, `${nome} ausente — ver o cabeçalho desta spec`).toBeTruthy();
  return valor!;
}

test.beforeAll(async () => {
  fs.mkdirSync(EVIDENCIA, { recursive: true });
  exigir("OSYS_SITE_ORIGENS no .env.e2e", env.OSYS_SITE_ORIGENS);
  exigir("OSYS_SITE_TIPO_DE_AGENDA no .env.e2e", env.OSYS_SITE_TIPO_DE_AGENDA);
  const smtp = exigir("OSYS_E2E_SMTP_HOST", process.env.OSYS_E2E_SMTP_HOST);

  // Receptor no lugar do WhatsApp (mesmo desenho de aviso-de-caso-chega-no-whatsapp.spec.ts).
  const porta = Number(new URL(env.WAHA_API_BASE_URL!).port);
  receptor = createServer((req, res) => {
    let bruto = "";
    req.on("data", (p) => (bruto += p));
    req.on("end", () => {
      let corpo: Record<string, unknown> = {};
      try {
        corpo = JSON.parse(bruto || "{}") as Record<string, unknown>;
      } catch {
        corpo = {};
      }
      recebidos.push({ caminho: req.url ?? "", corpo });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: `receptor-${recebidos.length}`, _data: {} }));
    });
  });
  await new Promise<void>((ok, erro) => {
    receptor!.once("error", erro);
    receptor!.listen(porta, "127.0.0.1", ok);
  });

  // A página do site: localhost:4321. `/` = página mínima com o chat; `/astro/` = o build de um
  // projeto Astro com os componentes do site (`OSYS_E2E_ASTRO_DIST`, opcional).
  const dist = process.env.OSYS_E2E_ASTRO_DIST;
  site = createServer((req, res) => {
    const caminho = (req.url ?? "/").split("?")[0]!;
    if (dist && (caminho === "/astro/" || caminho.startsWith("/_astro/"))) {
      const alvo = path.join(dist, caminho === "/astro/" ? "index.html" : caminho);
      if (!alvo.startsWith(dist) || !fs.existsSync(alvo)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const tipo = alvo.endsWith(".js") ? "text/javascript" : alvo.endsWith(".css") ? "text/css" : "text/html; charset=utf-8";
      res.writeHead(200, { "content-type": tipo });
      res.end(fs.readFileSync(alvo));
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(
      `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Site oSystems (e2e)</title></head>` +
        `<body><h1>Contato</h1><div id="webchat-aqui" style="width:380px;height:560px"></div>` +
        `<script src="${BASE}/webchat.js?k=${chaveDoChat}&f=embutido" data-webchat-alvo="#webchat-aqui" async></script>` +
        `</body></html>`,
    );
  });
  await new Promise<void>((ok, erro) => {
    site!.once("error", erro);
    site!.listen(4321, "127.0.0.1", ok);
  });

  // E-mail da instalação -> mailpit do Supabase local.
  const { error: erroSmtp } = await admin.from("platform_smtp_settings").upsert({
    id: 1,
    smtp_host: smtp,
    smtp_port: 1025,
    smtp_security: "none",
    from_email: "crm@osystems.test",
    from_name: "oSystems CRM",
  });
  expect(erroSmtp?.message ?? null).toBeNull();

  // A fonte de captação do site (a chave é o path_token).
  const { data: etapa } = await admin
    .from("crm_stages")
    .select("id, pipeline_id")
    .eq("organization_id", ORG)
    .order("position", { ascending: true })
    .limit(1)
    .single();
  // A chave pode vir de fora: o build do Astro (`OSYS_E2E_ASTRO_DIST`) leva a mesma chave no HTML.
  chave = process.env.OSYS_E2E_ASTRO_CHAVE ?? `site-e2e-${randomUUID()}`;
  const { data: fonte, error: erroFonte } = await admin
    .from("webhook_sources")
    .insert({
      organization_id: ORG,
      name: "Site oSystems (e2e)",
      path_token: chave,
      default_pipeline_id: etapa!.pipeline_id,
      default_stage_id: etapa!.id,
      is_active: true,
      // A mesma pessoa que reenvia (horário ocupado -> escolhe a sugestão) continua no MESMO card.
      reuse_open_lead_on_capture: true,
    })
    .select("id")
    .single();
  expect(erroFonte?.message ?? null).toBeNull();
  fonteId = fonte!.id as string;

  // Chat no site: a conexão (o módulo foi ligado pelo roteiro antes do servidor subir).
  const { data: conexao } = await admin
    .from("channel_sessions")
    .select("id, webchat_public_key")
    .eq("organization_id", ORG)
    .eq("provider", "webchat")
    .is("archived_at", null)
    .maybeSingle();
  chaveDoChat = (conexao?.webchat_public_key as string | undefined) ?? "";
});

test.afterAll(async () => {
  if (receptor) await new Promise<void>((r) => receptor!.close(() => r()));
  if (site) await new Promise<void>((r) => site!.close(() => r()));
  await admin.from("platform_smtp_settings").delete().eq("id", 1);
  if (fonteId) await admin.from("webhook_sources").update({ is_active: false }).eq("id", fonteId);
});

async function enviar(
  request: APIRequestContext,
  corpo: Record<string, unknown>,
  idem: string,
) {
  return request.post(`${BASE}/api/v1/webhooks/site/formulario`, {
    headers: { origin: SITE, "x-osys-chave": chave, "idempotency-key": idem, "content-type": "application/json" },
    data: corpo,
  });
}

const BASE_DO_FORM = () => ({
  nome: "Paulo Teste E2E",
  empresa: "Empresa E2E",
  telefone: TELEFONE_LOCAL,
  email: EMAIL,
  descricao: "Quero automatizar o atendimento do escritório (teste e2e).",
  consentimento: true,
  origem: "site-osystems/contato (e2e)",
});

let sugestao: { inicio: string; quando: string } | null = null;
let protocolo = "";

test("horário impossível -> horario_indisponivel com 3 sugestões reais da agenda", async ({ request }) => {
  const preflight = await request.fetch(`${BASE}/api/v1/webhooks/site/formulario`, {
    method: "OPTIONS",
    headers: { origin: SITE, "access-control-request-method": "POST" },
  });
  expect(preflight.status()).toBe(204);
  expect(preflight.headers()["access-control-allow-origin"]).toBe(SITE);

  const amanha = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  const r = await enviar(request, { ...BASE_DO_FORM(), data_hora: `${amanha}T03:17` }, `e2e-${sufixo}-a`);
  expect(r.status(), await r.text()).toBe(201);
  const { data } = (await r.json()) as { data: Record<string, unknown> };
  fs.writeFileSync(path.join(EVIDENCIA, "1-indisponivel.json"), JSON.stringify(data, null, 2));
  expect(data.status).toBe("horario_indisponivel");
  const sugestoes = data.sugestoes as Array<{ inicio: string; quando: string }>;
  expect(sugestoes.length).toBe(3);
  sugestao = sugestoes[0]!;
});

test("a sugestão -> agendado: agenda, funil, nota interna, e-mail e WhatsApp", async ({ request }) => {
  expect(sugestao).not.toBeNull();
  const idem = `e2e-${sufixo}-b`;
  const corpo = { ...BASE_DO_FORM(), data_hora: sugestao!.inicio };
  const r = await enviar(request, corpo, idem);
  expect(r.status(), await r.text()).toBe(201);
  const { data } = (await r.json()) as { data: Record<string, unknown> };
  fs.writeFileSync(path.join(EVIDENCIA, "2-agendado.json"), JSON.stringify(data, null, 2));
  expect(["agendado", "pendente"]).toContain(data.status);
  protocolo = data.protocolo as string;
  expect(protocolo).toMatch(/^OSY-\d{8}-[0-9A-F]{8}$/);
  const horario = data.horario_confirmado as { inicio: string };
  expect(new Date(horario.inicio).getTime()).toBe(new Date(sugestao!.inicio).getTime());
  expect(data.avisos).toEqual({ email: "enviado", whatsapp: "enviado" });

  // Contato + negócio + compromisso.
  const { data: contato } = await admin
    .from("contacts")
    .select("id, phone_number")
    .eq("organization_id", ORG)
    .eq("email_normalized", EMAIL)
    .single();
  expect(contato!.phone_number).toMatch(/^\+5531\d{9}$/);
  const { count: negocios } = await admin
    .from("crm_leads")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ORG)
    .eq("contact_id", contato!.id);
  expect(negocios).toBe(1);
  const { data: compromissos } = await admin
    .from("calendar_appointments")
    .select("id, starts_at, status")
    .eq("organization_id", ORG)
    .eq("contact_id", contato!.id);
  expect(compromissos!.length).toBe(1);
  expect(new Date(compromissos![0]!.starts_at as string).getTime()).toBe(new Date(sugestao!.inicio).getTime());

  // Nota interna na conversa do contato.
  const { data: conversa } = await admin
    .from("conversations")
    .select("id")
    .eq("organization_id", ORG)
    .eq("contact_id", contato!.id)
    .limit(1)
    .single();
  const { data: notas } = await admin
    .from("conversation_notes")
    .select("body, created_by_name")
    .eq("conversation_id", conversa!.id);
  expect(notas!.some((n) => String(n.body).includes(protocolo) && n.created_by_name === "Formulário do site")).toBe(true);

  // E-mail no mailpit e WhatsApp no receptor.
  let assunto = "";
  for (let i = 0; i < 40 && !assunto; i += 1) {
    const busca = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${EMAIL}`)}`);
    const achados = ((await busca.json()) as { messages?: Array<{ Subject: string }> }).messages ?? [];
    assunto = achados.find((m) => m.Subject.includes(protocolo))?.Subject ?? "";
    if (!assunto) await new Promise((ok) => setTimeout(ok, 500));
  }
  expect(assunto).toContain(protocolo);
  const zap = recebidos.find((x) => JSON.stringify(x.corpo).includes(protocolo));
  expect(zap, `o receptor recebeu ${recebidos.length} chamada(s), nenhuma com o protocolo`).toBeTruthy();
  fs.writeFileSync(
    path.join(EVIDENCIA, "3-efeitos.json"),
    JSON.stringify({ assunto_do_email: assunto, whatsapp_caminho: zap!.caminho, notas: notas!.length }, null, 2),
  );
});

test("o mesmo envio de novo (mesma Idempotency-Key) -> replay, nada duplicado", async ({ request }) => {
  const antes = recebidos.length;
  const r = await enviar(request, { ...BASE_DO_FORM(), data_hora: sugestao!.inicio }, `e2e-${sufixo}-b`);
  expect(r.status()).toBe(201);
  expect(r.headers()["idempotent-replayed"]).toBe("true");
  expect(((await r.json()) as { data: { protocolo: string } }).data.protocolo).toBe(protocolo);
  const { data: contato } = await admin
    .from("contacts")
    .select("id")
    .eq("organization_id", ORG)
    .eq("email_normalized", EMAIL)
    .single();
  const { count } = await admin
    .from("calendar_appointments")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ORG)
    .eq("contact_id", contato!.id);
  expect(count).toBe(1);
  expect(recebidos.length).toBe(antes);
});

test("CORS: origem fora da lista é recusada; sem chave é 401", async ({ request }) => {
  const fora = await request.post(`${BASE}/api/v1/webhooks/site/formulario`, {
    headers: { origin: "https://intruso.example", "x-osys-chave": chave },
    data: BASE_DO_FORM(),
  });
  expect(fora.status()).toBe(403);
  const semChave = await request.post(`${BASE}/api/v1/webhooks/site/formulario`, {
    headers: { origin: SITE },
    data: BASE_DO_FORM(),
  });
  expect(semChave.status()).toBe(401);
});

test("chat no site embutido em localhost:4321 -> mensagem na Inbox e despacho do agente", async ({ page }) => {
  expect(chaveDoChat, "conexão do chat não criada pelo roteiro (z63)").toMatch(/^wck_/);
  await page.goto(`${SITE}/`);
  const janela = page.frameLocator("#webchat-aqui iframe");
  const texto = `Oi, quero saber do oSystems (e2e ${sufixo})`;
  // O aviso LGPD vem antes da primeira mensagem: a pessoa aceita e só então escreve.
  await janela.getByRole("button", { name: "Aceitar e continuar" }).click();
  // Coleta da conexão (padrão: nome/telefone/e-mail opcionais): o visitante dá só o nome.
  await janela.getByLabel("Seu nome").fill("Visitante E2E");
  await janela.getByRole("button", { name: "Continuar" }).click();
  await janela.locator("#webchat-texto").fill(texto);
  await janela.locator("#webchat-enviar").click();
  await page.screenshot({ path: path.join(EVIDENCIA, "4-chat-no-site.png"), fullPage: true });

  let mensagem: { id: string; conversation_id: string } | null = null;
  for (let i = 0; i < 40 && !mensagem; i += 1) {
    const { data } = await admin
      .from("messages")
      .select("id, conversation_id")
      .eq("organization_id", ORG)
      .eq("body", texto)
      .maybeSingle();
    mensagem = (data as { id: string; conversation_id: string } | null) ?? null;
    if (!mensagem) await page.waitForTimeout(500);
  }
  expect(mensagem, "a mensagem do chat não chegou em messages").not.toBeNull();
  const { data: conversa } = await admin
    .from("conversations")
    .select("channel")
    .eq("id", mensagem!.conversation_id)
    .single();
  expect(conversa!.channel).toBe("webchat");
  let despacho = 0;
  for (let i = 0; i < 20 && despacho === 0; i += 1) {
    const { count } = await admin
      .from("event_log")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ORG)
      .eq("event_type", "ai_agent.dispatch_requested")
      // `pos-entrada.ts` emite o despacho com a MENSAGEM como entidade (o mesmo caminho do WhatsApp).
      .eq("entity_id", mensagem!.id);
    despacho = count ?? 0;
    if (!despacho) await page.waitForTimeout(500);
  }
  fs.writeFileSync(path.join(EVIDENCIA, "5-chat.json"), JSON.stringify({ canal: conversa!.channel, despacho_do_agente: despacho }, null, 2));
  expect(despacho, "o despacho do agente não foi pedido para a conversa do chat").toBeGreaterThan(0);
});

test("componente Astro <FormularioContato>: validação no cliente, envio e protocolo na tela", async ({ page }) => {
  test.skip(!process.env.OSYS_E2E_ASTRO_DIST, "sem OSYS_E2E_ASTRO_DIST: o build Astro do componente não foi passado");
  // URL absoluta de propósito: `/astro/` é do servidor estático do site (SITE), não do App Router;
  // a cerca `e2e-navega-para-rota-que-existe` trata URL absoluta como outro servidor.
  await page.goto("http://localhost:4321/astro/");
  const form = page.locator("form[data-osys-form]");
  await form.getByLabel("Nome").fill("Visitante Astro E2E");
  await form.getByLabel("Telefone (WhatsApp)").fill("31 9876");
  await form.getByLabel("E-mail").fill(`e2e-astro-${sufixo}@osystems.test`);
  await form.getByLabel("Como podemos ajudar?").fill("Quero uma demonstração do CRM (e2e Astro).");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Enviar" }).click();
  // Validação no cliente: telefone incompleto não sai do navegador.
  await expect(form.locator("[data-osys-erro]")).toHaveText("Informe um telefone com DDD.");
  await form.getByLabel("Telefone (WhatsApp)").fill(`(31) 9${String(Date.now()).slice(-8)}`);
  await form.getByRole("button", { name: "Enviar" }).click();
  await expect(form.locator("[data-osys-resultado]")).toContainText("Mensagem enviada!", { timeout: 15_000 });
  await expect(form.locator(".osys-protocolo")).toHaveText(/^Protocolo: OSY-\d{8}-[0-9A-F]{8}$/);
  await page.screenshot({ path: path.join(EVIDENCIA, "6-formulario-astro.png"), fullPage: true });
  const { count } = await admin
    .from("contacts")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ORG)
    .eq("email_normalized", `e2e-astro-${sufixo}@osystems.test`);
  expect(count).toBe(1);
});
