// Preparación y revisión de los movimientos automáticos del embudo (spec-14 A1), compartidas por los tests del flujo
// de prospectos y de "cita confirmada" en el panel. Leen y preparan la BD falsa de helpers/funnelDbMocks.ts.
import { expect } from 'vitest';
import { funnelDb } from './funnelDbMocks.js';
import { LEAD_ID } from './funnelFixtures.js';
import type { ExpectBotMovedInput, GivenLeadInput } from './funnelTest.types.js';
import { Types } from 'mongoose';

/** El bot encuentra a esa persona en el embudo y la escritura condicional de la etapa gana. */
export function givenLead(input: GivenLeadInput): void {
  funnelDb.leadFoundLean.mockResolvedValue(input.lead);
  funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
}

/**
 * Se movió UNA vez: lectura por teléfono, escritura condicional a la etapa leída y su entrada en el historial con la
 * misma hora que la etapa.
 */
export function expectBotMoved(input: ExpectBotMovedInput): void {
  const { waId, from, to, lostReason, stageBeforeLost, actor } = input;
  expect(funnelDb.leadFindOne).toHaveBeenCalledWith({ waId });
  const update = to === 'PERDIDO'
    ? { $set: { stage: to, stageEnteredAt: expect.any(Date), lostReason, stageBeforeLost } }
    : { $set: { stage: to, stageEnteredAt: expect.any(Date) }, $unset: { lostReason: 1, stageBeforeLost: 1 } };
  expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[{ _id: new Types.ObjectId(LEAD_ID), stage: from }, update]]);
  // spec-39 (cambio declarado, decisión 5): las llaves `undefined` ya no viajan; en Mongo se guarda lo mismo.
  const reason = lostReason === undefined ? {} : { lostReason };
  expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{ waId, from, to, ...reason, actor, at: expect.any(Date) }]]);
}

/** No se movió la etapa ni se escribió el historial. */
export function expectNotMoved(): void {
  expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  expect(funnelDb.historyCreate).not.toHaveBeenCalled();
}
