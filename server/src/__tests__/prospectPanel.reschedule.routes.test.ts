// "Reagendar" una cita ya agendada (spec-45): POST /api/prospects/:id/reschedule por HTTP. Frontera falsa:
// setup/panelProspect.setup.ts y setup/funnel.setup.ts; ruta, auth, controller, flujo, services y mappers corren reales.
// Esperados desde el spec ("Propuesta" 2 y 3 y las decisiones con el inventario, aprobadas por WD):
// - solo con la solicitud en CITA_CONFIRMADA y la tarjeta en "Cita agendada"; si no → 409 CITA_YA_CAMBIO;
// - día pasado (ayer o antes) → 400 DIA_PASADO; hoy es válido; el mismo día → 400 MISMO_DIA sin escribir ni avisar;
// - escritura condicional al día leído; si pierde → 409 CITA_YA_CAMBIO (un doble clic avisa una sola vez);
// - orden: día nuevo → registro ProspectVisitChange → aviso; el día y el registro se quedan aunque el aviso falle;
// - el aviso siempre se intenta (la ventana de 24 h solo decide el `reason`), con el `notice` de spec-44;
// - texto aprobado: "📅 Cambiamos tu visita para el *{día}*. Te visitaremos en tu negocio ese día.";
// - body estricto: una llave de más → 400.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { panelProspectDb } from './helpers/panelProspectDbMocks.js';
import { confirmedAs, LAST_MESSAGE_ALMOST_24H, NOW_FRIDAY_NOON_MX, PROSPECT_ID } from './helpers/panelProspectFixtures.js';
import { bearerFor, givenNow, PANEL_USER, panelProspectRequest } from './helpers/panelProspectHarness.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import type { RescheduleRequestInput, RescheduleWinsInput, ScheduledVisitGivenInput } from './helpers/panelProspectTest.types.js';
import { metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';
import { PROSPECT_WAID } from './helpers/prospectSeeds.js';

const RESCHEDULED_TEXT = '📅 Cambiamos tu visita para el *viernes 11 de diciembre*. Te visitaremos en tu negocio ese día.';
const CHANGED = { message: 'La cita cambió mientras la editabas. Recarga la ficha.', code: 'CITA_YA_CAMBIO' };
const SAME_DAY = { message: 'Ya tiene la visita ese día.', code: 'MISMO_DIA' };
const PAST_DAY = { message: 'Elige un día de hoy en adelante.', code: 'DIA_PASADO' };
const SENT = { status: 'SENT', reason: null, metaCode: null, metaTitle: null };
const SCHEDULED = confirmedAs({ visitDate: '2026-12-10' });

/** La cita agendada (solicitud CITA_CONFIRMADA y tarjeta en Cita agendada) y la ventana de su último mensaje. */
function givenScheduled(input: ScheduledVisitGivenInput): void {
  panelProspectDb.prospect.byIdLean.mockResolvedValue(input.prospect);
  funnelDb.leadExists.mockResolvedValue(input.leadScheduled ? { _id: new Types.ObjectId() } : null);
  panelProspectDb.conversation.windowLean.mockResolvedValue(
    input.lastUserInteractionAt === null ? null : { waId: PROSPECT_WAID, lastUserInteractionAt: input.lastUserInteractionAt }
  );
}

/** El cambio condicional gana y devuelve la solicitud con ese día. */
function givenRescheduleWins(input: RescheduleWinsInput): void {
  panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: input.visitDate }));
}

/** POST /api/prospects/:id/reschedule con el token del panel. */
function rescheduleRequest(input: RescheduleRequestInput): Promise<HttpText> {
  const auth = input.authorization === undefined ? {} : { authorization: input.authorization };
  return panelProspectRequest({ method: 'POST', path: `/prospects/${PROSPECT_ID}/reschedule`, json: input.body, ...auth });
}

beforeEach(() => {
  givenNow({ iso: NOW_FRIDAY_NOON_MX });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cuando sale bien', () => {
  it('ventana abierta → 200 con la solicitud y el día nuevo, notice SENT; escritura condicional al día leído', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({
      id: PROSPECT_ID, outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-11', confirmedBy: PANEL_USER, confirmedAt: '2026-12-04T18:00:00.000Z', notice: SENT
    });
    expect(panelProspectDb.prospect.findOneAndUpdate.mock.calls).toStrictEqual([[
      { _id: SCHEDULED._id, outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-10' }, { $set: { visitDate: '2026-12-11' } }, { returnDocument: 'after' }
    ]]);
  });

  it('el aviso lleva el texto aprobado con el día nuevo y se guarda en el chat', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect(panelProspectDb.sendText.mock.calls).toStrictEqual([[{ to: PROSPECT_WAID, text: RESCHEDULED_TEXT }]]);
    expect(panelProspectDb.saveOutgoingMessage).toHaveBeenCalledWith(expect.objectContaining({ waId: PROSPECT_WAID, text: RESCHEDULED_TEXT }));
  });

  it('deja el registro: quién (del token), de qué día a qué día y cuándo', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect(panelProspectDb.visitChangeCreate.mock.calls).toStrictEqual([[{
      waId: PROSPECT_WAID, prospectId: SCHEDULED._id, fromDay: '2026-12-10', toDay: '2026-12-11',
      actor: { kind: 'PANEL', username: PANEL_USER }, at: new Date(NOW_FRIDAY_NOON_MX)
    }]]);
  });

  it('orden: día nuevo → registro → aviso', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    const [write] = panelProspectDb.prospect.findOneAndUpdate.mock.invocationCallOrder;
    const [record] = panelProspectDb.visitChangeCreate.mock.invocationCallOrder;
    const [notice] = panelProspectDb.sendText.mock.invocationCallOrder;
    expect([write < (record ?? 0), (record ?? 0) < (notice ?? 0)]).toStrictEqual([true, true]);
  });

  it('a hoy mismo → se acepta', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-04' });
    expect((await rescheduleRequest({ body: { visitDate: '2026-12-04' } })).status).toBe(200);
  });

  it.each([
    { label: 'justo 24 h desde su último mensaje', last: new Date('2026-12-03T18:00:00.000Z') },
    { label: 'nunca escribió', last: null }
  ])('ventana cerrada ($label) → SÍ se manda; SENT con reason WINDOW_CLOSED', async ({ last }) => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: last });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect(JSON.parse(result.text).notice).toStrictEqual({ status: 'SENT', reason: 'WINDOW_CLOSED', metaCode: null, metaTitle: null });
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
  });
});

describe('el aviso falla: el día nuevo y el registro se quedan', () => {
  it('Meta lo rechaza → 200 NOT_SENT/META_REJECTED con code y título; el mensaje queda "failed"', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    panelProspectDb.sendText.mockRejectedValue(metaRejectionWithBody({
      data: { error: { code: 131026, message: 'Message undeliverable', error_user_title: 'No se pudo entregar' } }
    }));
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect([result.status, JSON.parse(result.text).notice]).toStrictEqual([
      200, { status: 'NOT_SENT', reason: 'META_REJECTED', metaCode: 131026, metaTitle: 'No se pudo entregar' }
    ]);
    expect(panelProspectDb.saveOutgoingMessage.mock.calls).toStrictEqual([[
      expect.objectContaining({ waId: PROSPECT_WAID, text: RESCHEDULED_TEXT, deliveryError: expect.objectContaining({ code: 131026 }) })
    ]]);
    expect(panelProspectDb.visitChangeCreate).toHaveBeenCalledTimes(1);
  });

  it('Meta no responde (timeout) → 200 NOT_SENT/SEND_FAILED; nada guardado en el chat; el registro sí', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    panelProspectDb.sendText.mockRejectedValue(metaTimeout());
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect([result.status, JSON.parse(result.text).visitDate, JSON.parse(result.text).notice]).toStrictEqual([
      200, '2026-12-11', { status: 'NOT_SENT', reason: 'SEND_FAILED', metaCode: null, metaTitle: null }
    ]);
    expect(panelProspectDb.saveOutgoingMessage).not.toHaveBeenCalled();
    expect(panelProspectDb.visitChangeCreate).toHaveBeenCalledTimes(1);
  });

  it('falla la BD al guardar el registro → 500 y no se avisa', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    givenRescheduleWins({ visitDate: '2026-12-11' });
    panelProspectDb.visitChangeCreate.mockRejectedValue(new Error('Mongo caído'));
    expect((await rescheduleRequest({ body: { visitDate: '2026-12-11' } })).status).toBe(500);
    expect(panelProspectDb.sendText).not.toHaveBeenCalled();
  });
});

describe('lo que no se reagenda', () => {
  it('el mismo día → 400 MISMO_DIA; sin escribir, sin registro y sin aviso', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-10' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, SAME_DAY]);
    expect([panelProspectDb.prospect.findOneAndUpdate.mock.calls, panelProspectDb.visitChangeCreate.mock.calls, panelProspectDb.sendText.mock.calls]).toStrictEqual([[], [], []]);
  });

  it('ayer → 400 DIA_PASADO, sin tocar nada', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-03' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, PAST_DAY]);
    expect([panelProspectDb.prospect.findOneAndUpdate.mock.calls, panelProspectDb.sendText.mock.calls]).toStrictEqual([[], []]);
  });

  it.each([
    { label: 'la tarjeta ya no está en Cita agendada (regresada, perdida o avanzada)', prospect: SCHEDULED, leadScheduled: false },
    { label: 'la solicitud ya no está en CITA_CONFIRMADA', prospect: { ...SCHEDULED, outcome: 'POR_CONFIRMAR' as const }, leadScheduled: true }
  ])('$label → 409 CITA_YA_CAMBIO, sin escribir ni avisar', async ({ prospect, leadScheduled }) => {
    givenScheduled({ prospect, leadScheduled, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, CHANGED]);
    expect([panelProspectDb.prospect.findOneAndUpdate.mock.calls, panelProspectDb.sendText.mock.calls]).toStrictEqual([[], []]);
  });

  it('otro la cambió entre la lectura y la escritura (la condicional no gana) → 409 CITA_YA_CAMBIO, sin registro ni aviso', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, CHANGED]);
    expect([panelProspectDb.visitChangeCreate.mock.calls, panelProspectDb.sendText.mock.calls]).toStrictEqual([[], []]);
  });

  it('dos usuarios a la vez: el segundo pierde la condicional → 200 y 409, un solo aviso', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValueOnce(confirmedAs({ visitDate: '2026-12-11' })).mockResolvedValueOnce(null);
    const first = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    const second = await rescheduleRequest({ body: { visitDate: '2026-12-11' }, authorization: bearerFor({ username: 'otro-usuario' }) });
    expect([first.status, second.status, panelProspectDb.sendText.mock.calls.length]).toStrictEqual([200, 409, 1]);
  });

  it('spec-48 (cambio declarado, M4.1): doble clic del mismo usuario → el segundo se corta antes con 429; un solo aviso', async () => {
    givenScheduled({ prospect: SCHEDULED, leadScheduled: true, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-11' }));
    const first = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    const second = await rescheduleRequest({ body: { visitDate: '2026-12-11' } });
    expect([first.status, second.status, JSON.parse(second.text)]).toStrictEqual([200, 429, { message: 'Vas muy rápido. Espera 10 segundos y vuelve a intentar.', code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: 10 }]);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
  });

  it('id que no existe → 404', async () => {
    expect((await rescheduleRequest({ body: { visitDate: '2026-12-11' } })).status).toBe(404);
  });

  it('una llave de más en el body → 400 DATOS_INVALIDOS, sin tocar la BD', async () => {
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11', confirmedBy: 'otro' } });
    expect([result.status, JSON.parse(result.text).code]).toStrictEqual([400, 'DATOS_INVALIDOS']);
    expect(panelProspectDb.prospect.findById).not.toHaveBeenCalled();
  });

  it('sin token → 401, sin tocar la BD', async () => {
    const result = await rescheduleRequest({ body: { visitDate: '2026-12-11' }, authorization: null });
    expect(result.status).toBe(401);
    expect(panelProspectDb.prospect.findById).not.toHaveBeenCalled();
  });
});
