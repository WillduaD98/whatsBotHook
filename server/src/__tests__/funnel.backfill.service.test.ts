// Acomodo inicial del embudo (spec-14 A1, regla 3 y Inventario A1), las piezas del service que usa el script
// scripts/backfill-funnel-stages.ts (el script se conecta a Mongo al importarse; no se carga aquí). El conteo en seco y
// la etapa de cada desenlace están en funnel.mapper.test.ts. Frontera falsa: setup/funnel.setup.ts y
// setup/funnelRoutes.setup.ts (proyecto vitest "embudo"). Esperados desde spec-14:
// - El acomodo "no borra nada y se puede correr dos veces sin efecto": escribe con $setOnInsert y a quien ya está no
//   lo toca; el historial lo registra MIGRACION.
// - Los clientes no entran (regla 1, P6, "clienteVerificado cuenta como cliente"): ClienteCredito activo o no
//   (`existsClienteCredito`, sin el filtro `activo`, con la misma normalización del waId; D2), o una conversación
//   verificada.
import { describe, expect, it } from 'vitest';
import { isFunnelClienteWaId, isInFunnel, placeInFunnel } from '../services/funnel.service.js';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';

const WAID = '525512345678';
const ENTERED = new Date('2026-12-01T10:00:00.000Z');
const MIGRATION = { kind: 'MIGRACION' } as const;

describe('placeInFunnel · acomoda a un prospecto que ya existía (actor MIGRACION, como lo llama el script)', () => {
  it('no estaba → upsert por waId solo con $setOnInsert, historial a nombre de MIGRACION con la misma fecha → true', async () => {
    const placement = { stage: 'PERDIDO' as const, lostReason: 'SIN_COBERTURA' as const, stageBeforeLost: 'CALIFICANDO' as const };
    expect(await placeInFunnel({ waId: WAID, placement, enteredAt: ENTERED, actor: MIGRATION })).toBe(true);
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([
      [{ waId: WAID }, { $setOnInsert: { ...placement, stageEnteredAt: ENTERED } }, { upsert: true }]
    ]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([
      [{ waId: WAID, from: undefined, to: 'PERDIDO', lostReason: 'SIN_COBERTURA', actor: { kind: 'MIGRACION' }, at: ENTERED }]
    ]);
  });

  it('ya estaba (segunda corrida) → no se crea nada ni se escribe historial → false', async () => {
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 0, upsertedCount: 0 });
    expect(await placeInFunnel({ waId: WAID, placement: { stage: 'CALIFICANDO' }, enteredAt: ENTERED, actor: MIGRATION })).toBe(false);
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });
});

describe('isInFunnel / isFunnelClienteWaId', () => {
  it('isInFunnel: hay documento por waId → true; no hay → false', async () => {
    expect(await isInFunnel({ waId: WAID })).toBe(false);
    funnelDb.leadExists.mockResolvedValue({ _id: 'lead' });
    expect(await isInFunnel({ waId: WAID })).toBe(true);
    expect(funnelDb.leadExists).toHaveBeenCalledWith({ waId: WAID });
  });

  it('busca en ClienteCredito sin el filtro activo y con el waId normalizado ("521…" → "52…")', async () => {
    funnelBoardDb.clienteCredito.exists.mockResolvedValue({ _id: 'cliente' });
    expect(await isFunnelClienteWaId({ waId: ' 5215512345678 ' })).toBe(true);
    expect(funnelBoardDb.clienteCredito.exists).toHaveBeenCalledWith({ waId: WAID });
  });

  it('conversación verificada (clienteVerificado true) → cliente', async () => {
    funnelBoardDb.conversation.exists.mockResolvedValue({ _id: 'conversacion' });
    expect(await isFunnelClienteWaId({ waId: WAID })).toBe(true);
    expect(funnelBoardDb.conversation.exists).toHaveBeenCalledWith({ waId: WAID, clienteVerificado: true });
  });

  it('ni en ClienteCredito ni verificada → no es cliente', async () => {
    expect(await isFunnelClienteWaId({ waId: WAID })).toBe(false);
  });
});
