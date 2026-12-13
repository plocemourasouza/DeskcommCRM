/**
 * oSystems — contrato do FORMULÁRIO DO SITE (`POST /api/v1/webhooks/site/formulario`).
 *
 * Só a borda: schema (zod), telefone E.164 BR, data/hora pedida, origens permitidas
 * (CORS) e o protocolo. O efeito (contato, negócio, conversa, agenda, e-mail e
 * WhatsApp) mora em `processar.ts`, e a rota em `app/api/v1/webhooks/site/formulario`.
 *
 * A chave da fonte vai no cabeçalho `X-Osys-Chave` e é o `path_token` de uma fonte de
 * captação (Configurações › Webhooks). Ela fica no HTML do site, então NÃO é segredo:
 * é o identificador da fonte. O que segura abuso é CORS, limite de taxa por IP e por
 * chave, armadilha anti-robô e idempotência.
 */
import { z } from "zod";

import { partesNoFuso } from "@/lib/agenda/fuso";

export const ENDPOINT_DO_FORMULARIO = "osystems_site.formulario";
export const HEADER_DA_CHAVE = "x-osys-chave";
/** Campo armadilha: invisível para gente, preenchido por robô. */
export const CAMPO_ARMADILHA = "website";
export const LIMITE_POR_IP_POR_MINUTO = 10;
export const LIMITE_POR_CHAVE_POR_MINUTO = 60;
export const TAMANHO_MAXIMO_DO_CORPO = 32 * 1024;

/**
 * Telefone brasileiro em E.164 (`+55DDNNNNNNNN[N]`), ou `null`.
 * Aceita máscara, `+55`, `55` na frente e o zero de operadora (`0xx`).
 * Celular (11 dígitos) precisa começar com 9 depois do DDD.
 */
export function telefoneE164BR(bruto: string): string | null {
  let n = bruto.replace(/\D/g, "");
  if (n.startsWith("0")) n = n.replace(/^0+/, "");
  if (n.startsWith("55") && (n.length === 12 || n.length === 13)) n = n.slice(2);
  if (n.length !== 10 && n.length !== 11) return null;
  const ddd = Number(n.slice(0, 2));
  if (!Number.isInteger(ddd) || ddd < 11 || ddd > 99 || n[1] === "0") return null;
  if (n.length === 11 && n[2] !== "9") return null;
  if (n.length === 10 && !/[2-5]/.test(n[2] ?? "")) return null;
  return `+55${n}`;
}

const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d{1,3})?)?$/;
const COM_FUSO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * A data/hora pedida, como DIA CIVIL + HORA LOCAL da agenda — a mesma régua da
 * ferramenta de agenda do agente (`crm_find_and_book_appointment`).
 * - `2026-12-20T14:00` (sem fuso) = hora local da agenda;
 * - `2026-12-20T17:00:00Z` / `...-03:00` (instante) = convertido para `fuso`.
 */
export function diaEHorario(
  dataHora: string,
  fuso: string,
): { dia: string; horario: string } | null {
  const local = LOCAL.exec(dataHora);
  if (local) {
    const [, dia, hh, mm] = local;
    if (Number(hh) > 23 || Number(mm) > 59) return null;
    return dataValida(dia!) ? { dia: dia!, horario: `${hh}:${mm}` } : null;
  }
  if (!COM_FUSO.test(dataHora)) return null;
  const instante = new Date(dataHora);
  if (Number.isNaN(instante.getTime())) return null;
  const p = partesNoFuso(instante, fuso);
  return { dia: `${p.ano}-${dois(p.mes)}-${dois(p.dia)}`, horario: `${dois(p.hora)}:${dois(p.minuto)}` };
}

const dois = (n: number) => String(n).padStart(2, "0");

function dataValida(dia: string): boolean {
  const d = new Date(`${dia}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}

const textoCurto = (max: number) => z.string().trim().max(max);

export const formularioDoSiteSchema = z
  .object({
    nome: z.string().trim().min(2, "informe o nome").max(120),
    empresa: textoCurto(160).optional().default(""),
    telefone: z
      .string()
      .trim()
      .max(30)
      .transform((valor, ctx) => {
        const e164 = telefoneE164BR(valor);
        if (!e164) {
          ctx.addIssue({ code: "custom", message: "telefone inválido (DDD + número)" });
          return z.NEVER;
        }
        return e164;
      }),
    email: z.string().trim().toLowerCase().max(254).email("e-mail inválido"),
    descricao: z.string().trim().min(5, "descreva a demanda").max(4000),
    data_hora: z
      .string()
      .trim()
      .max(40)
      .refine((v) => LOCAL.test(v) || COM_FUSO.test(v), "data_hora: use AAAA-MM-DDTHH:mm")
      .optional()
      .nullable(),
    consentimento: z.literal(true, { message: "o consentimento (LGPD) é obrigatório" }),
    origem: z.string().trim().min(1).max(200),
    utm: z.record(z.string().max(40), z.string().max(200)).optional(),
    [CAMPO_ARMADILHA]: z.string().max(500).optional(),
  })
  .strict();

export type FormularioDoSite = z.infer<typeof formularioDoSiteSchema>;

/** Origens que podem chamar a rota pelo navegador (`OSYS_SITE_ORIGENS`, separadas por vírgula). */
export function origensDoSite(valor = process.env.OSYS_SITE_ORIGENS): string[] {
  return (valor ?? "")
    .split(",")
    .map((o) => o.trim().toLowerCase().replace(/\/+$/, ""))
    .filter((o) => /^https?:\/\/[^/\s]+$/.test(o));
}

/**
 * CORS da rota. Sem `Origin` (curl, servidor do site) não há o que conferir: segue sem
 * cabeçalho CORS. Com `Origin` fora da lista: `permitida: false` (a rota responde 403).
 */
export function corsDoSite(
  origem: string | null,
  lista: string[],
): { permitida: boolean; cabecalhos: Record<string, string> } {
  if (!origem) return { permitida: true, cabecalhos: {} };
  const normal = origem.trim().toLowerCase();
  if (!lista.includes(normal)) return { permitida: false, cabecalhos: { Vary: "Origin" } };
  return {
    permitida: true,
    cabecalhos: {
      "Access-Control-Allow-Origin": origem,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Osys-Chave, Idempotency-Key",
      "Access-Control-Expose-Headers": "X-Request-Id",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    },
  };
}

/** `OSY-AAAAMMDD-XXXXXXXX`: data do recebimento + começo do id do negócio. */
export function protocoloDe(leadId: string, quando: Date, fuso: string): string {
  const p = partesNoFuso(quando, fuso);
  return `OSY-${p.ano}${dois(p.mes)}${dois(p.dia)}-${leadId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}
