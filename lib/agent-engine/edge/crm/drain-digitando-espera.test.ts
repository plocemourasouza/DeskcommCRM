import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type pg from 'pg';

const elegibilidade = vi.hoisted(() => ({ permite: true }));
vi.mock('@/lib/ai/elegibilidade/consulta-pg', () => ({
  decidirElegibilidadeDaConversa: vi.fn(async () => ({
    permite: elegibilidade.permite,
    motivo: elegibilidade.permite ? 'gate_aberto' : 'conversa_silenciada',
  })),
}));

import { agendarDigitandoDaEspera, type DrainKnobs } from './drain';

/**
 * "digitando…" na espera antes do turno (pedido de 29/11/2026): acende quando a
 * mensagem passa de 10 s sem resposta, SÓ enquanto o turno ainda vai acontecer.
 */

const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() } as never;
let statusDoJob: string;
let idadeMs: number;

function pool(): pg.Pool {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('from job_queue')) return { rows: [{ status: statusDoJob }] };
    if (sql.includes('from messages')) return { rows: [{ idade_ms: String(idadeMs) }] };
    return { rows: [] };
  });
  return { query } as unknown as pg.Pool;
}

function knobs(sinalizar: DrainKnobs['sinalizarDigitando']): DrainKnobs {
  return {
    batchSize: 10, intervalMs: 0, idleIntervalMs: 0, debounceMs: 0, reapTimeoutMs: 60000,
    sinalizarDigitando: sinalizar,
  };
}

let seq = 0;
function espera() {
  seq += 1;
  return {
    organizationId: 'org1',
    conversationId: 'conv1',
    inboundMessageId: 'msg1',
    jobId: `job-${seq}`,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  statusDoJob = 'pending';
  idadeMs = 2_000;
  elegibilidade.permite = true;
});
afterEach(() => {
  vi.useRealTimers();
});

it('acende quando a mensagem completa 10 s e renova a cada 10 s enquanto o turno espera', async () => {
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(7_900);
  expect(sinalizar).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(sinalizar).toHaveBeenCalledTimes(1);
  expect(sinalizar).toHaveBeenCalledWith('org1', 'conv1');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(sinalizar).toHaveBeenCalledTimes(2);
});

it('para quando o turno começa (o próprio turno assume o indicador)', async () => {
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(8_100);
  expect(sinalizar).toHaveBeenCalledTimes(1);
  statusDoJob = 'running';
  await vi.advanceTimersByTimeAsync(30_000);
  expect(sinalizar).toHaveBeenCalledTimes(1);
});

it('não acende com a conversa pausada (silenciada pelo celular, dono humano, force_human)', async () => {
  elegibilidade.permite = false;
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sinalizar).not.toHaveBeenCalled();
});

it('apaga se a conversa for pausada no meio da espera', async () => {
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(8_100);
  expect(sinalizar).toHaveBeenCalledTimes(1);
  elegibilidade.permite = false;
  await vi.advanceTimersByTimeAsync(30_000);
  expect(sinalizar).toHaveBeenCalledTimes(1);
});

it('não acende se o turno já terminou ou morreu', async () => {
  statusDoJob = 'done';
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sinalizar).not.toHaveBeenCalled();
});

it('mensagem que já chegou com mais de 10 s acende na hora', async () => {
  idadeMs = 15_000;
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(10);
  expect(sinalizar).toHaveBeenCalledTimes(1);
});

it('rajada coalescida no mesmo job não empilha sinais', async () => {
  const sinalizar = vi.fn(async () => {});
  const e = espera();
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, e);
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, e);
  await vi.advanceTimersByTimeAsync(8_100);
  expect(sinalizar).toHaveBeenCalledTimes(1);
});

it('respeita o teto de 60 s de espera', async () => {
  const sinalizar = vi.fn(async () => {});
  agendarDigitandoDaEspera(pool(), knobs(sinalizar), log, espera());
  await vi.advanceTimersByTimeAsync(120_000);
  expect(sinalizar.mock.calls.length).toBeLessThanOrEqual(6);
});

it('sem canal de presença configurado é NOOP', async () => {
  const p = pool();
  agendarDigitandoDaEspera(p, knobs(undefined), log, espera());
  await vi.advanceTimersByTimeAsync(60_000);
  expect((p.query as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
});
