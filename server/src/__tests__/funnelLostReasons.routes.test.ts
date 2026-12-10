// Motivo de perdido "No cumplió condiciones" (spec-38): lo pone el equipo con "Mover a…" (POST /api/funnel/:id/move),
// igual que los demás motivos del panel. Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router,
// flow, service y mappers corren reales. Esperados desde el spec ("Qué se agrega", "Reglas: Tests" y "Bordes"):
// - "Mover a…" con NO_CUMPLE_CONDICIONES → Perdido con ese motivo y la etapa de donde venía (`stageBeforeLost`), con el
//   historial del usuario del token; no se manda mensaje al cliente;
// - su columna va en Perdido justo después de "Rechazado en Buró".
import { describe, expect, it } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';

describe('"Mover a…" → Perdido · No cumplió condiciones (spec-38)', () => {
  it('desde Solicitud completa → Perdido con ese motivo y de dónde venía; historial del panel; sin mensaje al cliente', async () => {
    const before = leadAt({ stage: 'SOLICITUD_COMPLETA' });
    const after = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });

    const json = { from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES' };
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).card).toMatchObject({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', allowedMoves: ['SOLICITUD_COMPLETA'] });
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'SOLICITUD_COMPLETA' },
      { $set: { stage: 'PERDIDO', stageEnteredAt: expect.any(Date), lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES',
      actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: expect.any(Date)
    }]]);
    expect(funnelBoardDb.sendText).not.toHaveBeenCalled();
  });

  it('GET /api/funnel?tab=perdidos → la tarjeta cae en su columna, justo después de "Rechazado en Buró"', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' });
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'NO_CUMPLE_CONDICIONES', count: 1, leads: [lost] }]);
    const columns: { key: string; count: number }[] = JSON.parse((await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' })).text).columns;
    const keys = columns.map((column) => column.key);
    expect(keys.slice(keys.indexOf('RECHAZADO_BURO'), keys.indexOf('RECHAZADO_BURO') + 2)).toStrictEqual(['RECHAZADO_BURO', 'NO_CUMPLE_CONDICIONES']);
    expect(columns.find((column) => column.key === 'NO_CUMPLE_CONDICIONES')?.count).toBe(1);
  });
});
