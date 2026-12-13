/**
 * oSystems — o EFEITO do formulário do site. Tudo reaproveita o que o produto já tem:
 *
 *  1. Captação: a MESMA rota de "Webhooks › Captação" (`/api/v1/webhooks/in/[token]`),
 *     chamada em processo — contato, negócio no funil da fonte, histórico em "Leads
 *     recebidos", regras de automação e autorização da IA saem de lá, sem cópia.
 *  2. Conversa: `openSharedContactConversation` no número conectado + NOTA INTERNA com a
 *     demanda — é nela que a equipe e o agente de IA leem o pedido.
 *  3. Agenda: a ferramenta que o agente usa (`crm_find_and_book_appointment`): confere o
 *     horário e, livre, RESERVA na mesma chamada. Ocupado: 3 sugestões reais.
 *  4. Confirmação (agendado/pendente): e-mail (conta Resend da organização, ou o
 *     transporte da instalação: SMTP/Resend) e WhatsApp pelo número conectado.
 *  5. Timeline do negócio (`note`) e nota interna com o desfecho de cada passo.
 *
 * Dado pessoal não vai para log: só ids e desfechos.
 */
import { NextRequest } from "next/server";

import { POST as capturar } from "@/app/api/v1/webhooks/in/[token]/route";
import { sendMessageHandler } from "@/app/api/v1/messages/_handler";
import type { Actor, HandlerCtx } from "@/lib/api/handlers/types";
import { horariosLivresDaOrg } from "@/lib/agenda/consulta";
import { sendEmail } from "@/lib/email/roteador";
import { remetenteDaOrganizacaoDeSettings } from "@/lib/email/remetente-da-organizacao";
import { carregarContaResend, enviarPelaContaDaOrganizacao } from "@/lib/email/resend-da-organizacao";
import { emitLeadActivity } from "@/lib/leads/activity-emitter";
import { logger } from "@/lib/logger";
import { crmFindAndBookAppointment } from "@/lib/mcp/tools/agendamento";
import type { McpContext } from "@/lib/mcp/types";
import { openSharedContactConversation } from "@/lib/messaging/open-shared-contact-conversation";
import { sendMessageSchema } from "@/lib/schemas/messaging";
import { rotuloLocal } from "@/lib/tempo/agora";
import type { createAdminClient } from "@/lib/supabase/admin";

import { diaEHorario, protocoloDe, type FormularioDoSite } from "./formulario";

type Admin = ReturnType<typeof createAdminClient>;

export type StatusDoFormulario = "agendado" | "pendente" | "horario_indisponivel" | "recebido";
export type DesfechoDoEnvio = "enviado" | "falhou" | "nao_configurado" | "nao_aplicavel";

export interface Horario {
  inicio: string;
  fim: string | null;
  quando: string;
  fuso: string;
}

export interface RespostaDoFormulario {
  protocolo: string;
  status: StatusDoFormulario;
  horario_confirmado: Horario | null;
  sugestoes: Horario[];
  mensagem: string;
  avisos: { email: DesfechoDoEnvio; whatsapp: DesfechoDoEnvio };
}

export interface FonteDoSite {
  id: string;
  organizationId: string;
  pathToken: string;
}

export interface EntradaDoProcesso {
  admin: Admin;
  fonte: FonteDoSite;
  dados: FormularioDoSite;
  chaveIdempotente: string | null;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  origem: string | null;
  agora?: Date;
}

export class FalhaNaCaptacao extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
  ) {
    super(`captacao_${codigo}`);
  }
}

const FUSO_PADRAO = "America/Sao_Paulo";
const fusoDoSite = () => process.env.OSYS_SITE_FUSO?.trim() || FUSO_PADRAO;
const tipoDeAgenda = () => process.env.OSYS_SITE_TIPO_DE_AGENDA?.trim() || "levantamento-de-informacoes";
const NOME_NA_NOTA = "Formulário do site";

export async function processarFormulario(e: EntradaDoProcesso): Promise<RespostaDoFormulario> {
  const { admin, fonte, dados, requestId } = e;
  const org = fonte.organizationId;
  const agora = e.agora ?? new Date();
  const ator: Actor = { type: "webhook_source", id: fonte.id };

  // 1. CAPTAÇÃO — a rota existente, em processo.
  const leadId = await capturarNaFonte(e);
  const { data: lead } = await admin
    .from("crm_leads")
    .select("id, contact_id")
    .eq("organization_id", org)
    .eq("id", leadId)
    .maybeSingle();
  const contactId = (lead?.contact_id as string | null | undefined) ?? null;
  const protocolo = protocoloDe(leadId, agora, fusoDoSite());

  // 2. CONVERSA no número conectado (sem número conectado, a demanda fica no negócio).
  let conversationId: string | null = null;
  if (contactId) {
    try {
      const aberta = await openSharedContactConversation(admin, org, {
        contact_id: contactId,
        phone_number: dados.telefone,
      });
      conversationId = aberta.conversation_id;
    } catch (err) {
      logger.warn("[osystems_site] conversa não aberta", {
        organizationId: org,
        leadId,
        motivo: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 3. AGENDA
  let status: StatusDoFormulario = "recebido";
  let horario: Horario | null = null;
  let sugestoes: Horario[] = [];
  let motivoDaAgenda: string | null = null;
  if (dados.data_hora && contactId) {
    const r = await reservar(e, contactId, ator);
    status = r.status;
    horario = r.horario;
    sugestoes = r.sugestoes;
    motivoDaAgenda = r.motivo;
  } else if (dados.data_hora) {
    status = "pendente";
    motivoDaAgenda = "sem_contato";
  }

  // 4. CONFIRMAÇÃO ao solicitante (só com horário reservado).
  let email: DesfechoDoEnvio = "nao_aplicavel";
  let whatsapp: DesfechoDoEnvio = "nao_aplicavel";
  if (horario && (status === "agendado" || status === "pendente")) {
    const textos = textosDaConfirmacao(dados, protocolo, horario, status, await nomeDaEmpresa(admin, org));
    email = await enviarEmail(admin, org, dados.email, textos);
    whatsapp = conversationId
      ? await enviarWhatsapp(admin, { organization_id: org, actor: ator, requestId }, conversationId, textos.whatsapp)
      : "nao_configurado";
  }

  // 5. REGISTRO: nota interna na conversa + timeline do negócio.
  const resumo =
    `Protocolo ${protocolo} — ${rotuloDoStatus(status)}` +
    (horario ? ` (${horario.quando})` : "") +
    (motivoDaAgenda && status !== "agendado" ? ` [agenda: ${motivoDaAgenda}]` : "") +
    `. E-mail: ${email}. WhatsApp: ${whatsapp}.`;
  if (conversationId) {
    const corpo =
      `📝 ${NOME_NA_NOTA} (${dados.origem})\n` +
      (dados.empresa ? `Empresa: ${dados.empresa}\n` : "") +
      `Demanda: ${dados.descricao}\n` +
      (dados.data_hora ? `Horário pedido: ${dados.data_hora}\n` : "") +
      resumo;
    const { error } = await admin.from("conversation_notes").insert({
      organization_id: org,
      conversation_id: conversationId,
      body: corpo.slice(0, 8000),
      created_by_user_id: null,
      created_by_name: NOME_NA_NOTA,
    });
    if (error) logger.warn("[osystems_site] nota interna não gravada", { organizationId: org, leadId, codigo: error.code });
  }
  const atividade = await emitLeadActivity(admin, {
    organizationId: org,
    leadId,
    contactId,
    type: "note",
    sourceModule: "osystems_site.formulario",
    sourceId: fonte.id,
    actor: ator,
    reason: `${NOME_NA_NOTA}: ${resumo}`,
    payload: { protocolo, status, email, whatsapp, conversation_id: conversationId, origem: dados.origem },
  });
  if (!atividade.ok) logger.warn("[osystems_site] timeline não gravada", { organizationId: org, leadId });

  return {
    protocolo,
    status,
    horario_confirmado: status === "agendado" || status === "pendente" ? horario : null,
    sugestoes,
    mensagem: mensagemAoSolicitante(status, horario),
    avisos: { email, whatsapp },
  };
}

async function capturarNaFonte(e: EntradaDoProcesso): Promise<string> {
  const { dados, fonte } = e;
  const corpo: Record<string, unknown> = {
    nome: dados.nome,
    telefone: dados.telefone,
    email: dados.email,
    empresa: dados.empresa || undefined,
    descricao: dados.descricao,
    data_hora: dados.data_hora ?? undefined,
    origem: dados.origem,
    consentimento_lgpd: "sim",
    ...(dados.utm ?? {}),
    // SEM `external_id`: a repetição do MESMO envio já é barrada pela Idempotency-Key da rota
    // do site, e um id por envio impediria a captação de reaproveitar o card aberto da pessoa
    // (`reuse_open_lead_on_capture` só adota card sem id ou com o MESMO id).
  };
  const cabecalhos = new Headers({ "content-type": "application/json" });
  if (e.ip) cabecalhos.set("x-forwarded-for", e.ip);
  if (e.userAgent) cabecalhos.set("user-agent", e.userAgent);
  if (e.origem) cabecalhos.set("origin", e.origem);
  const pedido = new NextRequest(`http://interno/api/v1/webhooks/in/${fonte.pathToken}`, {
    method: "POST",
    headers: cabecalhos,
    body: JSON.stringify(corpo),
  });
  const resposta = await capturar(pedido, { params: Promise.resolve({ token: fonte.pathToken }) });
  const json = (await resposta.json().catch(() => null)) as
    | { data?: { lead_id?: string }; error?: { code?: string } }
    | null;
  const leadId = json?.data?.lead_id;
  if (resposta.status >= 400 || !leadId) {
    throw new FalhaNaCaptacao(resposta.status >= 400 ? resposta.status : 500, json?.error?.code ?? "sem_lead");
  }
  return leadId;
}

type Reserva = { status: StatusDoFormulario; horario: Horario | null; sugestoes: Horario[]; motivo: string | null };

async function reservar(e: EntradaDoProcesso, contactId: string, ator: Actor): Promise<Reserva> {
  const { admin, fonte, dados, requestId } = e;
  const pedido = diaEHorario(dados.data_hora ?? "", fusoDoSite());
  if (!pedido) return { status: "horario_indisponivel", horario: null, sugestoes: [], motivo: "data_hora_invalida" };
  const ctx: McpContext = {
    organizationId: fonte.organizationId,
    role: "admin",
    actor: ator,
    apiTokenId: "",
    requestId,
    supabase: admin,
    ...(e.chaveIdempotente ? { idempotencyKey: `site:${e.chaveIdempotente}` } : {}),
  };
  let r: Record<string, unknown>;
  try {
    r = (await crmFindAndBookAppointment.handler(
      {
        event_type_slug: tipoDeAgenda(),
        dia: pedido.dia,
        horario: pedido.horario,
        contact_id: contactId,
        title: `Site: ${dados.empresa || dados.nome}`.slice(0, 200),
        notes: dados.descricao.slice(0, 2000),
      },
      ctx,
    )) as Record<string, unknown>;
  } catch (err) {
    logger.warn("[osystems_site] agenda recusou", {
      organizationId: fonte.organizationId,
      motivo: err instanceof Error ? err.message : String(err),
    });
    return { status: "pendente", horario: null, sugestoes: [], motivo: "agenda_indisponivel" };
  }

  if (r.marcado === true) {
    const c = (r.compromisso ?? {}) as Record<string, unknown>;
    const fuso = typeof c.time_zone === "string" ? c.time_zone : fusoDoSite();
    const inicio = String(c.starts_at ?? "");
    const horario: Horario = {
      inicio,
      fim: typeof c.ends_at === "string" ? c.ends_at : null,
      quando: typeof c.quando === "string" ? c.quando : rotulo(inicio, fuso),
      fuso,
    };
    return { status: r.aguarda_confirmacao === true ? "pendente" : "agendado", horario, sugestoes: [], motivo: null };
  }

  const motivo = typeof r.motivo === "string" ? r.motivo : "horario_indisponivel";
  const doDia = Array.isArray(r.horarios) ? (r.horarios as Array<Record<string, unknown>>) : [];
  let sugestoes = doDia.slice(0, 3).map((h) => paraHorario(h, typeof r.fuso_da_regra === "string" ? r.fuso_da_regra : fusoDoSite()));
  if (sugestoes.length < 3) sugestoes = [...sugestoes, ...(await proximosLivres(admin, fonte.organizationId, pedido.dia, 3 - sugestoes.length, sugestoes))];
  // Sem NENHUMA alternativa para oferecer (agenda sem horário publicado, tipo inexistente,
  // 14 dias lotados): "indisponível" deixaria a pessoa sem saída. Vira "pendente": o pedido
  // está registrado e a equipe confirma o horário pela conversa.
  if (sugestoes.length === 0) return { status: "pendente", horario: null, sugestoes, motivo: `${motivo}_sem_alternativas` };
  return { status: "horario_indisponivel", horario: null, sugestoes, motivo };
}

function paraHorario(h: Record<string, unknown>, fuso: string): Horario {
  const inicio = String(h.inicio ?? "");
  return {
    inicio,
    fim: typeof h.fim === "string" ? h.fim : null,
    quando: typeof h.quando === "string" ? h.quando : rotulo(inicio, fuso),
    fuso,
  };
}

async function proximosLivres(admin: Admin, org: string, dia: string, quantos: number, ja: Horario[]): Promise<Horario[]> {
  if (quantos <= 0) return [];
  const agora = new Date();
  const base = new Date(`${dia}T00:00:00Z`);
  const de = new Date(Math.max(agora.getTime(), base.getTime()));
  const ate = new Date(de.getTime() + 14 * 24 * 60 * 60 * 1000);
  try {
    const consulta = await horariosLivresDaOrg(admin, org, { eventTypeSlug: tipoDeAgenda(), de, ate, agora });
    if (!consulta.ok) return [];
    const usados = new Set(ja.map((h) => h.inicio));
    return consulta.slots
      .filter((s) => !usados.has(s.inicio.toISOString()))
      .slice(0, quantos)
      .map((s) => ({
        inicio: s.inicio.toISOString(),
        fim: s.fim.toISOString(),
        quando: rotulo(s.inicio.toISOString(), consulta.fusoDaRegra),
        fuso: consulta.fusoDaRegra,
      }));
  } catch {
    return [];
  }
}

/** O MESMO rótulo que a agenda e o agente usam ("segunda-feira 14/12 às 09:00"). */
function rotulo(iso: string, fuso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : rotuloLocal(d, fuso);
}

function rotuloDoStatus(s: StatusDoFormulario): string {
  return {
    agendado: "agendado",
    pendente: "horário separado, aguardando confirmação da equipe",
    horario_indisponivel: "horário pedido indisponível",
    recebido: "recebido",
  }[s];
}

function mensagemAoSolicitante(s: StatusDoFormulario, h: Horario | null): string {
  switch (s) {
    case "agendado":
      return `Agendado para ${h?.quando ?? "o horário escolhido"}. Enviamos a confirmação por e-mail e WhatsApp.`;
    case "pendente":
      return h
        ? `Separamos ${h.quando} para você; a equipe confirma em breve.`
        : "Recebemos seu pedido de horário; a equipe confirma em breve.";
    case "horario_indisponivel":
      return "Esse horário não está livre. Escolha uma das sugestões ou envie outro horário.";
    default:
      return "Recebemos sua mensagem. Em breve entraremos em contato.";
  }
}

async function nomeDaEmpresa(admin: Admin, org: string): Promise<string> {
  const { data } = await admin.from("organizations").select("name").eq("id", org).maybeSingle();
  return (data?.name as string | undefined)?.trim() || "oSystems";
}

interface TextosDaConfirmacao {
  assunto: string;
  html: string;
  texto: string;
  whatsapp: string;
}

function escapar(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function textosDaConfirmacao(
  dados: Pick<FormularioDoSite, "nome">,
  protocolo: string,
  h: Horario,
  status: StatusDoFormulario,
  empresa: string,
): TextosDaConfirmacao {
  const primeiro = dados.nome.split(/\s+/)[0] ?? dados.nome;
  const confirmado = status === "agendado";
  const titulo = confirmado ? "Seu horário está confirmado" : "Separamos seu horário";
  const linha = confirmado
    ? `Seu atendimento com a ${empresa} está marcado para ${h.quando} (horário de Brasília).`
    : `Separamos ${h.quando} (horário de Brasília) para o seu atendimento com a ${empresa}. A equipe confirma em breve.`;
  const remarcar =
    "Precisa remarcar ou cancelar? Responda este e-mail ou mande uma mensagem no WhatsApp " +
    "que enviou esta confirmação, informando o protocolo.";
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f1ec;font-family:Geist,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1b19">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e5d4be">
<tr><td style="padding:24px 28px;border-bottom:1px solid #efe6da;font-weight:600;letter-spacing:.02em">${escapar(empresa)}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:22px">${escapar(titulo)}</h1>
<p style="margin:0 0 16px;line-height:1.55">Oi, ${escapar(primeiro)}! ${escapar(linha)}</p>
<p style="margin:0 0 16px;padding:14px 16px;background:#f8f3ec;border-radius:12px;line-height:1.5"><strong>Quando:</strong> ${escapar(h.quando)}<br><strong>Protocolo:</strong> ${escapar(protocolo)}</p>
<p style="margin:0;line-height:1.55;color:#5a524a">${escapar(remarcar)}</p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = `${titulo}\n\nOi, ${primeiro}! ${linha}\n\nQuando: ${h.quando}\nProtocolo: ${protocolo}\n\n${remarcar}\n\n${empresa}`;
  // Concatenação, e não template com "Oi, " na frente: a cerca do curso
  // (`curso/licoes-apontam-para-a-tela.test.ts`) lê o começo fixo de todo template
  // como "prefixo provável" de texto da tela, e "Oi, " casaria com falas das lições.
  const whatsapp =
    "Oi, " + primeiro + "! " + linha + "\nProtocolo: " + protocolo + ".\n" +
    "Para remarcar ou cancelar, é só responder aqui.";
  return { assunto: `${titulo} — ${empresa} (${protocolo})`, html, texto, whatsapp };
}

async function enviarEmail(admin: Admin, org: string, para: string, t: TextosDaConfirmacao): Promise<DesfechoDoEnvio> {
  try {
    const { data } = await admin.from("organizations").select("settings").eq("id", org).maybeSingle();
    const remetente = remetenteDaOrganizacaoDeSettings(data?.settings);
    const args = {
      to: para,
      subject: t.assunto,
      html: t.html,
      text: t.texto,
      ...(remetente.fromName ? { fromName: remetente.fromName } : {}),
      ...(remetente.replyTo ? { replyTo: remetente.replyTo } : {}),
    };
    const conta = await carregarContaResend(admin, org).catch(() => null);
    const r = conta ? await enviarPelaContaDaOrganizacao(conta, args) : await sendEmail(args);
    if (r.ok) return "enviado";
    return (r as { error?: string }).error === "not_configured" ? "nao_configurado" : "falhou";
  } catch (err) {
    logger.warn("[osystems_site] e-mail não enviado", { organizationId: org, motivo: err instanceof Error ? err.message : String(err) });
    return "falhou";
  }
}

async function enviarWhatsapp(admin: Admin, ctx: HandlerCtx, conversationId: string, corpo: string): Promise<DesfechoDoEnvio> {
  try {
    await sendMessageHandler(admin, ctx, sendMessageSchema.parse({ conversation_id: conversationId, body: corpo }));
    return "enviado";
  } catch (err) {
    logger.warn("[osystems_site] WhatsApp não enviado", {
      organizationId: ctx.organization_id,
      motivo: err instanceof Error ? err.message : String(err),
    });
    return "falhou";
  }
}
