// Rutas del tablero del embudo (spec-14 A1) por HTTP: GET /api/funnel?tab=… y POST /api/funnel/:id/move (la ficha,
// GET /api/funnel/:id y /api/funnel/conversation/:conversationId, en funnelLeadDetail.routes.test.ts). Frontera falsa:
// setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router de /api, requireAuth, Zod, services, mappers y
// errorHandler corren reales. Esperados desde spec-14:
// - A1 "REST con requireAuth" y "Rutas: ninguna pública" (§23): sin token → 401 y no se toca la BD.
// - Pestañas (A2, P2, regla 6): Prospectos con sus 7 etapas en orden; Perdidos por los 6 motivos; Clientes con
//   "Crédito colocado" y los clientes ya cargados; Asesor como apartado propio (Conversation.stage ASESOR).
// - "Mover a…" (regla 4, P3; Inventario A1): body con Zod y solo `from`, `to` y `lostReason`; quién movió sale del
//   token; 409 si la etapa ya no es la que vio el panel o si otro la movió antes, 400 si el movimiento no está
//   permitido, 404 si no existe. La persona va por su id del embudo, nunca por su teléfono.
// - Textos de error aprobados por WD (2026-12-07, "okay, estoy de acuerdo, apruebo").
// - Atorada: más de 24 horas en la misma etapa (regla 5).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb, givenAttentionTab, givenLoadedClientsNotPlaced } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { CITY_ID } from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { BoardColumnSummary, BoardResponseFixture, ColumnsOfInput } from './helpers/funnelTest.types.js';

const NOT_FOUND = { message: 'No encontramos a esa persona en el embudo.', code: 'PERSONA_NO_ENCONTRADA' };
const NOT_ALLOWED = { message: 'Ese cambio de etapa no está permitido.', code: 'MOVIMIENTO_NO_PERMITIDO' };
const ALREADY_CHANGED = { message: 'Alguien más ya cambió la etapa de esta persona. Recarga el tablero.', code: 'ETAPA_YA_CAMBIO' };
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const PROSPECT_COLUMNS = ['NUEVO', 'CALIFICANDO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO'];
// spec-20: suma el motivo del bot ABRE_POCOS_DIAS ("Abre pocos días"), junto a los otros del bot.
// spec-35 (cambio declarado): suma los dos motivos del bloqueo al final ("Cliente moroso" y "Sospecha de fraude").
const LOST_COLUMNS = [
  'SIN_COBERTURA', 'SIN_NEGOCIO', 'NO_ACEPTO_AVISO', 'ABRE_POCOS_DIAS', 'RECHAZADO_BURO', 'NO_CUMPLE_CONDICIONES', 'DESISTIO', 'NO_CONTESTA', 'CLIENTE_MOROSO', 'SOSPECHA_FRAUDE'
];
/** Filtro de la pestaña "Atención personalizada": la cola o las marcadas "Sin contestar" (spec-14 A4a punto 4 y 7). */
const ATTENTION_TAB = { $or: [{ stage: 'ASESOR' }, { 'attention.unansweredAt': { $ne: null } }] };
const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';
const ENTERED_TWO_DAYS_AGO = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

/** Columnas de la respuesta como [clave, conteo, cuántas tarjetas]. */
function columnsOf(input: ColumnsOfInput): BoardColumnSummary[] {
  const body: BoardResponseFixture = JSON.parse(input.text);
  return body.columns.map((column) => [column.key, column.count, column.items.length]);
}

// spec-34: el aviso de la limpieza de prospectos (GET /api/funnel-purge/preview) también nace privado.
describe('las rutas del embudo son privadas (requireAuth, §23)', () => {
  it.each([
    { method: 'GET' as const, path: '/funnel?tab=prospectos' },
    { method: 'GET' as const, path: `/funnel/${LEAD_ID}` },
    { method: 'POST' as const, path: `/funnel/${LEAD_ID}/move`, json: { from: 'NUEVO', to: 'CALIFICANDO' } },
    { method: 'GET' as const, path: '/funnel-purge/preview' }
  ])('$method $path sin token → 401 sin tocar la BD', async (request) => {
    const result = await funnelRequest({ ...request, authorization: null });
    expect(result.status).toBe(401);
    for (const fake of [funnelDb.leadAggregate, funnelDb.leadFindById, funnelDb.leadUpdateOne, funnelDb.historyCreate]) {
      expect(fake).not.toHaveBeenCalled();
    }
  });
});

describe('GET /api/funnel?tab=… · tablero', () => {
  it('prospectos → las 7 etapas en orden, vacías con 0; tarjeta con su nombre, campaña, detalle, movimientos y atorada', async () => {
    const lead = leadAt({ stage: 'CALIFICANDO', stageEnteredAt: ENTERED_TWO_DAYS_AGO });
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CALIFICANDO', count: 3, leads: [lead] }]);
    funnelBoardDb.prospectNamesLean.mockResolvedValue([
      {
        waId: LEAD_WAID, fullName: 'María López', amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT',
        cityId: new Types.ObjectId(CITY_ID), businessDescription: 'Tienda de abarrotes'
      }
    ]);
    funnelBoardDb.cityNamesLean.mockResolvedValue([{ _id: new Types.ObjectId(CITY_ID), name: 'León' }]);
    funnelBoardDb.touchesLean.mockResolvedValue([{ waId: LEAD_WAID, lastKeyword: 'HOLAQUIEROAPLICAR' }]);
    funnelBoardDb.phrasesLean.mockResolvedValue([{ keyword: 'HOLAQUIEROAPLICAR', phrase: '¡Hola! Quiero APLICAR' }]);
    funnelBoardDb.conversation.refsLean.mockResolvedValue([{ _id: new Types.ObjectId(CONVERSATION_ID), waId: LEAD_WAID }]);

    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });

    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual(PROSPECT_COLUMNS.map((key) => [key, key === 'CALIFICANDO' ? 3 : 0, key === 'CALIFICANDO' ? 1 : 0]));
    expect(JSON.parse(result.text).columns[1].items[0]).toStrictEqual({
      leadId: LEAD_ID,
      stage: 'CALIFICANDO',
      lostReason: null,
      stageEnteredAt: ENTERED_TWO_DAYS_AGO.toISOString(),
      stale: true,
      // spec-31: CITA_AGENDADA ya no se ofrece desde CALIFICANDO (solo se llega confirmando la cita).
      allowedMoves: ['NUEVO', 'SOLICITUD_COMPLETA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO'],
      conversationId: CONVERSATION_ID,
      waId: LEAD_WAID,
      displayName: 'María López',
      creditName: null,
      campaignKeyword: '¡Hola! Quiero APLICAR',
      // spec-14 A6c: la línea de la tarjeta de prospecto suma la ciudad y a qué se dedica.
      prospect: {
        amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT', visitDate: null, cityName: 'León',
        businessDescription: 'Tienda de abarrotes',
        // spec-32 "Casos de borde" (a): todavía no manda su ubicación → los 3 en null.
        coverageCityName: null, coverageZoneName: null, businessLocation: null
      },
      attention: null,
      // spec-30: CALIFICANDO no es "Solicitud completa" ni "Cita agendada" → sin último mensaje.
      lastMessage: null,
      // spec-35 (cambio declarado): la tarjeta lleva su bloqueo; sin bloqueo → null.
      block: null,
      // spec-35 ronda 3 (cambio declarado): sin marca de atención → null.
      blockAttention: null,
      // spec-36 (cambio declarado): sin solicitud por confirmar → sin marca.
      pendingConfirmation: null
    });
    expect(funnelDb.leadAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { stage: { $in: PROSPECT_COLUMNS } } });
    expect(funnelBoardDb.prospectFind).toHaveBeenCalledWith(
      { waId: { $in: [LEAD_WAID] } },
      // spec-32: la tarjeta lee también la zona donde cayó y su punto.
      { waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, cityId: 1, otherCityText: 1, businessDescription: 1, matchedCircleId: 1, location: 1, outcome: 1, _id: 0 } // spec-36 (cambio declarado): + outcome
    );
    expect(funnelBoardDb.cityFind).toHaveBeenCalledWith({ _id: { $in: [CITY_ID] } }, { name: 1 });
    // spec-14 A5a (Anexo A5 b): el id de la conversación de cada tarjeta, con una sola lectura por teléfono.
    // spec-36 (cambio declarado): en la misma lectura, cuándo escribió por última vez (la ventana de 24 h de la marca).
    expect(funnelBoardDb.conversation.find).toHaveBeenCalledWith({ waId: { $in: [LEAD_WAID] } }, { _id: 1, waId: 1, lastUserInteractionAt: 1 });
  });

  it('cada columna dice quién la mueve: el bot antes de EN_ANALISIS, el equipo desde ahí (P1)', async () => {
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    const body: BoardResponseFixture = JSON.parse(result.text);
    expect(body.columns.map((column) => [column.key, column.movedBy])).toStrictEqual([
      ['NUEVO', 'BOT'], ['CALIFICANDO', 'BOT'], ['SOLICITUD_COMPLETA', 'BOT'], ['CITA_AGENDADA', 'BOT'],
      ['EN_ANALISIS', 'PANEL'], ['APROBADO', 'PANEL'], ['CREDITO_COLOCADO', 'PANEL']
    ]);
  });

  // spec-14 "A2a, pestaña Clientes, sin duplicados": cuenta personas; los cargados que ya están en Crédito colocado no
  // se vuelven a contar (el aggregate de los cargados ya los excluye; su pipeline se fija en funnelDto.mapper.test).
  // spec-14 A6b ("A6b, precisiones" a): el de "Atención personalizada" cuenta las que tienen mensajes sin responder.
  it.each(['prospectos', 'perdidos', 'clientes', 'asesor'])('tab %s → el contador de las 4 pestañas (clientes = colocados + cargados no colocados; asesor = con pendientes)', async (tab) => {
    funnelDb.leadCountDocuments.mockImplementation((filter: { stage: unknown }) =>
      Promise.resolve(filter.stage === 'PERDIDO' ? 4 : filter.stage === 'CREDITO_COLOCADO' ? 2 : 9)
    );
    givenLoadedClientsNotPlaced({ waIds: ['525598765432'], total: 41 });
    givenAttentionTab({ waIds: ['525511111111', '525522222222', '525533333333'], withPending: ['525511111111', '525533333333'] });
    const result = await funnelRequest({ method: 'GET', path: `/funnel?tab=${tab}` });
    expect(JSON.parse(result.text).tabCounts).toStrictEqual({ prospectos: 9, perdidos: 4, clientes: 43, asesor: 2 });
    expect(funnelDb.leadCountDocuments).toHaveBeenCalledWith({ stage: { $in: PROSPECT_COLUMNS } });
    expect(funnelBoardDb.conversation.find).toHaveBeenCalledWith(ATTENTION_TAB, { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 });
    expect(funnelBoardDb.conversation.countDocuments).not.toHaveBeenCalled();
  });

  it('perdidos → una columna por cada uno de los 10 motivos (spec-38, cambio declarado: + NO_CUMPLE_CONDICIONES después de RECHAZADO_BURO), en orden', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' });
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'DESISTIO', count: 1, leads: [lost] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' });
    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual(LOST_COLUMNS.map((key) => [key, key === 'DESISTIO' ? 1 : 0, key === 'DESISTIO' ? 1 : 0]));
    expect(funnelDb.leadAggregate.mock.calls[0]?.[0][2]).toMatchObject({ $group: { _id: '$lostReason' } });
  });

  it('clientes → "Crédito colocado" y los clientes cargados que no están ya ahí (con su total), sin etapa', async () => {
    givenLoadedClientsNotPlaced({ waIds: ['525598765432'], total: 41 });
    funnelBoardDb.creditAggregate.mockResolvedValue([{ _id: '525598765432', creditName: 'Luis Pérez', creditNumber: '000456', clientNumber: null }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual([['CREDITO_COLOCADO', 0, 0], ['CLIENTES_CARGADOS', 41, 1]]);
    // spec-16 "Dónde se muestra" 3: el cliente cargado sale con el nombre del CSV (creditName), sin el número de crédito.
    const loaded = JSON.parse(result.text).columns[1].items[0];
    expect(loaded).toMatchObject({
      leadId: null, waId: '525598765432', stage: null, stale: false, conversationId: null, displayName: null, creditName: 'Luis Pérez'
    });
    expect(loaded).not.toHaveProperty('creditNumber');
    expect(funnelBoardDb.creditAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { waId: { $in: ['525598765432'] } } });
    const [columnPipeline] = funnelBoardDb.clienteCredito.aggregate.mock.calls.find(([pipeline]) => '$facet' in (pipeline.at(-1) ?? {})) ?? [];
    expect(columnPipeline?.[0]).toMatchObject({ $lookup: { from: 'funnelleads' } });
  });

  it('clientes sin cargados fuera de Crédito colocado (la BD no devuelve total) → la columna con 0', async () => {
    funnelBoardDb.clienteCredito.aggregate.mockResolvedValue([{ total: [], clientes: [] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(columnsOf({ text: result.text })).toStrictEqual([['CREDITO_COLOCADO', 0, 0], ['CLIENTES_CARGADOS', 0, 0]]);
  });

  it.each(['/funnel', '/funnel?tab=cartera'])('%s → 400 datos inválidos, sin tocar la BD', async (path) => {
    const result = await funnelRequest({ method: 'GET', path });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual(INVALID_DATA);
    expect(funnelDb.leadAggregate).not.toHaveBeenCalled();
  });
});

describe('POST /api/funnel/:id/move · "Mover a…"', () => {
  it('permitido → escritura condicional a la etapa vista, historial con el usuario del token y 200 con la ficha', async () => {
    const before = leadAt({ stage: 'CALIFICANDO' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });

    const json = { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_CONTESTA' };
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).card).toMatchObject({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA' });
    // spec-44 (cambio declarado): toda respuesta de "Mover a…" lleva notice; en un movimiento sin aviso, null.
    expect(JSON.parse(result.text)).toHaveProperty('notice', null);
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'CALIFICANDO' },
      { $set: { stage: 'PERDIDO', stageEnteredAt: expect.any(Date), lostReason: 'NO_CONTESTA', stageBeforeLost: 'CALIFICANDO' } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_CONTESTA', actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: expect.any(Date)
    }]]);
  });

  // spec-31 (cambio de dato aprobado por el Arquitecto): el destino de los dos 409 de concurrencia pasa de CITA_AGENDADA
  // a EN_ANALISIS, porque CITA_AGENDADA ya no se alcanza moviendo a mano; así siguen cuidando su propia regla.
  // spec-44 (cambio declarado): antes el usuario y el teléfono del body se ignoraban; ahora el body estricto da 400.
  it('el body trae username o waId (el actor sale del token) → 400 datos inválidos, sin escribir', async () => {
    const json = { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_CONTESTA', username: 'otro-usuario', waId: '520000000000' };
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });
    expect([result.status, funnelDb.leadUpdateOne.mock.calls, funnelDb.historyCreate.mock.calls]).toStrictEqual([400, [], []]);
  });

  it('la etapa ya no es la que vio el panel → 409, sin escribir', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'EN_ANALISIS' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual(ALREADY_CHANGED);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it('otro la movió entre la lectura y la escritura (la condicional no gana) → 409, sin historial', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'EN_ANALISIS' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual(ALREADY_CHANGED);
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'atrás dos etapas', lead: leadAt({ stage: 'CITA_AGENDADA' }), json: { from: 'CITA_AGENDADA', to: 'CALIFICANDO' } },
    { label: 'a PERDIDO sin motivo', lead: leadAt({ stage: 'CALIFICANDO' }), json: { from: 'CALIFICANDO', to: 'PERDIDO' } },
    {
      label: 'de PERDIDO a otra etapa que no es la que tenía',
      lead: leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }),
      json: { from: 'PERDIDO', to: 'APROBADO' }
    }
  ])('$label → 400 movimiento no permitido, sin escribir', async ({ lead, json }) => {
    funnelDb.leadByIdLean.mockResolvedValue(lead);
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual(NOT_ALLOWED);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it.each([{}, { from: 'CALIFICANDO' }, { from: 'CALIFICANDO', to: 'CARTERA' }, { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'OTRO' }])(
    'body %j → 400 datos inválidos, sin buscar a la persona',
    async (json) => {
      const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });
      expect(result.status).toBe(400);
      expect(JSON.parse(result.text)).toStrictEqual(INVALID_DATA);
      expect(funnelDb.leadFindById).not.toHaveBeenCalled();
    }
  );

  it('persona que no existe → 404', async () => {
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'NUEVO', to: 'CALIFICANDO' } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toStrictEqual(NOT_FOUND);
  });
});

// spec-14 A4a punto 5 (WD 2026-12-07): botón "Atendido" → POST /api/funnel/asesor/:conversationId/release con
// requireAuth. Saca de la cola y quita "Sin contestar"; si ya no estaba en atención, 409 con el texto aprobado.
describe('POST /api/funnel/asesor/:conversationId/release · "Atendido"', () => {
  const PATH = `/funnel/asesor/${CONVERSATION_ID}/release`;

  it('sin token → 401 sin tocar la BD', async () => {
    const result = await funnelRequest({ method: 'POST', path: PATH, authorization: null });
    expect(result.status).toBe(401);
    expect(funnelBoardDb.conversation.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('en la cola o "Sin contestar" → 204; una sola escritura condicional al filtro de la pestaña', async () => {
    funnelBoardDb.conversation.updatedLean.mockResolvedValue({ _id: new Types.ObjectId(CONVERSATION_ID) });
    const result = await funnelRequest({ method: 'POST', path: PATH });
    expect(result).toStrictEqual({ status: 204, text: '' });
    const [[filter, update, options]] = funnelBoardDb.conversation.findOneAndUpdate.mock.calls;
    expect(filter).toStrictEqual({ _id: CONVERSATION_ID, ...ATTENTION_TAB });
    expect(update).toStrictEqual([{
      $set: {
        stage: { $cond: [{ $eq: ['$stage', 'ASESOR'] }, 'start', '$stage'] },
        attention: { $cond: [{ $eq: ['$stage', 'ASESOR'] }, null, { $mergeObjects: ['$attention', { unansweredAt: null }] }] }
      }
    }]);
    // spec-14 A5a punto 1: "Atendido" tampoco mueve updatedAt (no cambia el orden de la lista de chats).
    // spec-39 (cambio declarado): mongoose 9 exige `updatePipeline: true` en cada escritura con pipeline.
    expect(options).toStrictEqual({ timestamps: false, updatePipeline: true, returnDocument: 'after', projection: { _id: 1 } });
  });

  it('ya no estaba en atención (otro la atendió) → 409 con el texto aprobado', async () => {
    const result = await funnelRequest({ method: 'POST', path: PATH });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual({
      message: 'Esta conversación ya no está en atención personalizada. Recarga el tablero.', code: 'ATENCION_YA_CERRADA'
    });
  });

  it.each(['no-es-un-id', '64b7f0c2a1b2c3d4e5f6ZZZZ'])('id %j que no es de una conversación → 400 datos inválidos, sin tocar la BD', async (id) => {
    const result = await funnelRequest({ method: 'POST', path: `/funnel/asesor/${id}/release` });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual(INVALID_DATA);
    expect(funnelBoardDb.conversation.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
