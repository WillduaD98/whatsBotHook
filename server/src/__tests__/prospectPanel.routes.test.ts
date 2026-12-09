// Rutas del panel "Solicitudes por confirmar" (spec-12): GET /api/prospects/pending y POST /api/prospects/:id/confirm.
// Reglas que se fijan (spec-12 "Panel"):
// - Las dos son privadas (requireAuth, §23): sin sesión → 401 y no se toca la BD.
// - La lista trae las POR_CONFIRMAR, las más viejas primero, hasta 200, y el total de pendientes (para "Mostrando 200
//   de N", spec-12 decisiones de WD punto 2), con el DTO del panel: sin `_id` ni `__v` (ni la huella de las fotos),
//   fechas ISO y `null` donde no hay dato.
// - Confirmar: body Zod `{ visitDate }` (solo día ISO) → 400 "Revisa los datos…"; día anterior a hoy en México → 400
//   "Elige un día de hoy en adelante." (hoy sí vale); ya no POR_CONFIRMAR → 409 "Esta solicitud ya fue atendida.";
//   24 horas o más desde su último mensaje (o sin mensaje) → 409 "Pasaron 24 horas…". Escritura condicional a
//   POR_CONFIRMAR: si dos confirmaciones llegan juntas, solo una manda C2 y la otra es 409 "ya fue atendida".
// - Al confirmar (spec-12 decisiones de WD punto 1): DONE + CITA_CONFIRMADA + visitDate/confirmedBy (usuario del
//   token)/confirmedAt, luego C2 con el día en español y, solo si C2 salió, se suelta la conversación del flujo.
// - Id inexistente o sin forma de id → 404 "No encontramos esa solicitud." (texto aprobado por WD vía el Arquitecto).
// - Campaña de cada solicitud (spec-13 P5, aprobado por WD 2026-12-07): la frase de su última llave tal como está en el
//   catálogo; si la llave ya no está en el catálogo o es de antes de spec-13 (sin frase), la llave.
// Los errores salen como `{ message, code }` (errorHandler, §9). Frontera falsa: setup/panelProspect.setup.ts; ruta, auth, Zod, service, mappers y
// confirmProspectVisitAndNotify corren reales.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { panelProspectDb } from './helpers/panelProspectDbMocks.js';
import {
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
import { GTO_LEAN, LEON_LEAN } from './helpers/prospectFixtures.js';
import { AWAITING_VISIT, PROSPECT_WAID, VISIT_CONFIRMED } from './helpers/prospectSeeds.js';
import type { ProspectLean } from '../types/prospect.types.js';

/** Exactamente 24 horas antes de NOW_FRIDAY_NOON_MX: la ventana ya cerró. */
const LAST_MESSAGE_EXACTLY_24H = new Date('2026-12-03T18:00:00.000Z');
/** Segunda solicitud por confirmar: otro teléfono, foto repetida en otra solicitud y comprobante en PDF; sin campaña ni conversación. */
const SECOND_AWAITING: ProspectLean = {
  ...AWAITING_VISIT,
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f63002'),
  waId: '5214779999999',
  flags: ['FOTO_REPETIDA'],
  addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' },
  submittedAt: new Date('2026-12-04T10:00:00.000Z')
};

describe('las dos rutas son privadas', () => {
  it.each([
    { method: 'GET', path: '/prospects/pending', json: undefined },
    { method: 'POST', path: `/prospects/${PROSPECT_ID}/confirm`, json: { visitDate: '2026-12-10' } }
  ] as const)('$method $path sin token → 401 y no toca la BD ni manda nada', async ({ method, path, json }) => {
    const result = await panelProspectRequest({ method, path, json, authorization: null });
    expect(result.status).toBe(401);
    expectNoDbCall();
  });
});

describe('GET /api/prospects/pending', () => {
  it('sin solicitudes por confirmar → 200 { items: [], total: 0 }', async () => {
    const result = await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ items: [], total: 0 });
  });

  it('pide las POR_CONFIRMAR, las más viejas primero, hasta 200, y cuenta todas las pendientes', async () => {
    await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });
    expect(panelProspectDb.prospect.find).toHaveBeenCalledWith({ outcome: 'POR_CONFIRMAR' });
    expect(panelProspectDb.prospect.sort).toHaveBeenCalledWith({ submittedAt: 1 });
    expect(panelProspectDb.prospect.limit).toHaveBeenCalledWith(200);
    expect(panelProspectDb.prospect.countDocuments).toHaveBeenCalledWith({ outcome: 'POR_CONFIRMAR' });
  });

  it('hay más pendientes que el tope (250) → llegan las que da la lista y el total real', async () => {
    panelProspectDb.prospect.pendingLean.mockResolvedValue([AWAITING_VISIT, SECOND_AWAITING]);
    panelProspectDb.prospect.countDocuments.mockImplementation(() => Promise.resolve(250));
    const result = await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });
    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    expect(body.total).toBe(250);
    expect(body.items.map((item: { id: string }) => item.id)).toStrictEqual([PROSPECT_ID, '64b7f0c2a1b2c3d4e5f63002']);
  });

  it('dos solicitudes → DTO del panel en el mismo orden, sin _id/__v ni huellas, null donde no hay dato', async () => {
    const { prospect, conversation, campaignTouch, state, city } = panelProspectDb;
    prospect.pendingLean.mockResolvedValue([AWAITING_VISIT, SECOND_AWAITING]);
    prospect.countDocuments.mockImplementation(() => Promise.resolve(2));
    conversation.windowsLean.mockResolvedValue([{ waId: PROSPECT_WAID, lastUserInteractionAt: new Date('2026-12-04T09:31:00.000Z') }]);
    campaignTouch.foundLean.mockResolvedValue([{ waId: PROSPECT_WAID, lastKeyword: 'SURTIR' }]);
    state.foundLean.mockResolvedValue([{ _id: GTO_LEAN._id, name: 'Guanajuato' }]);
    city.foundLean.mockResolvedValue([{ _id: LEON_LEAN._id, name: 'León' }]);

    const result = await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });

    expect(result.status).toBe(200);
    const common = {
      fullName: 'María López Hernández',
      stateName: 'Guanajuato',
      cityName: 'León',
      coverageKind: 'CON_COBERTURA',
      businessDescription: 'Abarrotes y refrescos',
      openDays: 'LUNES_A_SABADO',
      amount: 5000,
      termWeeks: 8,
      weeklyPayment: 750,
      businessPhotos: [
        { mediaUrl: '/uploads/fachada.jpg', kind: 'jpeg' },
        { mediaUrl: '/uploads/adentro.jpg', kind: 'jpeg' },
        { mediaUrl: '/uploads/mostrador.jpg', kind: 'jpeg' }
      ]
    };
    expect(JSON.parse(result.text)).toStrictEqual({
      total: 2,
      items: [
      {
        ...common,
        id: PROSPECT_ID,
        waId: PROSPECT_WAID,
        campaignKeyword: 'SURTIR',
        flags: [],
        addressProof: { mediaUrl: '/uploads/comprobante.jpg', kind: 'jpeg' },
        submittedAt: '2026-12-04T09:30:00.000Z',
        lastUserInteractionAt: '2026-12-04T09:31:00.000Z'
      },
      {
        ...common,
        id: '64b7f0c2a1b2c3d4e5f63002',
        waId: '5214779999999',
        campaignKeyword: null,
        flags: ['FOTO_REPETIDA'],
        addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' },
        submittedAt: '2026-12-04T10:00:00.000Z',
        lastUserInteractionAt: null
      }
      ]
    });
    expect(result.text).not.toContain('hash');
    expect(result.text).not.toContain('_id');
    expect(result.text).not.toContain('__v');
  });

  it('spec-13 P5: la campaña se muestra con su frase; una llave que no está en el catálogo se muestra tal cual', async () => {
    const { prospect, campaignTouch, campaignKeyword } = panelProspectDb;
    prospect.pendingLean.mockResolvedValue([AWAITING_VISIT, SECOND_AWAITING]);
    campaignTouch.foundLean.mockResolvedValue([
      { waId: PROSPECT_WAID, lastKeyword: 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA' },
      { waId: '5214779999999', lastKeyword: 'SURTIR' }
    ]);
    campaignKeyword.foundLean.mockResolvedValue([
      { keyword: 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA', phrase: '¡Hola! Quiero APLICAR para un Crédito TandaYa' }
    ]);

    const result = await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).items.map((item: { campaignKeyword: string | null }) => item.campaignKeyword)).toStrictEqual([
      '¡Hola! Quiero APLICAR para un Crédito TandaYa',
      'SURTIR'
    ]);
    expect(campaignKeyword.find).toHaveBeenCalledWith(
      { keyword: { $in: ['HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA', 'SURTIR'] } },
      { keyword: 1, phrase: 1, _id: 0 }
    );
  });

  it('los datos de apoyo se piden solo para los teléfonos y lugares de la lista', async () => {
    const { prospect, conversation, campaignTouch, state, city } = panelProspectDb;
    prospect.pendingLean.mockResolvedValue([AWAITING_VISIT, SECOND_AWAITING]);
    await panelProspectRequest({ method: 'GET', path: '/prospects/pending' });
    const waIds = { $in: [PROSPECT_WAID, '5214779999999'] };
    expect(conversation.find).toHaveBeenCalledWith({ waId: waIds }, { waId: 1, lastUserInteractionAt: 1 });
    expect(campaignTouch.find).toHaveBeenCalledWith({ waId: waIds }, { waId: 1, lastKeyword: 1 });
    // El mismo estado y la misma ciudad en las dos: se piden una sola vez.
    expect(state.find).toHaveBeenCalledWith({ _id: { $in: [String(GTO_LEAN._id)] } }, { name: 1 });
    expect(city.find).toHaveBeenCalledWith({ _id: { $in: [String(LEON_LEAN._id)] } }, { name: 1 });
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
      confirmedAt: NOW_FRIDAY_NOON_MX
    });
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: AWAITING_VISIT._id, step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' },
      { $set: { step: 'DONE', outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-10', confirmedBy: PANEL_USER, confirmedAt: new Date(NOW_FRIDAY_NOON_MX) } },
      { new: true }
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
      { new: true }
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
  it('solo la que gana la escritura condicional manda C2; la otra → 409 "ya fue atendida"', async () => {
    givenNow({ iso: NOW_FRIDAY_NOON_MX });
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
    panelProspectDb.prospect.confirmedLean.mockResolvedValueOnce(confirmedAs({ visitDate: '2026-12-10' })).mockResolvedValueOnce(null);

    const results = await Promise.all([
      confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } }),
      confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } })
    ]);

    expect(results.map((result) => result.status).sort()).toStrictEqual([200, 409]);
    const lost = results.find((result) => result.status === 409);
    expect(JSON.parse(lost?.text ?? '{}')).toStrictEqual({ message: 'Esta solicitud ya fue atendida.', code: 'YA_ATENDIDA' });
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.conversation.updateOne).toHaveBeenCalledTimes(1);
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
