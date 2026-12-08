// Rutas del tablero del embudo (spec-14 A1) por HTTP: GET /api/funnel?tab=…, GET /api/funnel/:id y
// POST /api/funnel/:id/move. Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router de /api,
// requireAuth, Zod, services, mappers y errorHandler corren reales. Esperados desde spec-14:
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
import { funnelBoardDb, givenLoadedClientsNotPlaced } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { BoardColumnFixture, BoardColumnSummary, BoardResponseFixture, ColumnsOfInput } from './helpers/funnelTest.types.js';

const NOT_FOUND = { message: 'No encontramos a esa persona en el embudo.', code: 'PERSONA_NO_ENCONTRADA' };
const NOT_ALLOWED = { message: 'Ese cambio de etapa no está permitido.', code: 'MOVIMIENTO_NO_PERMITIDO' };
const ALREADY_CHANGED = { message: 'Alguien más ya cambió la etapa de esta persona. Recarga el tablero.', code: 'ETAPA_YA_CAMBIO' };
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const PROSPECT_COLUMNS = ['NUEVO', 'CALIFICANDO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO'];
const LOST_COLUMNS = ['SIN_COBERTURA', 'SIN_NEGOCIO', 'NO_ACEPTO_AVISO', 'RECHAZADO_BURO', 'DESISTIO', 'NO_CONTESTA'];
/** Filtro de la pestaña "Atención personalizada": la cola o las marcadas "Sin contestar" (spec-14 A4a punto 4 y 7). */
const ATTENTION_TAB = { $or: [{ stage: 'ASESOR' }, { 'attention.unansweredAt': { $ne: null } }] };
const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';
const ENTERED_TWO_DAYS_AGO = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

/** Columnas de la respuesta como [clave, conteo, cuántas tarjetas]. */
function columnsOf(input: ColumnsOfInput): BoardColumnSummary[] {
  const body: BoardResponseFixture = JSON.parse(input.text);
  return body.columns.map((column) => [column.key, column.count, column.items.length]);
}

describe('las 3 rutas son privadas (requireAuth, §23)', () => {
  it.each([
    { method: 'GET' as const, path: '/funnel?tab=prospectos' },
    { method: 'GET' as const, path: `/funnel/${LEAD_ID}` },
    { method: 'POST' as const, path: `/funnel/${LEAD_ID}/move`, json: { from: 'NUEVO', to: 'CALIFICANDO' } }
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
      { waId: LEAD_WAID, fullName: 'María López', amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT' }
    ]);
    funnelBoardDb.touchesLean.mockResolvedValue([{ waId: LEAD_WAID, lastKeyword: 'HOLAQUIEROAPLICAR' }]);
    funnelBoardDb.phrasesLean.mockResolvedValue([{ keyword: 'HOLAQUIEROAPLICAR', phrase: '¡Hola! Quiero APLICAR' }]);

    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });

    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual(PROSPECT_COLUMNS.map((key) => [key, key === 'CALIFICANDO' ? 3 : 0, key === 'CALIFICANDO' ? 1 : 0]));
    expect(JSON.parse(result.text).columns[1].items[0]).toStrictEqual({
      leadId: LEAD_ID,
      stage: 'CALIFICANDO',
      lostReason: null,
      stageEnteredAt: ENTERED_TWO_DAYS_AGO.toISOString(),
      stale: true,
      allowedMoves: ['NUEVO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO'],
      waId: LEAD_WAID,
      displayName: 'María López',
      campaignKeyword: '¡Hola! Quiero APLICAR',
      prospect: { amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT', visitDate: null },
      attention: null
    });
    expect(funnelDb.leadAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { stage: { $in: PROSPECT_COLUMNS } } });
    expect(funnelBoardDb.prospectFind).toHaveBeenCalledWith(
      { waId: { $in: [LEAD_WAID] } },
      { waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, _id: 0 }
    );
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
  it.each(['prospectos', 'perdidos', 'clientes', 'asesor'])('tab %s → el contador de las 4 pestañas (clientes = colocados + cargados no colocados)', async (tab) => {
    funnelDb.leadCountDocuments.mockImplementation((filter: { stage: unknown }) =>
      Promise.resolve(filter.stage === 'PERDIDO' ? 4 : filter.stage === 'CREDITO_COLOCADO' ? 2 : 9)
    );
    givenLoadedClientsNotPlaced({ waIds: ['525598765432'], total: 41 });
    funnelBoardDb.conversation.countDocuments.mockResolvedValue(3);
    const result = await funnelRequest({ method: 'GET', path: `/funnel?tab=${tab}` });
    expect(JSON.parse(result.text).tabCounts).toStrictEqual({ prospectos: 9, perdidos: 4, clientes: 43, asesor: 3 });
    expect(funnelDb.leadCountDocuments).toHaveBeenCalledWith({ stage: { $in: PROSPECT_COLUMNS } });
    expect(funnelBoardDb.conversation.countDocuments).toHaveBeenCalledWith(ATTENTION_TAB);
  });

  it('perdidos → una columna por cada uno de los 6 motivos, en orden', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' });
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'DESISTIO', count: 1, leads: [lost] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' });
    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual(LOST_COLUMNS.map((key) => [key, key === 'DESISTIO' ? 1 : 0, key === 'DESISTIO' ? 1 : 0]));
    expect(funnelDb.leadAggregate.mock.calls[0]?.[0][2]).toMatchObject({ $group: { _id: '$lostReason' } });
  });

  it('clientes → "Crédito colocado" y los clientes cargados que no están ya ahí (con su total), sin etapa', async () => {
    givenLoadedClientsNotPlaced({ waIds: ['525598765432'], total: 41 });
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(result.status).toBe(200);
    expect(columnsOf({ text: result.text })).toStrictEqual([['CREDITO_COLOCADO', 0, 0], ['CLIENTES_CARGADOS', 41, 1]]);
    expect(JSON.parse(result.text).columns[1].items[0]).toMatchObject({ leadId: null, waId: '525598765432', stage: null, stale: false });
    const [columnPipeline] = funnelBoardDb.clienteCredito.aggregate.mock.calls.find(([pipeline]) => '$facet' in (pipeline.at(-1) ?? {})) ?? [];
    expect(columnPipeline?.[0]).toMatchObject({ $lookup: { from: 'funnelleads' } });
  });

  it('clientes sin cargados fuera de Crédito colocado (la BD no devuelve total) → la columna con 0', async () => {
    funnelBoardDb.clienteCredito.aggregate.mockResolvedValue([{ total: [], clientes: [] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(columnsOf({ text: result.text })).toStrictEqual([['CREDITO_COLOCADO', 0, 0], ['CLIENTES_CARGADOS', 0, 0]]);
  });

  // spec-14 A4a punto 7 (WD 2026-12-07): la pestaña "Atención personalizada" muestra la cola (stage ASESOR) y las que
  // salieron por las 24 h marcadas "Sin contestar"; cada tarjeta trae el id de la conversación (para "Atendido"),
  // nombre, motivo, desde cuándo espera y su estado (Escribiendo… / En espera / Sin contestar).
  it('asesor → la cola y las "Sin contestar", más recientes primero (hasta 200), con su etapa del embudo y su solicitud', async () => {
    const asesorSince = new Date('2026-12-07T15:00:00.000Z');
    funnelBoardDb.conversation.listLean.mockResolvedValue([
      {
        _id: new Types.ObjectId(CONVERSATION_ID), waId: LEAD_WAID, lastUserInteractionAt: new Date('2026-12-07T16:00:00.000Z'),
        attention: { status: 'WRITING', name: 'Ana', reason: 'no me llegó mi depósito', reasonMessages: 1, asesorSince, unansweredAt: null }
      },
      { _id: new Types.ObjectId(), waId: '525598765432', lastUserInteractionAt: new Date('2026-12-06T10:00:00.000Z') }
    ]);
    funnelBoardDb.conversation.countDocuments.mockResolvedValue(2);
    funnelDb.leadsLean.mockResolvedValue([leadAt({ stage: 'SOLICITUD_COMPLETA' })]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=asesor' });
    expect(result.status).toBe(200);
    expect(funnelBoardDb.conversation.find).toHaveBeenCalledWith(ATTENTION_TAB, { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 });
    expect(funnelBoardDb.conversation.sort).toHaveBeenCalledWith({ lastUserInteractionAt: -1 });
    expect(funnelBoardDb.conversation.limit).toHaveBeenCalledWith(200);
    expect(funnelBoardDb.conversation.countDocuments).toHaveBeenCalledWith(ATTENTION_TAB);
    const body = JSON.parse(result.text);
    expect(body.columns.map((column: BoardColumnFixture) => [column.key, column.count])).toStrictEqual([['ASESOR', 2]]);
    const [withRequest, oldQueue] = body.columns[0].items;
    expect([withRequest.waId, withRequest.stage, oldQueue.waId, oldQueue.stage]).toStrictEqual([LEAD_WAID, 'SOLICITUD_COMPLETA', '525598765432', null]);
    expect(withRequest.attention).toStrictEqual({
      conversationId: CONVERSATION_ID, name: 'Ana', reason: 'no me llegó mi depósito', waitingSince: asesorSince.toISOString(), status: 'WRITING'
    });
    // La cola vieja (sin solicitud): espera desde su último mensaje, sin nombre ni motivo, "En espera".
    expect(oldQueue.attention).toMatchObject({ name: null, reason: null, waitingSince: '2026-12-06T10:00:00.000Z', status: 'QUEUED' });
  });

  it.each(['/funnel', '/funnel?tab=cartera'])('%s → 400 datos inválidos, sin tocar la BD', async (path) => {
    const result = await funnelRequest({ method: 'GET', path });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual(INVALID_DATA);
    expect(funnelDb.leadAggregate).not.toHaveBeenCalled();
  });
});

describe('GET /api/funnel/:id · ficha con historial', () => {
  it('existe → su tarjeta y su historial (lo más reciente primero, hasta 100)', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    const at = new Date('2026-12-07T18:00:00.000Z');
    funnelDb.historyLean.mockResolvedValue([{ _id: new Types.ObjectId(), waId: LEAD_WAID, from: 'NUEVO', to: 'CALIFICANDO', actor: { kind: 'BOT' }, at }]);

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    expect(body.card).toMatchObject({ leadId: LEAD_ID, stage: 'CALIFICANDO' });
    expect(body.history).toStrictEqual([{ from: 'NUEVO', to: 'CALIFICANDO', lostReason: null, actor: { kind: 'BOT', username: null }, at: at.toISOString() }]);
    expect(funnelDb.historyFind).toHaveBeenCalledWith({ waId: LEAD_WAID });
    expect(funnelDb.historySort).toHaveBeenCalledWith({ at: -1, _id: -1 });
    expect(funnelDb.historyLimit).toHaveBeenCalledWith(100);
  });

  it.each(['no-es-un-id', '64b7f0c2a1b2c3d4e5f6ffff'])('id %j que no es de nadie → 404', async (id) => {
    const result = await funnelRequest({ method: 'GET', path: `/funnel/${id}` });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toStrictEqual(NOT_FOUND);
  });
});

describe('POST /api/funnel/:id/move · "Mover a…"', () => {
  it('permitido → escritura condicional a la etapa vista, historial con el usuario del token y 200 con la ficha', async () => {
    const before = leadAt({ stage: 'CALIFICANDO' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before).mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });

    const json = { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_CONTESTA', username: 'otro-usuario', waId: '520000000000' };
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).card).toMatchObject({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA' });
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'CALIFICANDO' },
      { $set: { stage: 'PERDIDO', stageEnteredAt: expect.any(Date), lostReason: 'NO_CONTESTA', stageBeforeLost: 'CALIFICANDO' } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'NO_CONTESTA', actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: expect.any(Date)
    }]]);
  });

  it('la etapa ya no es la que vio el panel → 409, sin escribir', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'CITA_AGENDADA' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toStrictEqual(ALREADY_CHANGED);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it('otro la movió entre la lectura y la escritura (la condicional no gana) → 409, sin historial', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'CITA_AGENDADA' } });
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
    expect(options).toStrictEqual({ new: true, projection: { _id: 1 } });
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
