// "Cita confirmada" desde el panel mueve el embudo (spec-14 A1): POST /api/prospects/:id/confirm con la frontera de
// setup/panelProspect.setup.ts y setup/funnel.setup.ts; ruta, auth, service, flujo y funnel.service corren reales.
// Esperados desde spec-14:
// - A1: "cita confirmada en el panel → Cita agendada", con quien lo hizo del token ("usuario del panel, con su id del
//   token, nunca del cliente"; Inventario A1: el actor del panel es el `username` del token).
// - Inventario A1: CITA_AGENDADA se mueve después de C2; si C2 se revierte, la etapa nunca cambió.
// - "El cambio de etapa no frena ni rompe la respuesta" (A1): si el embudo falla, la confirmación responde igual.
import { describe, expect, it } from 'vitest';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { expectBotMoved, expectNotMoved, givenLead } from './helpers/funnelExpectations.js';
import { leadAt } from './helpers/funnelFixtures.js';
import { panelProspectDb } from './helpers/panelProspectDbMocks.js';
import { confirmedAs, LAST_MESSAGE_ALMOST_24H, NOW_FRIDAY_NOON_MX, PROSPECT_ID } from './helpers/panelProspectFixtures.js';
import { confirmRequest, givenConfirmable, givenNow, PANEL_USER } from './helpers/panelProspectHarness.js';
import { AWAITING_VISIT, PROSPECT_WAID } from './helpers/prospectSeeds.js';

/** Una solicitud por confirmar dentro de la ventana, cuya escritura condicional gana. */
function givenConfirmationWins(): void {
  givenNow({ iso: NOW_FRIDAY_NOON_MX });
  givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
  panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));
}

describe('POST /api/prospects/:id/confirm · embudo', () => {
  it('C2 sale → SOLICITUD_COMPLETA pasa a CITA_AGENDADA a nombre del usuario del panel, después de C2', async () => {
    givenConfirmationWins();
    givenLead({ lead: leadAt({ stage: 'SOLICITUD_COMPLETA' }) });

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(200);
    expectBotMoved({ waId: PROSPECT_WAID, from: 'SOLICITUD_COMPLETA', to: 'CITA_AGENDADA', actor: { kind: 'PANEL', username: PANEL_USER } });
    const [sendOrder = Number.POSITIVE_INFINITY] = panelProspectDb.sendText.mock.invocationCallOrder;
    const [moveOrder = Number.NEGATIVE_INFINITY] = funnelDb.leadUpdateOne.mock.invocationCallOrder;
    expect(moveOrder).toBeGreaterThan(sendOrder);
  });

  it('C2 no sale (se deshace la confirmación) → la etapa nunca cambia', async () => {
    givenConfirmationWins();
    givenLead({ lead: leadAt({ stage: 'SOLICITUD_COMPLETA' }) });
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(502);
    expect(funnelDb.leadFindOne).not.toHaveBeenCalled();
    expectNotMoved();
  });

  it.each([
    { label: 'ya está EN_ANALISIS (el bot no regresa)', lead: leadAt({ stage: 'EN_ANALISIS' }) },
    { label: 'no está en el embudo', lead: null }
  ])('$label → 200 y la etapa no cambia', async ({ lead }) => {
    givenConfirmationWins();
    givenLead({ lead });
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(200);
    expectNotMoved();
  });

  it('falla el embudo → la confirmación responde 200 igual y la conversación se suelta', async () => {
    givenConfirmationWins();
    funnelDb.leadFoundLean.mockRejectedValue(new Error('Mongo caído'));
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(200);
    expect(panelProspectDb.conversation.updateOne).toHaveBeenCalledTimes(1);
  });
});
