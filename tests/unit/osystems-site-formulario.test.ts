/**
 * oSystems — a borda do formulário do site (`/api/v1/webhooks/site/formulario`).
 *
 * O efeito (`processarFormulario`) é dublê: aqui se prova a PORTA — CORS, taxa por IP e por
 * chave, chave da fonte, corpo, armadilha, zod (telefone E.164, e-mail, consentimento) e a
 * idempotência REAL (`lib/api/idempotency.ts`) sobre um banco dublê com índice único.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  corsDoSite,
  diaEHorario,
  origensDoSite,
  protocoloDe,
  telefoneE164BR,
} from "@/lib/osystems/site/formulario";

const h = vi.hoisted(() => ({
  contador: new Map<string, number>(),
  processar: vi.fn(),
  tabelas: {} as Record<string, Array<Record<string, unknown>>>,
}));

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/http/ip-do-cliente", () => ({
  ipDoCliente: (headers: Headers) => headers.get("x-teste-ip") ?? "203.0.113.7",
  ipDoClienteParaInet: () => "203.0.113.7",
}));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({
  checkRateLimit: async (bucket: string, limit: number, windowSec: number) => {
    const count = (h.contador.get(bucket) ?? 0) + 1;
    h.contador.set(bucket, count);
    return { allowed: count <= limit, count, limit, window_sec: windowSec };
  },
}));
vi.mock("@/lib/osystems/site/processar", () => ({
  FalhaNaCaptacao: class extends Error {
    constructor(
      readonly status: number,
      readonly codigo: string,
    ) {
      super(codigo);
    }
  },
  processarFormulario: (...args: unknown[]) => h.processar(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => bancoFalso() }));

/** Banco dublê: filtros eq/gt, insert com índice único da idempotência, update encadeado. */
function bancoFalso() {
  return {
    from(nome: string) {
      const filtros: Array<(l: Record<string, unknown>) => boolean> = [];
      let patch: Record<string, unknown> | null = null;
      const linhas = () => (h.tabelas[nome] ??= []);
      const achadas = () => linhas().filter((l) => filtros.every((f) => f(l)));
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        gt: (c: string, v: string) => (filtros.push((l) => String(l[c]) > v), q),
        maybeSingle: async () => {
          const alvo = achadas();
          if (patch) for (const l of alvo) Object.assign(l, patch);
          return { data: alvo[0] ? { ...alvo[0] } : null, error: null };
        },
        update: (p: Record<string, unknown>) => {
          patch = p;
          const exec = {
            eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), exec),
            select: () => q,
            then: (res: (v: unknown) => unknown) => {
              for (const l of achadas()) Object.assign(l, p);
              return Promise.resolve({ data: null, error: null }).then(res);
            },
          };
          return exec;
        },
        insert: async (linha: Record<string, unknown>) => {
          if (
            nome === "idempotency_keys" &&
            linhas().some(
              (l) => l.organization_id === linha.organization_id && l.key === linha.key && l.endpoint === linha.endpoint,
            )
          ) {
            return { error: { code: "23505" } };
          }
          linhas().push({ id: `id-${linhas().length + 1}`, ...linha });
          return { error: null };
        },
      };
      return q;
    },
  };
}

const ORG = "22222222-2222-4222-8222-222222222222";
const FONTE = "11111111-1111-4111-8111-111111111111";
const CHAVE = "chave-da-fonte-site-123";
const SITE = "http://localhost:4321";

const VALIDO = {
  nome: "Maria Teste",
  empresa: "Empresa Teste",
  telefone: "(55) 99999-0000",
  email: "Maria@Exemplo.com",
  descricao: "Quero um orçamento de sistema.",
  consentimento: true,
  origem: "site-osystems/contato",
};

function pedido(corpo: unknown, cab: Record<string, string> = {}): Request {
  return new Request("https://crm.example.com/api/v1/webhooks/site/formulario", {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE, "x-osys-chave": CHAVE, ...cab },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

async function rota() {
  return import("@/app/api/v1/webhooks/site/formulario/route");
}

beforeEach(() => {
  process.env.OSYS_SITE_ORIGENS = `${SITE}, https://osystems.com.br/`;
  h.contador.clear();
  h.processar.mockReset();
  h.processar.mockImplementation(async () => ({
    protocolo: "OSY-20261213-ABCDEF12",
    status: "recebido",
    horario_confirmado: null,
    sugestoes: [],
    mensagem: "ok",
    avisos: { email: "nao_aplicavel", whatsapp: "nao_aplicavel" },
  }));
  h.tabelas = {
    webhook_sources: [{ id: FONTE, organization_id: ORG, path_token: CHAVE, is_active: true }],
    idempotency_keys: [],
  };
});

describe("telefone E.164 BR", () => {
  it.each([
    ["(55) 99999-0000", "+5555999990000"],
    ["+55 11 98765-4321", "+5511987654321"],
    ["011 3333-4444", "+551133334444"],
    ["5511987654321", "+5511987654321"],
  ])("%s -> %s", (entrada, saida) => expect(telefoneE164BR(entrada)).toBe(saida));
  it.each(["123", "(11) 8765-43210", "(01) 99999-0000", "+1 415 555 0100", "(11) 1234-5678"])(
    "recusa %s",
    (entrada) => expect(telefoneE164BR(entrada)).toBeNull(),
  );
});

describe("data/hora pedida", () => {
  it("sem fuso = hora local da agenda", () => {
    expect(diaEHorario("2026-12-20T14:00", "America/Sao_Paulo")).toEqual({ dia: "2026-12-20", horario: "14:00" });
  });
  it("instante com fuso vira a hora local", () => {
    expect(diaEHorario("2026-12-20T17:30:00Z", "America/Sao_Paulo")).toEqual({ dia: "2026-12-20", horario: "14:30" });
  });
  it("recusa data impossível", () => {
    expect(diaEHorario("2026-02-30T10:00", "America/Sao_Paulo")).toBeNull();
    expect(diaEHorario("2026-12-20T25:00", "America/Sao_Paulo")).toBeNull();
  });
});

describe("CORS e protocolo", () => {
  it("lista normalizada, sem barra final e sem lixo", () => {
    expect(origensDoSite(" http://localhost:4321 ,https://a.com/, javascript:x")).toEqual([
      "http://localhost:4321",
      "https://a.com",
    ]);
  });
  it("sem Origin passa sem cabeçalho; fora da lista não passa; na lista devolve a origem", () => {
    expect(corsDoSite(null, [SITE])).toEqual({ permitida: true, cabecalhos: {} });
    expect(corsDoSite("https://mal.example", [SITE]).permitida).toBe(false);
    expect(corsDoSite(SITE, [SITE]).cabecalhos["Access-Control-Allow-Origin"]).toBe(SITE);
  });
  it("protocolo usa o dia no fuso e o começo do id", () => {
    expect(protocoloDe("abcdef12-3456-4789-8abc-def012345678", new Date("2026-12-14T01:00:00Z"), "America/Sao_Paulo")).toBe(
      "OSY-20261213-ABCDEF12",
    );
  });
});

describe("POST /api/v1/webhooks/site/formulario", () => {
  it("201 no envio válido, com CORS da origem e dados normalizados para o efeito", async () => {
    const { POST } = await rota();
    const r = await POST(pedido(VALIDO) as never);
    expect(r.status).toBe(201);
    expect(r.headers.get("access-control-allow-origin")).toBe(SITE);
    const corpo = (await r.json()) as { data: { protocolo: string } };
    expect(corpo.data.protocolo).toBe("OSY-20261213-ABCDEF12");
    const entrada = h.processar.mock.calls[0]![0] as { dados: Record<string, unknown>; fonte: Record<string, unknown> };
    expect(entrada.dados.telefone).toBe("+5555999990000");
    expect(entrada.dados.email).toBe("maria@exemplo.com");
    expect(entrada.fonte).toEqual({ id: FONTE, organizationId: ORG, pathToken: CHAVE });
  });

  it("403 para origem fora da lista, sem efeito", async () => {
    const { POST } = await rota();
    const r = await POST(pedido(VALIDO, { origin: "https://mal.example" }) as never);
    expect(r.status).toBe(403);
    expect(h.processar).not.toHaveBeenCalled();
  });

  it("preflight: 204 com os cabeçalhos para a origem permitida, 403 para as outras", async () => {
    const { OPTIONS } = await rota();
    const bom = await OPTIONS(new Request("https://x/", { method: "OPTIONS", headers: { origin: SITE } }) as never);
    expect(bom.status).toBe(204);
    expect(bom.headers.get("access-control-allow-headers")).toContain("X-Osys-Chave");
    const ruim = await OPTIONS(new Request("https://x/", { method: "OPTIONS", headers: { origin: "https://y.com" } }) as never);
    expect(ruim.status).toBe(403);
  });

  it("401 sem chave, com chave curta ou de fonte inativa/inexistente", async () => {
    const { POST } = await rota();
    expect((await POST(pedido(VALIDO, { "x-osys-chave": "" }) as never)).status).toBe(401);
    expect((await POST(pedido(VALIDO, { "x-osys-chave": "outra-chave-qualquer" }) as never)).status).toBe(401);
    h.tabelas.webhook_sources![0]!.is_active = false;
    expect((await POST(pedido(VALIDO) as never)).status).toBe(401);
    expect(h.processar).not.toHaveBeenCalled();
  });

  it("422 sem consentimento, com telefone ou e-mail inválido, ou campo desconhecido", async () => {
    const { POST } = await rota();
    for (const ruim of [
      { ...VALIDO, consentimento: false },
      { ...VALIDO, consentimento: undefined },
      { ...VALIDO, telefone: "1234" },
      { ...VALIDO, email: "nao-e-email" },
      { ...VALIDO, data_hora: "amanhã" },
      { ...VALIDO, campo_extra: "x" },
    ]) {
      const r = await POST(pedido(ruim, { "x-teste-ip": `198.51.100.${Math.floor(Math.random() * 200)}` }) as never);
      expect(r.status).toBe(422);
    }
    expect(h.processar).not.toHaveBeenCalled();
  });

  it("400 para JSON quebrado e 413 para corpo grande", async () => {
    const { POST } = await rota();
    expect((await POST(pedido("{nao json") as never)).status).toBe(400);
    expect((await POST(pedido({ ...VALIDO, descricao: "x".repeat(40_000) }) as never)).status).toBe(413);
  });

  it("armadilha preenchida: 201 de fachada e NENHUM efeito", async () => {
    const { POST } = await rota();
    const r = await POST(pedido({ ...VALIDO, website: "http://spam" }) as never);
    expect(r.status).toBe(201);
    expect(((await r.json()) as { data: { status: string } }).data.status).toBe("recebido");
    expect(h.processar).not.toHaveBeenCalled();
  });

  it("429 depois de 10 envios por minuto do mesmo IP", async () => {
    const { POST } = await rota();
    for (let i = 0; i < 10; i += 1) expect((await POST(pedido(VALIDO) as never)).status).toBe(201);
    const r = await POST(pedido(VALIDO) as never);
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
  });

  it("429 depois de 60 envios por minuto da mesma chave, mesmo trocando de IP", async () => {
    const { POST } = await rota();
    for (let i = 0; i < 60; i += 1) {
      expect((await POST(pedido(VALIDO, { "x-teste-ip": `198.51.100.${i}` }) as never)).status).toBe(201);
    }
    expect((await POST(pedido(VALIDO, { "x-teste-ip": "198.51.100.250" }) as never)).status).toBe(429);
  });

  it("idempotência: mesma chave + mesmo corpo = replay sem reexecutar; corpo diferente = 409", async () => {
    const { POST } = await rota();
    const chave = { "idempotency-key": "f63-teste-0001" };
    const a = await POST(pedido(VALIDO, chave) as never);
    expect(a.status).toBe(201);
    const b = await POST(pedido(VALIDO, chave) as never);
    expect(b.status).toBe(201);
    expect(b.headers.get("idempotent-replayed")).toBe("true");
    const [ja, jb] = (await Promise.all([a.json(), b.json()])) as Array<{ data: unknown }>;
    expect(jb!.data).toEqual(ja!.data);
    expect(h.processar).toHaveBeenCalledTimes(1);
    const c = await POST(pedido({ ...VALIDO, descricao: "Outra demanda diferente." }, chave) as never);
    expect(c.status).toBe(409);
    expect(h.processar).toHaveBeenCalledTimes(1);
  });

  it("400 para Idempotency-Key fora do formato", async () => {
    const { POST } = await rota();
    expect((await POST(pedido(VALIDO, { "idempotency-key": "x" }) as never)).status).toBe(400);
  });

  it("captação recusada vira 422, sem 500", async () => {
    const { FalhaNaCaptacao } = await import("@/lib/osystems/site/processar");
    h.processar.mockRejectedValueOnce(new FalhaNaCaptacao(400, "sem_campo"));
    const { POST } = await rota();
    expect((await POST(pedido(VALIDO) as never)).status).toBe(422);
  });
});
