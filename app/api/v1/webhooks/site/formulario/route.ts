/**
 * POST    /api/v1/webhooks/site/formulario — formulário de contato/agendamento do site (oSystems).
 * OPTIONS /api/v1/webhooks/site/formulario — preflight CORS.
 *
 * Pública (fica sob `/api/v1/webhooks/`, a mesma porta da captação). Quem autoriza é a chave da
 * fonte no cabeçalho `X-Osys-Chave` (o `path_token` de uma fonte de captação ATIVA); a organização
 * sai da fonte, nunca do corpo. Ordem das guardas: CORS → taxa por IP → chave → taxa por chave →
 * corpo (tamanho, JSON) → armadilha → zod (consentimento LGPD obrigatório) → idempotência
 * (`Idempotency-Key`, 24h, `lib/api/idempotency.ts`) → efeito (`lib/osystems/site/processar.ts`).
 * Contrato e exemplos: `docs/osystems/api-formulario.md`.
 */
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { comIdempotencia } from "@/lib/api/idempotency";
import { comIdDaRequisicao, fail, ok } from "@/lib/api/wrappers";
import { ipDoCliente, ipDoClienteParaInet } from "@/lib/http/ip-do-cliente";
import { logger } from "@/lib/logger";
import {
  CAMPO_ARMADILHA,
  ENDPOINT_DO_FORMULARIO,
  HEADER_DA_CHAVE,
  LIMITE_POR_CHAVE_POR_MINUTO,
  LIMITE_POR_IP_POR_MINUTO,
  TAMANHO_MAXIMO_DO_CORPO,
  corsDoSite,
  formularioDoSiteSchema,
  origensDoSite,
} from "@/lib/osystems/site/formulario";
import { FalhaNaCaptacao, processarFormulario, type RespostaDoFormulario } from "@/lib/osystems/site/processar";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CHAVE_IDEMPOTENTE = /^[A-Za-z0-9._:-]{8,200}$/;

export async function OPTIONS(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const cors = corsDoSite(req.headers.get("origin"), origensDoSite());
  if (!cors.permitida) return fail("forbidden", "Origem não permitida.", 403, { requestId, headers: cors.cabecalhos });
  return comIdDaRequisicao(new NextResponse(null, { status: 204, headers: cors.cabecalhos }), requestId);
}

export async function POST(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const origem = req.headers.get("origin");
  const cors = corsDoSite(origem, origensDoSite());
  const h = cors.cabecalhos;
  if (!cors.permitida) return fail("forbidden", "Origem não permitida.", 403, { requestId, headers: h });

  const ip = ipDoCliente(req.headers) ?? "sem-ip";
  const porIp = await checkRateLimit(`osys_site_ip:${ip}`, LIMITE_POR_IP_POR_MINUTO, 60);
  if (!porIp.allowed) {
    return fail("rate_limited", "Muitas tentativas. Tente de novo em 1 minuto.", 429, {
      requestId,
      headers: { ...h, "Retry-After": "60" },
    });
  }

  const chave = req.headers.get(HEADER_DA_CHAVE)?.trim() ?? "";
  if (chave.length < 8 || chave.length > 200) {
    return fail("unauthenticated", "Chave da fonte ausente ou inválida.", 401, { requestId, headers: h });
  }
  const porChave = await checkRateLimit(`osys_site_chave:${chave}`, LIMITE_POR_CHAVE_POR_MINUTO, 60);
  if (!porChave.allowed) {
    return fail("rate_limited", "Muitas tentativas. Tente de novo em 1 minuto.", 429, {
      requestId,
      headers: { ...h, "Retry-After": "60" },
    });
  }

  const admin = createAdminClient();
  const { data: fonte, error: erroDaFonte } = await admin
    .from("webhook_sources")
    .select("id, organization_id, path_token, is_active")
    .eq("path_token", chave)
    .maybeSingle();
  if (erroDaFonte) return fail("internal_error", "Falha ao ler a fonte.", 500, { requestId, headers: h });
  if (!fonte || !fonte.is_active) {
    return fail("unauthenticated", "Chave da fonte ausente ou inválida.", 401, { requestId, headers: h });
  }
  const organizationId = fonte.organization_id as string;

  const bruto = await req.text();
  if (bruto.length > TAMANHO_MAXIMO_DO_CORPO) {
    return fail("payload_too_large", "Corpo grande demais.", 413, { requestId, headers: h });
  }
  let corpo: unknown;
  try {
    corpo = JSON.parse(bruto);
  } catch {
    return fail("invalid_request", "JSON inválido.", 400, { requestId, headers: h });
  }

  // Armadilha: robô preenche o campo invisível. Recebe um "recebido" crível e nada acontece.
  const armadilha = (corpo as Record<string, unknown> | null)?.[CAMPO_ARMADILHA];
  if (typeof armadilha === "string" && armadilha.trim() !== "") {
    logger.info("[osystems_site] armadilha preenchida: envio ignorado", { organizationId, requestId });
    return ok(respostaDeFachada(), { requestId, status: 201, headers: h });
  }

  const parsed = formularioDoSiteSchema.safeParse(corpo);
  if (!parsed.success) {
    return fail("validation_failed", "Confira os campos do formulário.", 422, {
      requestId,
      headers: h,
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const chaveIdempotente = req.headers.get("idempotency-key")?.trim() || null;
  if (chaveIdempotente !== null && !CHAVE_IDEMPOTENTE.test(chaveIdempotente)) {
    return fail("invalid_request", "Idempotency-Key inválida (8 a 200 caracteres: letras, números, . _ : -).", 400, {
      requestId,
      headers: h,
    });
  }

  const executar = async (): Promise<{ resposta: RespostaDoFormulario; status: number }> => ({
    resposta: await processarFormulario({
      admin,
      fonte: { id: fonte.id as string, organizationId, pathToken: chave },
      dados: parsed.data,
      chaveIdempotente,
      requestId,
      ip: ipDoClienteParaInet(req.headers),
      userAgent: req.headers.get("user-agent"),
      origem,
    }),
    status: 201,
  });

  try {
    const desfecho = chaveIdempotente
      ? await comIdempotencia({
          db: admin,
          organizationId,
          endpoint: ENDPOINT_DO_FORMULARIO,
          chave: chaveIdempotente,
          corpo: parsed.data,
          executar,
        })
      : ({ tipo: "executou", ...(await executar()) } as const);

    if (desfecho.tipo === "conflito") {
      return fail("idempotency_conflict", "Esta Idempotency-Key já foi usada com outro conteúdo.", 409, {
        requestId,
        headers: h,
      });
    }
    if (desfecho.tipo === "em_curso") {
      return fail("idempotency_in_progress", "Este envio ainda está sendo processado. Tente de novo.", 409, {
        requestId,
        headers: { ...h, "Retry-After": "2" },
      });
    }
    // Auditoria: a captação reaproveitada grava `webhook.lead_received`; o desfecho (protocolo,
    // status, e-mail, WhatsApp) fica na timeline do negócio e na nota interna da conversa.
    const extra = desfecho.tipo === "replay" ? { ...h, "Idempotent-Replayed": "true" } : h;
    return ok(desfecho.resposta, { requestId, status: desfecho.status === 200 ? 200 : 201, headers: extra });
  } catch (err) {
    if (err instanceof FalhaNaCaptacao) {
      const status = err.status === 429 ? 429 : err.status >= 500 ? 502 : 422;
      return fail(status === 429 ? "rate_limited" : "capture_rejected", "O envio não pôde ser registrado.", status, {
        requestId,
        headers: h,
        details: { motivo: err.codigo },
      });
    }
    logger.error("[osystems_site] falha no formulário", {
      organizationId,
      requestId,
      motivo: err instanceof Error ? err.message : String(err),
    });
    return fail("internal_error", "Falha ao processar o formulário.", 500, { requestId, headers: h });
  }
}

/** A resposta da armadilha: mesma forma de um "recebido" de verdade, sem efeito nenhum. */
function respostaDeFachada(): RespostaDoFormulario {
  const agora = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return {
    protocolo: `OSY-${agora}-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    status: "recebido",
    horario_confirmado: null,
    sugestoes: [],
    mensagem: "Recebemos sua mensagem. Em breve entraremos em contato.",
    avisos: { email: "nao_aplicavel", whatsapp: "nao_aplicavel" },
  };
}
