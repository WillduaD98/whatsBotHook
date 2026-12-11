// Regresar una cita agendada desde el embudo (spec-45, "Propuesta" 1 y "Decisiones… Regresar"), por HTTP con el
// router real. Frontera falsa: setup/funnel.setup.ts, setup/funnelRoutes.setup.ts y el encolado del evento a Meta
// (`enqueueLeadSubmittedSafely`, cuyas dos ramas de la llave {leadId}:LeadSubmitted —SENT/PENDING no cambia,
// FAILED/EXPIRED se reactiva— están fijadas en metaEventsOutbox.service.test.ts). Esperados:
// - "Mover a…" de CITA_AGENDADA a SOLICITUD_COMPLETA quita la cita: escritura condicional a una cita confirmada (paso
//   DONE, CITA_CONFIRMADA) que la deja POR_CONFIRMAR (paso AWAITING_VISIT) sin día, quién ni cuándo; aunque el día ya
//   haya pasado; sin solicitud no hace nada; al cliente no se le manda nada;
// - otros movimientos desde CITA_AGENDADA no tocan la cita;
// - una falla de la BD después del movimiento → 500;
// - volver a entrar a SOLICITUD_COMPLETA encola con el MISMO leadId (la misma llave: un solo LeadSubmitted).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { enqueue } = vi.hoisted(() => ({ enqueue: vi.fn((_input: object) => Promise.resolve()) }));
vi.mock('../services/metaEventsOutbox.service.js', () => ({ enqueueLeadSubmittedSafely: enqueue, readLeadMetaEvents: () => Promise.resolve([]) }));

import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { ScheduledLeadMoveInput } from './helpers/funnelTest.types.js';

const MOVE_PATH = `/funnel/${LEAD_ID}/move`;
const MOVED = { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
const UNDO_WRITE = [
  { waId: LEAD_WAID, step: 'DONE', outcome: 'CITA_CONFIRMADA' },
  { $set: { step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' }, $unset: { visitDate: 1, confirmedBy: 1, confirmedAt: 1 } }
];
const BACK_TO_SUBMITTED = { from: 'CITA_AGENDADA', to: 'SOLICITUD_COMPLETA' };

/** La tarjeta en Cita agendada y, después de moverla, en la etapa destino. */
function givenScheduledLeadMovesTo(input: ScheduledLeadMoveInput): void {
  funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'CITA_AGENDADA' })).mockResolvedValueOnce(leadAt({ stage: input.stage }));
  funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
}

beforeEach(() => {
  enqueue.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('regresar de Cita agendada a Solicitud completa', () => {
  it('→ 200; la solicitud vuelve a POR_CONFIRMAR sin día, quién ni cuándo (escritura condicional a una cita confirmada)', async () => {
    givenScheduledLeadMovesTo({ stage: 'SOLICITUD_COMPLETA' });
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED });
    expect(result.status).toBe(200);
    expect(funnelBoardDb.prospectUpdateOne.mock.calls).toStrictEqual([UNDO_WRITE]);
  });

  it('la escritura no mira el día: aplica aunque la cita ya haya pasado', async () => {
    givenScheduledLeadMovesTo({ stage: 'SOLICITUD_COMPLETA' });
    await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED });
    expect(funnelBoardDb.prospectUpdateOne.mock.calls[0]?.[0]).not.toHaveProperty('visitDate');
  });

  it('sin solicitud o sin cita (la condicional no encuentra nada) → 200 igual', async () => {
    givenScheduledLeadMovesTo({ stage: 'SOLICITUD_COMPLETA' });
    funnelBoardDb.prospectUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    expect((await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED })).status).toBe(200);
  });

  it('al cliente no se le manda nada', async () => {
    givenScheduledLeadMovesTo({ stage: 'SOLICITUD_COMPLETA' });
    await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED });
    expect([funnelBoardDb.sendText.mock.calls, funnelBoardDb.messageCreate.mock.calls]).toStrictEqual([[], []]);
  });

  it('falla la BD al quitar la cita (después del movimiento) → 500', async () => {
    givenScheduledLeadMovesTo({ stage: 'SOLICITUD_COMPLETA' });
    funnelBoardDb.prospectUpdateOne.mockRejectedValue(new Error('Mongo caído'));
    expect((await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED })).status).toBe(500);
  });

  it('volver a Solicitud completa encola con el mismo leadId (misma llave {leadId}:LeadSubmitted: un solo evento)', async () => {
    const before = leadAt({ stage: 'CITA_AGENDADA' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED });
    expect(enqueue.mock.calls).toStrictEqual([[{ leadId: before._id, waId: LEAD_WAID, at: expect.any(Date) }]]);
  });

  it('el movimiento pierde (otra etapa) → 409 y la cita no se toca', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'EN_ANALISIS' }));
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: BACK_TO_SUBMITTED });
    expect([result.status, funnelBoardDb.prospectUpdateOne.mock.calls]).toStrictEqual([409, []]);
  });
});

describe('otros movimientos desde Cita agendada no tocan la cita', () => {
  it('adelante a En análisis → la solicitud no se toca', async () => {
    givenScheduledLeadMovesTo({ stage: 'EN_ANALISIS' });
    expect((await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { from: 'CITA_AGENDADA', to: 'EN_ANALISIS' } })).status).toBe(200);
    expect(funnelBoardDb.prospectUpdateOne).not.toHaveBeenCalled();
  });

  it('a Perdido (Desistió) → la solicitud no se toca', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'CITA_AGENDADA' }))
      .mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { from: 'CITA_AGENDADA', to: 'PERDIDO', lostReason: 'DESISTIO' } });
    expect(funnelBoardDb.prospectUpdateOne).not.toHaveBeenCalled();
  });
});
