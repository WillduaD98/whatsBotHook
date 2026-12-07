// Movimientos automáticos del embudo desde el flujo de prospectos (spec-14 A1). Frontera falsa: setup/prospect.setup.ts
// y setup/funnel.setup.ts; flujo, funnel.service y mappers corren reales. Esperados desde spec-14:
// - A1 "Movimientos automáticos del bot": entra al flujo → Calificando; POR_CONFIRMAR → Solicitud completa; las salidas
//   → Perdido con su motivo (sin cobertura de estado, ciudad o zona; voy a empezar; no aceptó el aviso).
// - P1 y D1 (WD "2.- si"): el bot solo avanza y no toca EN_ANALISIS ni lo que sigue. Excepción aprobada con "2.- si":
//   "si el bot lo había marcado como perdido (por ejemplo, sin cobertura) y vuelve a intentarlo, regresa a
//   'Calificando'"; un perdido con motivo del panel no lo saca el bot.
// - Inventario A1: la escritura es condicional a la etapa leída; si otro la movió entre tanto, no se pisa ni se
//   registra.
// - "El cambio de etapa no frena ni rompe la respuesta al cliente. Si falla, se loguea sin PII." (A1)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { C1_MARIA, T_AVISO_REJECTED, T_SIN, T1_WELCOME, T2_HAS_BUSINESS, T2B_NOT_YET } from './helpers/prospectExpectedMessages.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { expectBotMoved, expectNotMoved, givenLead } from './helpers/funnelExpectations.js';
import { leadAt } from './helpers/funnelFixtures.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { PROOF_URL, PROSPECT_FILES } from './helpers/prospectFiles.js';
import {
  enterFlow,
  givenFiles,
  givenNow,
  givenProspect,
  givenWriteReturns,
  sendMedia,
  sentInOrder,
  tapButton,
  typeText
} from './helpers/prospectFlowHarness.js';
import {
  AT_ADDRESS_PROOF,
  AT_HAS_BUSINESS,
  AT_OTHER_STATE,
  AT_PRIVACY,
  AT_RESULT,
  AWAITING_VISIT,
  DONE_NOT_YET,
  PROSPECT_WAID
} from './helpers/prospectSeeds.js';

const BOT = { kind: 'BOT' } as const;

beforeEach(() => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('entra al flujo (empieza de nuevo) → CALIFICANDO', () => {
  it.each([
    { label: 'NUEVO', lead: leadAt({ stage: 'NUEVO' }) },
    { label: 'PERDIDO por sin cobertura (vuelve a intentarlo)', lead: leadAt({ stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }) },
    { label: 'PERDIDO por sin negocio', lead: leadAt({ stage: 'PERDIDO', lostReason: 'SIN_NEGOCIO', stageBeforeLost: 'CALIFICANDO' }) },
    { label: 'PERDIDO por no aceptar el aviso', lead: leadAt({ stage: 'PERDIDO', lostReason: 'NO_ACEPTO_AVISO', stageBeforeLost: 'CALIFICANDO' }) }
  ])('desde $label → pasa a CALIFICANDO y la bienvenida sale igual', async ({ lead }) => {
    givenLead({ lead });
    givenProspect({ prospect: DONE_NOT_YET });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expectBotMoved({ waId: PROSPECT_WAID, from: lead.stage, to: 'CALIFICANDO', actor: BOT });
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
  });

  it.each([
    { label: 'ya está en CALIFICANDO', lead: leadAt({ stage: 'CALIFICANDO' }) },
    { label: 'va en SOLICITUD_COMPLETA (el bot no regresa)', lead: leadAt({ stage: 'SOLICITUD_COMPLETA' }) },
    { label: 'está EN_ANALISIS (solo el panel la mueve)', lead: leadAt({ stage: 'EN_ANALISIS' }) },
    { label: 'PERDIDO por el panel (desistió)', lead: leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }) },
    { label: 'PERDIDO por el panel (rechazado en Buró)', lead: leadAt({ stage: 'PERDIDO', lostReason: 'RECHAZADO_BURO', stageBeforeLost: 'EN_ANALISIS' }) },
    { label: 'no está en el embudo (cliente)', lead: null }
  ])('$label → la etapa no cambia y la bienvenida sale igual', async ({ lead }) => {
    givenLead({ lead });
    givenProspect({ prospect: DONE_NOT_YET });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expectNotMoved();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
  });

  it('va a la mitad (se le repite la pregunta) → no se toca el embudo', async () => {
    givenLead({ lead: leadAt({ stage: 'NUEVO' }) });
    givenProspect({ prospect: AT_RESULT });
    await enterFlow();
    expect(funnelDb.leadFindOne).not.toHaveBeenCalled();
    expectNotMoved();
  });

  it('otro la movió entre la lectura y la escritura (la condicional no gana) → no se registra en el historial', async () => {
    givenLead({ lead: leadAt({ stage: 'NUEVO' }) });
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
    givenProspect({ prospect: null });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect(funnelDb.leadUpdateOne).toHaveBeenCalledTimes(1);
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });

  it('falla el embudo → la bienvenida sale igual; warn con la etapa a la que iba, sin teléfono', async () => {
    funnelDb.leadFoundLean.mockRejectedValue(new Error('Mongo caído'));
    givenProspect({ prospect: null });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
    const lines = loggedLinesAt({ level: 'warn' }).filter((line) => line.module === 'funnel');
    expect(lines).toStrictEqual([expect.objectContaining({ to: 'CALIFICANDO' })]);
    expect(JSON.stringify(lines)).not.toContain(PROSPECT_WAID.slice(-10));
  });
});

describe('salidas del flujo → PERDIDO con su motivo (desde la etapa en que iba)', () => {
  it('"Voy a empezar" → PERDIDO por SIN_NEGOCIO', async () => {
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: DONE_NOT_YET });
    await tapButton({ buttonId: 'PRS_HAS_BUSINESS_NO', title: 'Voy a empezar' });
    expectBotMoved({ waId: PROSPECT_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'SIN_NEGOCIO', stageBeforeLost: 'CALIFICANDO', actor: BOT });
    expect(sentInOrder()).toStrictEqual([T2B_NOT_YET]);
  });

  it('sin cobertura de estado → PERDIDO por SIN_COBERTURA', async () => {
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_OTHER_STATE });
    givenWriteReturns({ prospect: { ...AT_OTHER_STATE, step: 'DONE', outcome: 'SIN_COBERTURA_ESTADO', otherStateText: 'Chihuahua' } });
    await typeText({ text: 'Chihuahua' });
    expectBotMoved({ waId: PROSPECT_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO', actor: BOT });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it('"No acepto" el aviso → PERDIDO por NO_ACEPTO_AVISO', async () => {
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_PRIVACY });
    givenWriteReturns({ prospect: { ...AT_PRIVACY, step: 'DONE', outcome: 'NO_ACEPTO_AVISO' } });
    await tapButton({ buttonId: 'PRS_PRIVACY_REJECT', title: 'No acepto' });
    expectBotMoved({ waId: PROSPECT_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_ACEPTO_AVISO', stageBeforeLost: 'CALIFICANDO', actor: BOT });
    expect(sentInOrder()).toStrictEqual([T_AVISO_REJECTED]);
  });

  it('otro mensaje ganó el cierre del prospecto → no se toca el embudo', async () => {
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: null });
    await tapButton({ buttonId: 'PRS_HAS_BUSINESS_NO', title: 'Voy a empezar' });
    expect(funnelDb.leadFindOne).not.toHaveBeenCalled();
    expectNotMoved();
  });
});

describe('solicitud completa (POR_CONFIRMAR) → SOLICITUD_COMPLETA', () => {
  it('manda el comprobante de domicilio → SOLICITUD_COMPLETA y C1 sale igual', async () => {
    givenNow({ iso: '2026-12-04T18:00:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: AWAITING_VISIT });
    await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expectBotMoved({ waId: PROSPECT_WAID, from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', actor: BOT });
    expect(sentInOrder()).toStrictEqual([C1_MARIA]);
  });
});
