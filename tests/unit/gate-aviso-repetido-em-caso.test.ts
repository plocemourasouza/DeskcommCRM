import { describe, expect, it } from "vitest";
import {
  BEFORE_SEND_GATES,
  avisoRepetidoEmCasoGate,
  type GateContext,
} from "@/lib/agent-engine/guardrails/before-send";

/**
 * Conversa de teste de 29/11/2026: a agenda falhava do nosso lado, e cada resposta do
 * responsável a um caso virava "tentar de novo, falhar, avisar o cliente, abrir outro
 * caso". Foram 6 avisos sem novidade ao cliente em 50 minutos. O gate corta o aviso
 * quando o turno de resposta de caso termina abrindo outro caso.
 */
function ctx(parcial: Partial<GateContext>): GateContext {
  return { body: "Gilberto, tudo encaminhado! A equipe confirma o horário.", openedCaseThisTurn: false, ...parcial } as GateContext;
}

describe("avisoRepetidoEmCasoGate", () => {
  it("barra o aviso quando a resposta de caso termina abrindo outro caso", () => {
    const v = avisoRepetidoEmCasoGate.evaluate(ctx({ respostaDeCaso: true, openedCaseThisTurn: true }));
    expect(v.pass).toBe(false);
    if (!v.pass) {
      expect(v.code).toBe("aviso_repetido_em_caso");
      expect(v.reason).toContain("Encerre o turno sem mensagem ao cliente");
    }
  });

  it("deixa passar a resposta de caso que concluiu sem abrir outro caso (a novidade sai)", () => {
    expect(avisoRepetidoEmCasoGate.evaluate(ctx({ respostaDeCaso: true, openedCaseThisTurn: false })).pass).toBe(true);
  });

  it("não mexe no turno comum: o cliente escreveu e o agente abriu o primeiro caso", () => {
    expect(avisoRepetidoEmCasoGate.evaluate(ctx({ openedCaseThisTurn: true })).pass).toBe(true);
    expect(avisoRepetidoEmCasoGate.evaluate(ctx({ respostaDeCaso: false, openedCaseThisTurn: true })).pass).toBe(true);
  });

  it("roda logo depois do stop, antes de qualquer espera de pacing", () => {
    const nomes = BEFORE_SEND_GATES.map((g) => g.name);
    expect(nomes.indexOf("aviso_repetido_em_caso")).toBe(nomes.indexOf("stop") + 1);
    expect(nomes.indexOf("aviso_repetido_em_caso")).toBeLessThan(nomes.indexOf("pacing"));
  });
});
