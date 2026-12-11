// "Mover a…" → Crédito colocado con el monto autorizado y la frecuencia (spec-46), por HTTP con el router real.
// Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router, controller, services y mappers corren
// reales. Esperados desde el spec y las respuestas del Arquitecto:
// - se guardan en la tarjeta en la MISMA escritura condicional del movimiento; si pierde, no se guarda nada;
// - sin los dos → 400 sin escribir; volver a colocar sobrescribe; no se le manda nada al cliente (notice null);
// - la ficha trae `placed` { amount, frequency } mientras existan (aunque ya no esté en Colocado); el tablero no.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';

const MOVE_PATH = `/funnel/${LEAD_ID}/move`;
const MOVED = { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
const LOST_RACE = { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
const PLACE = { from: 'APROBADO', to: 'CREDITO_COLOCADO', placedAmount: 15000, placedFrequency: 'SEMANAL' };
const PLACED_LEAD = { ...leadAt({ stage: 'CREDITO_COLOCADO' }), placedAmount: 15000, placedFrequency: 'SEMANAL' as const };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('"Mover a…" Crédito colocado', () => {
  it('con los dos datos → 200; monto y frecuencia en la misma escritura condicional; historial del panel; notice null', async () => {
    const before = leadAt({ stage: 'APROBADO' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(PLACED_LEAD);
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: PLACE });
    expect([result.status, JSON.parse(result.text).notice]).toStrictEqual([200, null]);
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'APROBADO' },
      { $set: { stage: 'CREDITO_COLOCADO', stageEnteredAt: expect.any(Date), placedAmount: 15000, placedFrequency: 'SEMANAL' }, $unset: { lostReason: 1, stageBeforeLost: 1 } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'APROBADO', to: 'CREDITO_COLOCADO', actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: expect.any(Date)
    }]]);
    expect(funnelBoardDb.sendText).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'sin ninguno', json: { from: 'APROBADO', to: 'CREDITO_COLOCADO' } },
    { label: 'sin frecuencia', json: { from: 'APROBADO', to: 'CREDITO_COLOCADO', placedAmount: 15000 } },
    { label: 'monto 500001', json: { ...PLACE, placedAmount: 500001 } }
  ])('$label → 400 datos inválidos, sin leer ni escribir', async ({ json }) => {
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json });
    expect([result.status, JSON.parse(result.text).code]).toStrictEqual([400, 'DATOS_INVALIDOS']);
    expect([funnelDb.leadUpdateOne.mock.calls, funnelDb.historyCreate.mock.calls]).toStrictEqual([[], []]);
  });

  it('otro la movió entre la lectura y la escritura (la condicional no gana) → 409; nada guardado ni historial', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'APROBADO' }));
    funnelDb.leadUpdateOne.mockResolvedValue(LOST_RACE);
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: PLACE });
    expect(result.status).toBe(409);
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });

  it('volver a colocar (de Perdido) con otros datos → los sobrescribe en la misma escritura', async () => {
    const before = { ...leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CREDITO_COLOCADO' }), placedAmount: 15000, placedFrequency: 'SEMANAL' as const };
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce({ ...PLACED_LEAD, placedAmount: 20000, placedFrequency: 'DIARIO' });
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    const json = { from: 'PERDIDO', to: 'CREDITO_COLOCADO', placedAmount: 20000, placedFrequency: 'DIARIO' };
    expect((await funnelRequest({ method: 'POST', path: MOVE_PATH, json })).status).toBe(200);
    expect(funnelDb.leadUpdateOne.mock.calls[0]?.[1]).toMatchObject({ $set: { stage: 'CREDITO_COLOCADO', placedAmount: 20000, placedFrequency: 'DIARIO' } });
  });

  it('salir de Colocado a Aprobado → la escritura no toca el monto ni la frecuencia', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(PLACED_LEAD).mockResolvedValueOnce({ ...PLACED_LEAD, stage: 'APROBADO' });
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED);
    expect((await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { from: 'CREDITO_COLOCADO', to: 'APROBADO' } })).status).toBe(200);
    expect(JSON.stringify(funnelDb.leadUpdateOne.mock.calls)).not.toMatch(/placed/);
  });
});

describe('la ficha y el tablero', () => {
  it('la ficha de una tarjeta que ya salió de Colocado → placed con el monto y la frecuencia', async () => {
    funnelDb.leadByIdLean.mockResolvedValue({ ...PLACED_LEAD, stage: 'APROBADO' });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.placed).toStrictEqual({ amount: 15000, frequency: 'SEMANAL' });
  });

  it('el tablero (GET /api/funnel) no trae el monto ni la frecuencia', async () => {
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CREDITO_COLOCADO', count: 1, leads: [PLACED_LEAD] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    // La tarjeta sí sale en el tablero (con su id), pero sin el monto ni la frecuencia.
    expect([result.status, result.text.includes(LEAD_ID)]).toStrictEqual([200, true]);
    expect(result.text).not.toMatch(/placed|15000|SEMANAL/);
  });
});
