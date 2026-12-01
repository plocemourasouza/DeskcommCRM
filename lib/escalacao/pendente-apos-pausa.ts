/**
 * MENSAGEM QUE FICOU SEM RESPOSTA DURANTE A PAUSA DA IA.
 *
 * ## O defeito
 *
 * A pausa da IA vence de dois jeitos: o prazo de `bot_silenced_until` (finito,
 * a pausa de quem respondeu pelo celular — `atendimento-manual.ts`) passa, ou o
 * cron `handoff-devolucao` devolve o atendimento ao agente. Nos dois casos a IA
 * volta a PODER responder, mas nada a faz responder: o turno só nasce quando
 * chega mensagem nova. O cliente que escreveu durante a pausa fica esperando —
 * medido em produção em 29/11, quando foi preciso reenfileirar o turno à mão.
 *
 * ## O que este módulo faz
 *
 * Se a ÚLTIMA mensagem da conversa é do cliente (ninguém respondeu depois) e é
 * recente, emite o MESMO `ai_agent.dispatch_requested` de um texto normal.
 * Quem decide se a IA responde continua sendo o drain (elegibilidade, grupo,
 * debounce, anti-backlog, idempotência) — este módulo só tira a mensagem do
 * limbo. Um despacho já emitido para a mesma mensagem depois do fim da pausa
 * não é repetido.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { logger } from "@/lib/logger";

/** Mensagem do cliente mais velha que isso não é retomada: o assunto esfriou. */
export const IDADE_MAXIMA_DA_PENDENTE_MS = 12 * 60 * 60 * 1000;

export interface UltimaMensagem {
  id: string;
  direction: string | null;
  created_at: string;
}

/**
 * Regra pura: a última mensagem é do cliente e recente? Devolve o id dela ou
 * `null`. Mensagem nossa por último (humano ou IA respondeu) = nada a fazer.
 */
export function mensagemPendente(ultima: UltimaMensagem | null, agoraMs: number): string | null {
  if (!ultima || ultima.direction !== "inbound") return null;
  const criadaMs = Date.parse(ultima.created_at);
  if (!Number.isFinite(criadaMs)) return null;
  if (agoraMs - criadaMs > IDADE_MAXIMA_DA_PENDENTE_MS) return null;
  return ultima.id;
}

export interface ConversaParaRetomar {
  id: string;
  organization_id: string;
  contact_id: string | null;
  channel_session_id: string | null;
}

/**
 * Lê a última mensagem e, se for do cliente sem resposta, enfileira o turno.
 * `desdeIso` = fim da pausa: um despacho da mesma mensagem emitido depois dele
 * conta como já feito. Devolve true quando enfileirou.
 */
export async function reenfileirarPendente(
  admin: SupabaseClient,
  conversa: ConversaParaRetomar,
  entrada: { requestId: string; motivo: string; desdeIso: string; agora?: Date },
): Promise<boolean> {
  const agora = entrada.agora ?? new Date();
  const { data: ultimas, error } = await admin
    .from("messages")
    .select("id, direction, created_at")
    .eq("conversation_id", conversa.id)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) {
    logger.warn("[pendente-apos-pausa] não deu para ler a última mensagem", { conversation_id: conversa.id, error: error.message });
    return false;
  }
  const messageId = mensagemPendente(((ultimas ?? [])[0] as UltimaMensagem | undefined) ?? null, agora.getTime());
  if (!messageId) return false;

  const { data: jaFeito, error: erroDedupe } = await admin
    .from("event_log")
    .select("id")
    .eq("event_type", "ai_agent.dispatch_requested")
    .eq("entity_id", messageId)
    .gt("created_at", entrada.desdeIso)
    .limit(1);
  if (erroDedupe) {
    logger.warn("[pendente-apos-pausa] não deu para conferir despacho anterior", { message_id: messageId, error: erroDedupe.message });
    return false;
  }
  if ((jaFeito ?? []).length > 0) return false;

  const { error: erroEmit } = await admin.rpc("emit_event", {
    p_event_type: "ai_agent.dispatch_requested",
    p_entity_kind: "message",
    p_entity_id: messageId,
    p_payload: {
      organization_id: conversa.organization_id,
      conversation_id: conversa.id,
      contact_id: conversa.contact_id,
      channel_session_id: conversa.channel_session_id,
      inbound_message_id: messageId,
    },
    p_metadata: { source: "cron:handoff-devolucao", request_id: entrada.requestId, motivo: entrada.motivo },
    p_organization_id: conversa.organization_id,
  });
  if (erroEmit) {
    logger.warn("[pendente-apos-pausa] turno não reenfileirado", { message_id: messageId, error: erroEmit.message });
    return false;
  }
  logger.info("[pendente-apos-pausa] turno reenfileirado", {
    conversation_id: conversa.id,
    message_id: messageId,
    motivo: entrada.motivo,
    requestId: entrada.requestId,
  });
  return true;
}
