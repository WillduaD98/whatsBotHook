// Confirmar la cita desde el embudo (spec-31, paso 1), por HTTP. Frontera falsa: setup/funnel.setup.ts y
// setup/funnelRoutes.setup.ts; router de /api, requireAuth, services, mappers y errorHandler corren reales. Esperados
// desde spec-31 (WD 2026-12-09: "si, me parece bien, apruebo"; alcance A: "me parece bien") y sus decisiones:
// - Mover a mano: AVANZAR a CITA_AGENDADA desde NUEVO, CALIFICANDO o SOLICITUD_COMPLETA → 409 CITA_SOLO_CONFIRMANDO,
//   "Para agendar la cita usa 'Confirmar cita' y elige el día.", sin escribir nada. Los regresos (de PERDIDO a la etapa
//   en que estaba, un paso atrás desde EN_ANALISIS) siguen permitidos. Orden: primero "la etapa ya cambió" (vista
//   vieja), después la regla de la cita.
// - Ficha: `application` (misma forma que GET /api/prospects + `canConfirm`, true solo en POR_CONFIRMAR) si la persona
//   tiene solicitud; `null` si no. Confirmar (POST /api/prospects/:id/confirm) no cambia: sus tests siguen en
//   prospectPanel.routes.test.ts y prospectPanel.funnel.routes.test.ts sin tocar.
// spec-45 (cambio declarado): `application` suma `canReschedule`, true solo con la solicitud en CITA_CONFIRMADA y la
// tarjeta en CITA_AGENDADA ("Reagendar" en las tarjetas de Cita agendada).
import { describe, expect, it } from 'vitest';
import { funnelBoardDb, givenContactConversation } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { ANSWERED_PROSPECT, APPLICATION_ID, CONTACT_CONVERSATION, STARTED_PROSPECT } from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';

const MOVE = `/funnel/${LEAD_ID}/move`;
const ONLY_BY_CONFIRMING = { message: "Para agendar la cita usa 'Confirmar cita' y elige el día.", code: 'CITA_SOLO_CONFIRMANDO' };
const ALREADY_CHANGED = { message: 'Alguien más ya cambió la etapa de esta persona. Recarga el tablero.', code: 'ETAPA_YA_CAMBIO' };
const WRITTEN = { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };

describe('POST /api/funnel/:id/move · a "Cita agendada" solo confirmando (spec-31)', () => {
  it.each(['NUEVO', 'CALIFICANDO', 'SOLICITUD_COMPLETA'] as const)('avanzar a mano de %s a CITA_AGENDADA → 409 con el texto aprobado, sin escribir', async (stage) => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage }));
    const result = await funnelRequest({ method: 'POST', path: MOVE, json: { from: stage, to: 'CITA_AGENDADA' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual(ONLY_BY_CONFIRMING);
    expect([funnelDb.leadUpdateOne.mock.calls.length, funnelDb.historyCreate.mock.calls.length]).toStrictEqual([0, 0]);
  });

  it('el panel vio una etapa vieja y pide CITA_AGENDADA → gana el 409 de "la etapa ya cambió"', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    const result = await funnelRequest({ method: 'POST', path: MOVE, json: { from: 'CALIFICANDO', to: 'CITA_AGENDADA' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, ALREADY_CHANGED]);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'de PERDIDO a la etapa en que estaba (CITA_AGENDADA)', lead: leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }), from: 'PERDIDO' },
    { label: 'un paso atrás desde EN_ANALISIS', lead: leadAt({ stage: 'EN_ANALISIS' }), from: 'EN_ANALISIS' }
  ])('regreso $label → sigue permitido: escribe y responde 200', async ({ lead, from }) => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(lead).mockResolvedValueOnce(leadAt({ stage: 'CITA_AGENDADA' }));
    funnelDb.leadUpdateOne.mockResolvedValue(WRITTEN);
    const result = await funnelRequest({ method: 'POST', path: MOVE, json: { from, to: 'CITA_AGENDADA' } });
    expect(result.status).toBe(200);
    expect(funnelDb.leadUpdateOne).toHaveBeenCalledTimes(1);
    expect(funnelDb.historyCreate).toHaveBeenCalledTimes(1);
  });
});

describe('GET /api/funnel/:id · la solicitud en la ficha (spec-31)', () => {
  it('solicitud POR_CONFIRMAR con su conversación → id, nombre completo, archivos, marcas, último mensaje y canConfirm true', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    funnelBoardDb.answersLean.mockResolvedValue({ ...ANSWERED_PROSPECT, flags: ['FOTO_REPETIDA', 'UBICACION_FUERA_DE_CIUDAD'] });
    givenContactConversation({ conversation: CONTACT_CONVERSATION, inAttention: null });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.application).toStrictEqual({
      id: APPLICATION_ID,
      fullName: 'María López Hernández',
      flags: ['FOTO_REPETIDA', 'UBICACION_FUERA_DE_CIUDAD'],
      businessPhotos: [{ mediaUrl: '/uploads/fachada.jpg', kind: 'jpeg' }],
      addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' },
      lastUserInteractionAt: '2026-12-07T15:59:00.000Z',
      canConfirm: true,
      canReschedule: false
    });
  });

  it.each(['EN_CURSO', 'CITA_CONFIRMADA', 'SIN_COBERTURA_CIUDAD'] as const)('solicitud %s → canConfirm false', async (outcome) => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelBoardDb.answersLean.mockResolvedValue({ ...ANSWERED_PROSPECT, outcome });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.application.canConfirm).toBe(false);
  });

  it('recién empezó y nunca escribió → sin nombre, fotos, comprobante ni último mensaje; canConfirm false', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelBoardDb.answersLean.mockResolvedValue(STARTED_PROSPECT);
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.application).toStrictEqual({
      id: APPLICATION_ID, fullName: null, flags: [], businessPhotos: [], addressProof: null, lastUserInteractionAt: null, canConfirm: false, canReschedule: false
    });
  });

  it('cita confirmada con la tarjeta en Cita agendada → canReschedule true y canConfirm false (spec-45)', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CITA_AGENDADA' }));
    funnelBoardDb.answersLean.mockResolvedValue({ ...ANSWERED_PROSPECT, outcome: 'CITA_CONFIRMADA' });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect([body.application.canReschedule, body.application.canConfirm]).toStrictEqual([true, false]);
  });

  it.each([
    { label: 'cita confirmada pero la tarjeta en En análisis', stage: 'EN_ANALISIS' as const, outcome: 'CITA_CONFIRMADA' as const },
    { label: 'cita confirmada pero la tarjeta regresada a Solicitud completa', stage: 'SOLICITUD_COMPLETA' as const, outcome: 'CITA_CONFIRMADA' as const },
    { label: 'tarjeta en Cita agendada pero la solicitud por confirmar', stage: 'CITA_AGENDADA' as const, outcome: 'POR_CONFIRMAR' as const }
  ])('$label → canReschedule false (spec-45)', async ({ stage, outcome }) => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage }));
    funnelBoardDb.answersLean.mockResolvedValue({ ...ANSWERED_PROSPECT, outcome });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.application.canReschedule).toBe(false);
  });

  it('nunca fue prospecto → application null', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'NUEVO' }));
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.application).toBeNull();
  });
});
