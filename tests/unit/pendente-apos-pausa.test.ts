import { describe, expect, it } from "vitest";

import { IDADE_MAXIMA_DA_PENDENTE_MS, mensagemPendente } from "@/lib/escalacao/pendente-apos-pausa";

const AGORA = Date.parse("2026-12-01T15:00:00Z");

describe("mensagemPendente", () => {
  it("última mensagem do cliente e recente: devolve o id", () => {
    expect(mensagemPendente({ id: "m1", direction: "inbound", created_at: "2026-12-01T14:40:00Z" }, AGORA)).toBe("m1");
  });

  it("última mensagem é nossa (alguém respondeu): nada a fazer", () => {
    expect(mensagemPendente({ id: "m2", direction: "outbound", created_at: "2026-12-01T14:59:00Z" }, AGORA)).toBeNull();
  });

  it("conversa sem mensagem: nada a fazer", () => {
    expect(mensagemPendente(null, AGORA)).toBeNull();
  });

  it("mensagem do cliente velha demais: não retoma", () => {
    const velha = new Date(AGORA - IDADE_MAXIMA_DA_PENDENTE_MS - 60_000).toISOString();
    expect(mensagemPendente({ id: "m3", direction: "inbound", created_at: velha }, AGORA)).toBeNull();
  });

  it("data ilegível: não retoma", () => {
    expect(mensagemPendente({ id: "m4", direction: "inbound", created_at: "x" }, AGORA)).toBeNull();
  });
});
