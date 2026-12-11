// Confirmar la visita desde el panel (spec-12): POST /api/prospects/:id/confirm (hoy desde la ficha del embudo, spec-36).
// Reglas que se fijan (spec-12 "Panel"):
// - Es privada (requireAuth, §23): sin sesión → 401 y no se toca la BD.
// - spec-36: la lista GET /api/prospects/pending se borró → 404 aun con sesión.
// - Confirmar: body Zod `{ visitDate }` (solo día ISO) → 400 "Revisa los datos…"; día anterior a hoy en México → 400
//   "Elige un día de hoy en adelante." (hoy sí vale); ya no POR_CONFIRMAR → 409 "Esta solicitud ya fue atendida.";
//   24 horas o más desde su último mensaje (o sin mensaje) → 409 "Pasaron 24 horas…". Escritura condicional a
//   POR_CONFIRMAR: si dos confirmaciones llegan juntas, solo una manda C2 y la otra es 409 "ya fue atendida".
// - Al confirmar (spec-12 decisiones de WD punto 1): DONE + CITA_CONFIRMADA + visitDate/confirmedBy (usuario del
//   token)/confirmedAt, luego C2 con el día en español y, solo si C2 salió, se suelta la conversación del flujo.
// - Id inexistente o sin forma de id → 404 "No encontramos esa solicitud." (texto aprobado por WD vía el Arquitecto).
// Los errores salen como `{ message, code }` (errorHandler, §9). Frontera falsa: setup/panelProspect.setup.ts; ruta, auth, Zod, service, mappers y
// confirmProspectVisitAndNotify corren reales.
import { describe, expect, it } from 'vitest';
import { panelProspectDb } from './helpers/panelProspectDbMocks.js';
import {
  bearerFor,
  confirmRequest,
  expectNoDbCall,
  expectNotConfirmed,
  expectNothingSent,
  givenConfirmable,
  givenNow,
  PANEL_USER,
  panelProspectRequest
} from './helpers/panelProspectHarness.js';
import { C2_THURSDAY_10_DEC, confirmedAs, LAST_MESSAGE_ALMOST_24H, NOW_FRIDAY_NOON_MX, PROSPECT_ID } from './helpers/panelProspectFixtures.js';
import { AWAITING_VISIT, PROSPECT_WAID, VISIT_CONFIRMED } from './helpers/prospectSeeds.js';

/** Exactamente 24 horas antes de NOW_FRIDAY_NOON_MX: la ventana ya cerró. */
const LAST_MESSAGE_EXACTLY_24H = new Date('2026-12-03T18:00:00.000Z');
describe('la ruta que se queda es privada', () => {
  it('POST /prospects/:id/confirm sin token → 401 y no toca la BD ni manda nada', async () => {
    const result = await panelProspectRequest({ method: 'POST', path: `/prospects/${PROSPECT_ID}/confirm`, json: { visitDate: '2026-12-10' }, authorization: null });
    expect(result.status).toBe(401);
    expectNoDbCall();
  });
});

// spec-36 (borde aprobado por el Arquitecto): la lista de "Solicitudes por confirmar" se borró; con sesión válida
// responde 404, para que no reviva sin querer.
describe('GET /api/prospects/pending ya no existe', () => {
  it('con token → 404 y no toca la BD', async () => {
    const result = await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });
    expect(result.status).toBe(404);
    expectNoDbCall();
  });
});

describe('POST /api/prospects/:id/confirm · confirma y manda C2', () => {
  it('día futuro dentro de la ventana → 200 con la confirmación; escritura condicional, conversación suelta y C2', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({
      id: PROSPECT_ID,
      outcome: 'CITA_CONFIRMADA',
      visitDate: '2026-12-10',
      confirmedBy: PANEL_USER,
      confirmedAt: NOW_FRIDAY_NOON_MX,
      // spec-48 (cambio declarado): confirmar devuelve el aviso C2 con la forma de siempre; C2 salió.
      notice: { status: 'SENT', reason: null, metaCode: null, metaTitle: null }
    });
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: AWAITING_VISIT._id, step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' },
      { $set: { step: 'DONE', outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-10', confirmedBy: PANEL_USER, confirmedAt: new Date(NOW_FRIDAY_NOON_MX) } },
      { returnDocument: 'after' }
    );
    expect(panelProspectDb.conversation.updateOne).toHaveBeenCalledWith(
      { waId: PROSPECT_WAID, stage: 'PROSPECTO' },
      { $set: { stage: 'start', lastIntent: 'SALUDO' } }
    );
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.sendText.mock.calls[0]?.[0]).toMatchObject({ to: PROSPECT_WAID, text: C2_THURSDAY_10_DEC });
    expect(panelProspectDb.saveOutgoingMessage).toHaveBeenCalledWith({ waId: PROSPECT_WAID, text: C2_THURSDAY_10_DEC, messageId: 'wamid.OUT-C2' });
  });

  it('orden: primero la escritura que gana, luego C2 y solo después se suelta la conversación', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));
    await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    const [writeOrder = Number.POSITIVE_INFINITY] = panelProspectDb.prospect.findOneAndUpdate.mock.invocationCallOrder;
    const [sendOrder = Number.POSITIVE_INFINITY] = panelProspectDb.sendText.mock.invocationCallOrder;
    const [releaseOrder = Number.NEGATIVE_INFINITY] = panelProspectDb.conversation.updateOne.mock.invocationCallOrder;
    expect(sendOrder).toBeGreaterThan(writeOrder);
    expect(releaseOrder).toBeGreaterThan(sendOrder);
  });

  it.each([
    { label: 'hoy a mediodía', now: NOW_FRIDAY_NOON_MX },
    { label: 'hoy a las 23:59 en México (en UTC ya es mañana)', now: '2026-12-05T05:59:00.000Z' }
  ])('el día de hoy sí vale ($label) → 200', async ({ now }) => {
    givenNow({ iso: now });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: new Date(new Date(now).getTime() - 60_000) });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-04' }));
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-04' } });
    expect(result.status).toBe(200);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
  });

  it('el body trae otras claves (outcome, confirmedBy) → se ignoran: solo se guarda lo que decide el servidor', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));
    const result = await confirmRequest({
      id: PROSPECT_ID,
      body: { visitDate: '2026-12-10', outcome: 'EN_CURSO', confirmedBy: 'otro', step: 'HAS_BUSINESS' }
    });
    expect(result.status).toBe(200);
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { step: 'DONE', outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-10', confirmedBy: PANEL_USER, confirmedAt: new Date(NOW_FRIDAY_NOON_MX) } },
      { returnDocument: 'after' }
    );
  });
});

describe('POST /api/prospects/:id/confirm · rechazos', () => {
  it.each([
    { label: 'sin visitDate', body: {} },
    { label: 'día con fecha y hora', body: { visitDate: '2026-12-10T10:00:00.000Z' } },
    { label: 'formato dd/mm/aaaa', body: { visitDate: '10/12/2026' } },
    { label: 'mes 13', body: { visitDate: '2026-13-01' } },
    { label: 'número', body: { visitDate: 20261210 } },
    { label: 'una lista en lugar del objeto', body: ['2026-12-10'] }
  ])('body inválido ($label) → 400 "Revisa los datos e intenta de nuevo." sin confirmar', async ({ body }) => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await confirmRequest({ id: PROSPECT_ID, body });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' });
    expectNotConfirmed();
  });

  it.each([
    { label: 'ayer', now: NOW_FRIDAY_NOON_MX, visitDate: '2026-12-03' },
    { label: 'el viernes, ya el sábado 00:00 en México', now: '2026-12-05T06:00:00.000Z', visitDate: '2026-12-04' }
  ])('día que ya pasó ($label) → 400 "Elige un día de hoy en adelante." sin confirmar', async ({ now, visitDate }) => {
    givenNow({ iso: now });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: new Date(new Date(now).getTime() - 60_000) });
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate } });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'Elige un día de hoy en adelante.', code: 'DIA_PASADO' });
    expectNotConfirmed();
  });

  it.each([
    { label: 'id sin forma de id', id: 'no-es-un-id' },
    { label: 'id que no existe', id: '64b7f0c2a1b2c3d4e5f6ffff' }
  ])('$label → 404 "No encontramos esa solicitud." sin confirmar', async ({ id }) => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    const result = await confirmRequest({ id, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'No encontramos esa solicitud.', code: 'SOLICITUD_NO_ENCONTRADA' });
    expectNotConfirmed();
  });

  it('ya confirmada (CITA_CONFIRMADA) → 409 "Esta solicitud ya fue atendida." sin escribir ni mandar C2', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: VISIT_CONFIRMED, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'Esta solicitud ya fue atendida.', code: 'YA_ATENDIDA' });
    expectNotConfirmed();
  });

  it.each([
    { label: 'exactamente 24 horas', last: LAST_MESSAGE_EXACTLY_24H },
    { label: 'más de 24 horas', last: new Date('2026-12-02T18:00:00.000Z') },
    { label: 'sin ningún mensaje suyo', last: null }
  ])('$label desde su último mensaje → 409 "Pasaron 24 horas…" sin confirmar', async ({ last }) => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: last });
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'Pasaron 24 horas desde su último mensaje; WhatsApp no deja escribirle.', code: 'VENTANA_CERRADA' });
    expectNotConfirmed();
  });
});

describe('POST /api/prospects/:id/confirm · dos confirmaciones al mismo tiempo', () => {
  it('dos usuarios a la vez: solo la que gana la escritura condicional manda C2; la otra → 409 "ya fue atendida"', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValueOnce(confirmedAs({ visitDate: '2026-12-10' })).mockResolvedValueOnce(null);

    const results = await Promise.all([
      confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } }),
      panelProspectRequest({ method: 'POST', path: `/prospects/${PROSPECT_ID}/confirm`, json: { visitDate: '2026-12-10' }, authorization: bearerFor({ username: 'otro-usuario' }) })
    ]);

    expect(results.map((result) => result.status).sort()).toStrictEqual([200, 409]);
    const lost = results.find((result) => result.status === 409);
    expect(JSON.parse(lost?.text ?? '{}')).toStrictEqual({ message: 'Esta solicitud ya fue atendida.', code: 'YA_ATENDIDA' });
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.conversation.updateOne).toHaveBeenCalledTimes(1);
  });
  it('spec-48 (cambio declarado, M4.1): doble clic del mismo usuario → el segundo se corta antes con 429; un solo C2', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));
    const first = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    const second = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect([first.status, second.status, JSON.parse(second.text)]).toStrictEqual([200, 429, { message: 'Vas muy rápido. Espera 10 segundos y vuelve a intentar.', code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: 10 }]);
    expect([panelProspectDb.prospect.findOneAndUpdate.mock.calls.length, panelProspectDb.sendText.mock.calls.length]).toStrictEqual([1, 1]);
  });


  it('la escritura no encuentra la solicitud POR_CONFIRMAR (otra ya ganó) → 409 y nada sale', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual({ message: 'Esta solicitud ya fue atendida.', code: 'YA_ATENDIDA' });
    expect(panelProspectDb.conversation.updateOne).not.toHaveBeenCalled();
    expectNothingSent();
  });
});
