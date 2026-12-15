// Caracterización de controllers/conversations.controller.ts ANTES de rehacerlo (spec-08 paso 1a.1): la lista de chats
// y la edición del estado desde el panel, por HTTP con el router y requireAuth reales. Frontera falsa:
// setup/clientes.setup.ts; context.service (updateConversationState) corre real. Reglas que se fijan:
// - Las 2 rutas son privadas: sin token → 401 y no se toca la BD (§23).
// - Lista: la consulta de siempre (más reciente primero por lastMessageAt o, si no hay, updatedAt; con el texto, tipo y
//   dirección del último mensaje). Falla la BD → 500 genérico.
// - DTO (spec-08 D10, decisión de WD + precisiones del Arquitecto; EN ROJO hasta el paso del Implementador): la lista y
//   el PATCH responden ConversationDto: id (texto), waId, stage, verificationStatus, clienteVerificado, lastMessageText,
//   lastMessageType, lastMessageDirection, lastMessageAt (ISO) y updatedAt (ISO). No salen _id, __v, lastIntent, slots,
//   subscriptionStatus, subscriptionOfferPending, noCoverageLocation, lastUserInteractionAt, createdAt ni _sortAt. Un
//   campo que el documento no trae no sale.
// - PATCH: solo se escriben los campos permitidos del body (lista blanca, §23); los demás se ignoran. Sin ninguno
//   permitido → 400 "No fields to update". Devuelve la conversación actualizada. Rareza r5 (deuda, WD): stage y
//   verificationStatus no se validan contra una lista (cualquier texto entra). Bordes Zod (WD 2026-12-03): lo que no es
//   texto ni número se ignora, un número se guarda como texto, un body que no es objeto → 400 "No fields to update";
//   ningún 400 repite lo que mandó el usuario.
// - DESPUÉS DECLARADO (spec-08, en rojo hasta el paso del Implementador): `subscriptionStatus` sale de la lista blanca;
//   el panel ya no lo escribe.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { clienteMocks as m, statePatches } from './helpers/clienteModuleMocks.js';
import { givenContactBlock } from './helpers/contactBlockStore.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';

const PANEL_WAID = '5215512345678';
const SAVED_WAID = '525512345678';

/** La consulta de la lista de chats, tal como la arma hoy el controller. */
const CONVERSATIONS_PIPELINE = [
  { $addFields: { _sortAt: { $ifNull: ['$lastMessageAt', '$updatedAt'] } } },
  { $sort: { _sortAt: -1 } },
  {
    $lookup: {
      from: 'messages',
      let: { wa: '$waId' },
      pipeline: [
        { $match: { $expr: { $eq: ['$waId', '$$wa'] } } },
        { $sort: { createdAt: -1 } },
        { $limit: 1 },
        { $project: { _id: 0, text: 1, type: 1, direction: 1, createdAt: 1 } }
      ],
      as: '_lastMsg'
    }
  },
  {
    $addFields: {
      lastMessageText: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.text', 0] }, ''] },
      lastMessageType: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.type', 0] }, 'text'] },
      lastMessageDirection: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.direction', 0] }, ''] }
    }
  },
  { $project: { _lastMsg: 0 } }
];

const NO_FIELDS = { status: 400, text: JSON.stringify({ message: 'No fields to update' }) };

/** Marca dentro de lo que manda el usuario: ninguna respuesta 400 debe repetirla (WD, bordes Zod). */
const USER_MARKER = 'USER-VALUE-MARKER';

/** Conversación completa como la devuelve Mongo (con los campos internos que el DTO no expone). */
const CONVERSATION_DOC = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a01'),
  waId: SAVED_WAID,
  stage: 'CLIENTE:MENU',
  lastIntent: 'PAGOS',
  slots: { numeroCredito: '000123' },
  verificationStatus: 'NONE',
  subscriptionStatus: 'SUSCRITO',
  subscriptionOfferPending: false,
  noCoverageLocation: { lat: 21.1, lng: -101.6 },
  clienteVerificado: true,
  lastUserInteractionAt: new Date('2026-12-02T09:59:00.000Z'),
  lastMessageAt: new Date('2026-12-02T10:00:00.000Z'),
  createdAt: new Date('2026-11-20T08:00:00.000Z'),
  updatedAt: new Date('2026-12-02T10:00:01.000Z'),
  __v: 0
};

/** CONVERSATION_DOC como la ve el panel (sin lo del último mensaje, que solo trae la lista). */
const CONVERSATION_DTO = {
  id: '64b7f0c2a1b2c3d4e5f60a01',
  waId: SAVED_WAID,
  stage: 'CLIENTE:MENU',
  verificationStatus: 'NONE',
  clienteVerificado: true,
  lastMessageAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:01.000Z',
  // spec-16: el nombre y el número del CSV de créditos de ese teléfono; sin crédito, null.
  creditName: null,
  creditNumber: null,
  // spec-56 E1c (cambio declarado): el número de cliente del crédito de su teléfono (null si no tiene).
  clientNumber: null,
  // spec-35 (cambio declarado): el sello del chat; sin bloqueo → null.
  block: null
};

describe('las rutas de conversaciones son privadas (requireAuth, §23)', () => {
  it.each([
    ['GET', '/conversations', undefined],
    ['PATCH', `/conversations/${PANEL_WAID}`, { stage: 'CLIENTE:MENU' }]
  ] as const)('%s %s sin token → 401 sin tocar la BD', async (method, routePath, json) => {
    expect((await panelRequest({ method, path: routePath, json, authorization: null })).status).toBe(401);
    expect(m.conversationAggregate).not.toHaveBeenCalled();
    expect(m.conversationFindOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('GET /api/conversations · lista de chats', () => {
  it('arma la consulta de siempre', async () => {
    await panelRequest({ method: 'GET', path: '/conversations' });
    expect(m.conversationAggregate).toHaveBeenCalledWith(CONVERSATIONS_PIPELINE);
  });

  it('devuelve cada chat como DTO; un chat viejo sin clienteVerificado ni lastMessageAt no los trae (spec-08)', async () => {
    const withLastMessage = { ...CONVERSATION_DOC, _sortAt: CONVERSATION_DOC.lastMessageAt, lastMessageText: 'Hola', lastMessageType: 'text', lastMessageDirection: 'incoming' };
    const oldChat = {
      _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a02'), waId: '525598765432', stage: 'start', lastIntent: '', slots: {},
      verificationStatus: 'NONE', createdAt: new Date('2026-10-01T08:00:00.000Z'), updatedAt: new Date('2026-10-01T08:05:00.000Z'), __v: 0,
      _sortAt: new Date('2026-10-01T08:05:00.000Z'), lastMessageText: '', lastMessageType: 'text', lastMessageDirection: ''
    };
    m.conversationAggregate.mockResolvedValue([withLastMessage, oldChat]);
    const result = await panelRequest({ method: 'GET', path: '/conversations' });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([
      { ...CONVERSATION_DTO, lastMessageText: 'Hola', lastMessageType: 'text', lastMessageDirection: 'incoming' },
      {
        id: '64b7f0c2a1b2c3d4e5f60a02', waId: '525598765432', stage: 'start', verificationStatus: 'NONE',
        lastMessageText: '', lastMessageType: 'text', lastMessageDirection: '', updatedAt: '2026-10-01T08:05:00.000Z',
        creditName: null, creditNumber: null, clientNumber: null, block: null
      }
    ]);
  });

  // spec-16 "Dónde se muestra" 1–2 y "Corrección de WD": el nombre es el del CSV ("gana el CSV"); el nombre que dio al
  // pedir atención NO sale en el DTO. Una sola lectura de créditos para toda la lista (Inventario 5), con los teléfonos
  // normalizados. Minimización: solo `creditName` y `creditNumber` (sin CLABE ni referencia).
  it('chat cuyo teléfono está en el CSV → creditName y creditNumber del CSV, aunque haya dicho otro nombre; una sola lectura', async () => {
    const withName = {
      ...CONVERSATION_DOC, attention: { status: 'QUEUED', name: 'Pedro', reason: 'mi pago', reasonMessages: 1 },
      _sortAt: CONVERSATION_DOC.lastMessageAt, lastMessageText: 'Hola', lastMessageType: 'text', lastMessageDirection: 'incoming'
    };
    const other = { ...withName, _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a03'), waId: '525598765432', attention: undefined };
    m.conversationAggregate.mockResolvedValue([withName, other]);
    m.creditAggregate.mockResolvedValue([{ _id: SAVED_WAID, creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: '0123' }]);
    const result = await panelRequest({ method: 'GET', path: '/conversations' });
    const [first, second] = JSON.parse(result.text);
    expect(first).toStrictEqual({
      ...CONVERSATION_DTO, lastMessageText: 'Hola', lastMessageType: 'text', lastMessageDirection: 'incoming', creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: '0123'
    });
    expect([second.creditName, second.creditNumber]).toStrictEqual([null, null]);
    expect(m.creditAggregate).toHaveBeenCalledTimes(1);
    expect(m.creditAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { waId: { $in: [SAVED_WAID, '525598765432'] } } });
  });

  it.each(['clabe', 'referencia', 'attentionName', 'prospectName', 'name'])('el DTO del chat no trae %s', async (field) => {
    m.conversationAggregate.mockResolvedValue([{ ...CONVERSATION_DOC, attention: { status: 'QUEUED', name: 'Pedro' } }]);
    m.creditAggregate.mockResolvedValue([{ _id: SAVED_WAID, creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: '0123' }]);
    const [chat] = JSON.parse((await panelRequest({ method: 'GET', path: '/conversations' })).text);
    expect(chat).not.toHaveProperty(field);
  });

  // spec-35: el sello del chat ("🚫 Bloqueado · <motivo>"); el bloqueo, en el formato interno (como lo guarda la app).
  it('chat de un contacto bloqueado → su sello (motivo, de dónde vino y desde cuándo); los demás, null', async () => {
    const other = { ...CONVERSATION_DOC, _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a03'), waId: '525598765432', _sortAt: CONVERSATION_DOC.lastMessageAt };
    m.conversationAggregate.mockResolvedValue([{ ...CONVERSATION_DOC, _sortAt: CONVERSATION_DOC.lastMessageAt }, other]);
    givenContactBlock({ waId: SAVED_WAID, reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: new Date('2026-12-08T15:00:00.000Z') });
    const result = await panelRequest({ method: 'GET', path: '/conversations' });
    expect(JSON.parse(result.text).map((chat: { waId: string; block: object | null }) => [chat.waId, chat.block])).toStrictEqual([
      [SAVED_WAID, { reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: '2026-12-08T15:00:00.000Z' }],
      ['525598765432', null]
    ]);
  });

  it('falla la BD → 500 con mensaje genérico', async () => {
    m.conversationAggregate.mockRejectedValue(new Error('Mongo caído'));
    expect(await panelRequest({ method: 'GET', path: '/conversations' })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error fetching conversations' })
    });
  });
});

describe('PATCH /api/conversations/:waId · el asesor cambia el estado del chat', () => {
  it('stage y verificationStatus → se escriben (waId normalizado) y se devuelve la conversación actualizada como DTO (spec-08)', async () => {
    m.conversationFindOneAndUpdate.mockResolvedValue({ ...CONVERSATION_DOC, verificationStatus: 'VERIFICADO' });
    const result = await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'CLIENTE:MENU', verificationStatus: 'VERIFICADO' } });
    expect(result.status).toBe(200);
    expect(parseJson(result.text)).toStrictEqual({ ...CONVERSATION_DTO, verificationStatus: 'VERIFICADO' });
    expect(m.conversationFindOneAndUpdate).toHaveBeenCalledWith(
      { waId: SAVED_WAID },
      { $set: { stage: 'CLIENTE:MENU', verificationStatus: 'VERIFICADO' } },
      { returnDocument: 'after' }
    );
  });

  // spec-16 "Inventario" (5): el PATCH lee el crédito de ese teléfono (`[waId]`) después de escribir.
  it('el teléfono está en el CSV → la conversación actualizada sale con creditName y creditNumber', async () => {
    m.conversationFindOneAndUpdate.mockResolvedValue(CONVERSATION_DOC);
    m.creditAggregate.mockResolvedValue([{ _id: SAVED_WAID, creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: '0123' }]);
    const result = await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'CLIENTE:MENU' } });
    expect(parseJson(result.text)).toStrictEqual({ ...CONVERSATION_DTO, creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: '0123' });
    expect(m.creditAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { waId: { $in: [SAVED_WAID] } } });
  });

  // Sin fuente escrita, fijado como está hoy: si la conversación no existe, responde 200 con `null` (sin cambio) y no
  // lee créditos.
  it('la conversación no existe → 200 null, sin leer créditos', async () => {
    m.conversationFindOneAndUpdate.mockResolvedValue(null);
    const result = await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'CLIENTE:MENU' } });
    expect([result.status, result.text]).toStrictEqual([200, 'null']);
    expect(m.creditAggregate).not.toHaveBeenCalled();
  });

  it('solo stage → solo se escribe stage', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'ASESOR' } });
    expect(statePatches()).toStrictEqual([{ stage: 'ASESOR' }]);
  });

  it('campos fuera de la lista blanca se ignoran; con uno permitido solo se escribe ese (§23)', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { verificationStatus: 'RECHAZADO', slots: { numeroCredito: '1' }, waId: '000' } });
    expect(statePatches()).toStrictEqual([{ verificationStatus: 'RECHAZADO' }]);
  });

  it.each([
    ['body vacío', {}],
    ['solo campos fuera de la lista blanca', { lastIntent: 'PAGOS', clienteVerificado: true }]
  ])('%s → 400 "No fields to update" sin escribir', async (_label, json) => {
    expect(await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json })).toStrictEqual(NO_FIELDS);
    expect(m.conversationFindOneAndUpdate).not.toHaveBeenCalled();
  });

  // Bordes Zod (WD 2026-12-03, declarados; EN ROJO hasta el paso del Implementador si hoy no aplican).
  it.each([
    ['stage null', { stage: null }],
    ['stage objeto', { stage: { valor: USER_MARKER } }],
    ['stage booleano', { stage: true }],
    ['verificationStatus lista', { verificationStatus: [USER_MARKER] }],
    ['body como lista en lugar de objeto', [USER_MARKER]]
  ])('%s → se ignora: 400 "No fields to update" sin escribir ni repetir lo que mandó el usuario', async (_label, json) => {
    const result = await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json });
    expect(result).toStrictEqual(NO_FIELDS);
    expect(result.text).not.toContain(USER_MARKER);
    expect(m.conversationFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('stage numérico → se escribe como texto', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 3 } });
    expect(statePatches()).toStrictEqual([{ stage: '3' }]);
  });

  it('stage objeto + verificationStatus texto → solo se escribe verificationStatus', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: { valor: USER_MARKER }, verificationStatus: 'VERIFICADO' } });
    expect(statePatches()).toStrictEqual([{ verificationStatus: 'VERIFICADO' }]);
  });

  it('stage con un valor que no existe → se escribe igual (rareza r5: no se valida)', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'CUALQUIER_COSA' } });
    expect(statePatches()).toStrictEqual([{ stage: 'CUALQUIER_COSA' }]);
  });

  it('falla la BD → 500 con mensaje genérico', async () => {
    m.conversationFindOneAndUpdate.mockRejectedValue(new Error('Mongo caído'));
    expect(await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'ASESOR' } })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error updating conversation' })
    });
  });
});

// DESPUÉS DECLARADO (spec-08 decisión de WD: se elimina la suscripción): EN ROJO hasta que el Implementador quite
// subscriptionStatus de la lista blanca. Hoy el panel sí lo escribe.
describe('spec-08 · el panel ya no escribe subscriptionStatus', () => {
  it('solo subscriptionStatus → 400 "No fields to update" sin escribir', async () => {
    expect(await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { subscriptionStatus: 'SUSCRITO' } })).toStrictEqual(NO_FIELDS);
    expect(m.conversationFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('stage + subscriptionStatus → solo se escribe stage', async () => {
    await panelRequest({ method: 'PATCH', path: `/conversations/${PANEL_WAID}`, json: { stage: 'start', subscriptionStatus: 'NO_SUSCRITO' } });
    expect(statePatches()).toStrictEqual([{ stage: 'start' }]);
  });
});
