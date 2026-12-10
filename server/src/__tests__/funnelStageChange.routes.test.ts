// Los cambios de etapa y el disparo de `LeadSubmitted` (spec-17 C1). Frontera falsa: setup/funnel.setup.ts,
// setup/funnelRoutes.setup.ts y el encolado (`enqueueLeadSubmittedSafely`, fijado en metaEventsOutbox.service.test.ts);
// funnel.service, router y errorHandler reales. Esperados:
// - spec-14 A1 e Inventario A1: `recordFunnelStageChange` crea la entrada del historial (sin el `leadId`); si falla,
//   el error sube. Panel: escritura condicional y UNA entrada de historial. Bot: si falla, no lanza y loguea solo `to`.
// - spec-17 C1 punto 3: el disparo va en `recordFunnelStageChange`, la única puerta: al ENTRAR a SOLICITUD_COMPLETA,
//   del bot o del panel, se encola con el `leadId`, el teléfono y el momento del cambio. "Inventario C1" (2): la
//   migración no encola; (4): el bot colocando directo en SOLICITUD_COMPLETA sí. "Precisiones": las respuestas de hoy no
//   cambian (si falla el historial, 500 como antes, y no se encola).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { enqueue } = vi.hoisted(() => ({ enqueue: vi.fn((_input: object) => Promise.resolve()) }));
// La ficha que devuelve "Mover a…" lee los eventos a Meta del lead (spec-17 C1b): aquí, sin eventos.
vi.mock('../services/metaEventsOutbox.service.js', () => ({ enqueueLeadSubmittedSafely: enqueue, readLeadMetaEvents: () => Promise.resolve([]) }));

import { moveFunnelStageByBotSafely, placeInFunnel, recordFunnelStageChange } from '../services/funnel.service.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const MOVED = { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };

const LEAD_OID = new Types.ObjectId(LEAD_ID);

beforeEach(() => {
  enqueue.mockClear();
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('recordFunnelStageChange · la única puerta del historial', () => {
  const change = { waId: LEAD_WAID, from: 'CALIFICANDO' as const, to: 'SOLICITUD_COMPLETA' as const, lostReason: undefined, actor: { kind: 'BOT' as const }, at: AT };

  it('crea la entrada del historial sin el leadId y, al entrar a SOLICITUD_COMPLETA, encola LeadSubmitted', async () => {
    await recordFunnelStageChange({ ...change, leadId: LEAD_OID });
    // spec-39 (cambio declarado, decisión 5): las llaves `undefined` ya no viajan; en Mongo se guarda lo mismo.
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{ waId: LEAD_WAID, from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', actor: { kind: 'BOT' }, at: AT }]]);
    expect(enqueue.mock.calls).toStrictEqual([[{ leadId: LEAD_OID, waId: LEAD_WAID, at: AT }]]);
  });

  it.each([
    ['a otra etapa', { to: 'CITA_AGENDADA' as const }],
    ['la migración la coloca en SOLICITUD_COMPLETA', { from: undefined, actor: { kind: 'MIGRACION' as const } }]
  ])('%s → historial, sin encolar', async (_label, override) => {
    await recordFunnelStageChange({ ...change, ...override, leadId: LEAD_OID });
    expect([funnelDb.historyCreate.mock.calls.length, enqueue.mock.calls.length]).toStrictEqual([1, 0]);
  });

  it('falla la BD → el error sube (quien la llama decide) y no se encola', async () => {
    funnelDb.historyCreate.mockRejectedValue(new Error('Mongo caído'));
    await expect(recordFunnelStageChange({ ...change, leadId: LEAD_OID })).rejects.toThrow('Mongo caído');
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('panel → SOLICITUD_COMPLETA', () => {
  it('"Mover a…" de CALIFICANDO a SOLICITUD_COMPLETA → escritura condicional, una entrada de historial del panel; AdReferral no se toca', async () => {
    const before = leadAt({ stage: 'CALIFICANDO' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);

    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA' } });

    expect(result.status).toBe(200);
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'CALIFICANDO' },
      { $set: { stage: 'SOLICITUD_COMPLETA', stageEnteredAt: expect.any(Date) }, $unset: { lostReason: 1, stageBeforeLost: 1 } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: expect.any(Date)
    }]]);
    expect(funnelDb.referralUpdateOne).not.toHaveBeenCalled();
    expect(enqueue.mock.calls).toStrictEqual([[{ leadId: before._id, waId: LEAD_WAID, at: expect.any(Date) }]]);
  });

  it('el historial falla después de mover → 500 (el error del historial sube)', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    funnelDb.historyCreate.mockRejectedValue(new Error('Mongo caído'));
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA' } });
    expect(result.status).toBe(500);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('bot → SOLICITUD_COMPLETA (moveFunnelStageByBotSafely)', () => {
  it('mueve y deja una entrada de historial del bot', async () => {
    funnelDb.leadFoundLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    await moveFunnelStageByBotSafely({ waId: LEAD_WAID, to: 'SOLICITUD_COMPLETA', actor: { kind: 'BOT' } });
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', actor: { kind: 'BOT' }, at: expect.any(Date)
    }]]);
    expect(enqueue.mock.calls).toStrictEqual([[{ leadId: LEAD_OID, waId: LEAD_WAID, at: expect.any(Date) }]]);
  });

  it('el bot la coloca directo en SOLICITUD_COMPLETA (no estaba en el embudo) → encola con el id que creó el upsert', async () => {
    const created = new Types.ObjectId();
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: created });
    expect(await placeInFunnel({ waId: LEAD_WAID, placement: { stage: 'SOLICITUD_COMPLETA' }, enteredAt: AT, actor: { kind: 'BOT' } })).toBe(true);
    expect(enqueue.mock.calls).toStrictEqual([[{ leadId: created, waId: LEAD_WAID, at: AT }]]);
  });

  it('falla el historial → no lanza; warn con la etapa a la que iba, sin teléfono', async () => {
    funnelDb.leadFoundLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    funnelDb.historyCreate.mockRejectedValue(new Error('Mongo caído'));
    await expect(moveFunnelStageByBotSafely({ waId: LEAD_WAID, to: 'SOLICITUD_COMPLETA', actor: { kind: 'BOT' } })).resolves.toBeUndefined();
    const [line] = loggedLinesAt({ level: 'warn' });
    expect(line).toMatchObject({ module: 'funnel', to: 'SOLICITUD_COMPLETA' });
    expect(JSON.stringify(line)).not.toContain(LEAD_WAID);
  });
});
