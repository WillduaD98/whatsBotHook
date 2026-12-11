// Caracterización de controllers/messages.controller.ts ANTES de rehacerlo (spec-08 paso 1a.1): lo que SE QUEDA del
// chat del panel (historial y enviar texto), por HTTP con los routers y requireAuth reales. Las plantillas (video de
// comprobante y piloto) están en messages.templates.routes.test.ts (partido en spec-28 para no pasar de 300 líneas);
// los recordatorios de pago, en messages.paymentReminder.test.ts; la ruta del consejo semanal
// (se borra) está en api.removedRoutes.test.ts. Frontera falsa: setup/clientes.setup.ts (modelos, WhatsApp, uploads en
// un tmp dir); context.service corre real. Comportamiento actual que se fija (cada esperado es una regla o una rareza):
// - Las 4 rutas que se quedan son privadas: sin token → 401 y no se manda ni se guarda nada (§23).
// - Historial: los mensajes del waId tal como llega en la ruta (sin normalizar), del más viejo al más nuevo.
// - Enviar texto: waId y text obligatorios (400). Rareza r4 (WD 2026-12-03, esperado declarado, EN ROJO hasta el paso
//   del Implementador): se manda a WhatsApp y se guarda con el waId normalizado, como el resto del bot (antes se mandaba
//   tal como llegó). Se guarda con el messageId que devolvió Meta.
// - Bordes Zod (WD 2026-12-03): waId/text numéricos → texto; objeto, lista o body que no es objeto → 400 con el mensaje
//   de siempre; ningún 400 repite lo que mandó el usuario; el nombre del archivo en disco sin espacios en las orillas.
// - DTO (spec-08 D10, decisión de WD + precisiones del Arquitecto; EN ROJO hasta el paso del Implementador): toda
//   respuesta con un mensaje (historial y los POST) sale como MessageDto: id (texto), waId, direction, text, type,
//   mediaUrl, mimeType, caption, metadata, status y createdAt (ISO). No salen _id, __v, updatedAt ni messageId (id de
//   Meta). Un campo que el documento no trae no sale; metadata en null o que no es objeto tampoco (WD). spec-28: el
//   DTO lleva además `location` ({lat,lng} o null).
// - Cualquier falla de BD o de Meta → 500 con un mensaje genérico. (Lo que se escribe en el log no se fija: rareza r2,
//   regla §22 que el Implementador corrige al rehacer el archivo.)
// spec-40 punto 12 (cambio declarado): el controller pasa a asyncHandler; el 500 sale del errorHandler.
// spec-49 M7 (cambio declarado): el historial sale por páginas, `{ messages, hasMore }`, de la BD falsa del chat
// (helpers/chatMessageStore.ts); las páginas, el cursor y sus bordes, en messages.chatPage.routes.test.ts.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { chatFind, failNextChatRead, givenChatMessages } from './helpers/chatMessageStore.js';
import { clienteMocks as m, OUT_IDS, persistMessagesAs, savedMessages } from './helpers/clienteModuleMocks.js';
import { PANEL_WAID, SAVED_AT, SAVED_ID, SAVED_WAID } from './helpers/messagesRoutesFixtures.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';

/** Marca dentro de lo que manda el usuario: ninguna respuesta 400 debe repetirla (WD, bordes Zod). */
const USER_MARKER = 'USER-VALUE-MARKER';

describe('las rutas del chat que se quedan son privadas (requireAuth, §23)', () => {
  it.each([
    ['GET', `/messages/${PANEL_WAID}`],
    ['POST', '/messages/send'],
    ['POST', `/chats/${PANEL_WAID}/payment-reminder`],
    ['POST', `/chats/${PANEL_WAID}/payment-proof-example`]
  ] as const)('%s %s sin token → 401, sin mandar ni guardar nada', async (method, routePath) => {
    const json = method === 'POST' ? { waId: PANEL_WAID, text: 'Hola' } : undefined;
    const result = await panelRequest({ method, path: routePath, json, authorization: null });
    expect(result.status).toBe(401);
    expect(m.sendText).not.toHaveBeenCalled();
    expect(chatFind).not.toHaveBeenCalled();
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});

describe('GET /api/messages/:waId · historial del chat', () => {
  it('los mensajes del waId tal como llega en la ruta, del más viejo al más nuevo, como DTO (spec-08) en `{ messages, hasMore }` (spec-49)', async () => {
    const incoming = {
      _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60901'), waId: PANEL_WAID, direction: 'incoming', messageId: 'wamid.IN-1',
      type: 'text', text: 'Hola', createdAt: new Date('2026-12-01T10:00:00.000Z'), updatedAt: new Date('2026-12-01T10:00:00.000Z'), __v: 0
    };
    const outgoing = {
      _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60902'), waId: PANEL_WAID, direction: 'outgoing', messageId: 'wamid.OUT-1',
      type: 'template', text: '📹 Video', mediaUrl: '/uploads/template/v.mp4', mimeType: 'video/mp4', caption: 'mi pago',
      metadata: { template: 'ejemplo_comprobante_pago' }, status: 'read',
      createdAt: new Date('2026-12-01T10:00:05.000Z'), updatedAt: new Date('2026-12-01T10:07:00.000Z'), __v: 0
    };
    givenChatMessages({ messages: [outgoing, incoming] });
    const result = await panelRequest({ method: 'GET', path: `/messages/${PANEL_WAID}` });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ hasMore: false, messages: [
      { id: '64b7f0c2a1b2c3d4e5f60901', waId: PANEL_WAID, direction: 'incoming', text: 'Hola', type: 'text', location: null, deliveryError: null, createdAt: '2026-12-01T10:00:00.000Z' },
      {
        id: '64b7f0c2a1b2c3d4e5f60902', waId: PANEL_WAID, direction: 'outgoing', text: '📹 Video', type: 'template',
        mediaUrl: '/uploads/template/v.mp4', mimeType: 'video/mp4', caption: 'mi pago', metadata: { template: 'ejemplo_comprobante_pago' },
        status: 'read', location: null, deliveryError: null, createdAt: '2026-12-01T10:00:05.000Z'
      }
    ] });
  });

  it.each([
    ['texto', 'nota suelta'],
    ['lista', ['a', 'b']],
    ['número', 5]
  ])('metadata guardada como %s → no sale en el DTO (WD 2026-12-03; antes salía tal cual)', async (_label, metadata) => {
    givenChatMessages({ messages: [{
      _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60903'), waId: PANEL_WAID, direction: 'outgoing', messageId: 'wamid.OUT-2',
      type: 'text', text: 'Hola', metadata, status: 'sent',
      createdAt: new Date('2026-12-01T10:01:00.000Z'), updatedAt: new Date('2026-12-01T10:01:00.000Z'), __v: 0
    }] });
    const result = await panelRequest({ method: 'GET', path: `/messages/${PANEL_WAID}` });
    expect(JSON.parse(result.text)).toStrictEqual({ hasMore: false, messages: [
      { id: '64b7f0c2a1b2c3d4e5f60903', waId: PANEL_WAID, direction: 'outgoing', text: 'Hola', type: 'text', status: 'sent', location: null, deliveryError: null, createdAt: '2026-12-01T10:01:00.000Z' }
    ] });
  });

  it('falla la BD → 500 con mensaje genérico', async () => {
    failNextChatRead({ error: new Error('Mongo caído') });
    expect(await panelRequest({ method: 'GET', path: `/messages/${PANEL_WAID}` })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error interno del servidor' })
    });
  });
});

describe('POST /api/messages/send · el asesor escribe desde el panel', () => {
  it.each([
    ['sin waId', { text: 'Hola' }],
    ['sin text', { waId: PANEL_WAID }],
    ['text vacío', { waId: PANEL_WAID, text: '' }],
    // Bordes Zod (WD 2026-12-03, EN ROJO hasta el paso del Implementador si hoy no aplica): objeto, lista o body lista.
    ['waId como objeto', { waId: { valor: USER_MARKER }, text: 'Hola' }],
    ['text como lista', { waId: PANEL_WAID, text: [USER_MARKER] }],
    ['body como lista en lugar de objeto', [USER_MARKER]]
  ])('%s → 400 sin mandar nada ni repetir lo que mandó el usuario', async (_label, json) => {
    const result = await panelRequest({ method: 'POST', path: '/messages/send', json });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify({ message: 'waId and text are required' }) });
    expect(result.text).not.toContain(USER_MARKER);
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.messageCreate).not.toHaveBeenCalled();
  });

  it('manda y guarda el texto con el waId normalizado (rareza r4, WD) y el messageId de Meta; responde el DTO (spec-08)', async () => {
    persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
    const result = await panelRequest({ method: 'POST', path: '/messages/send', json: { waId: PANEL_WAID, text: 'Ya quedó tu pago' } });
    expect(result.status).toBe(200);
    expect(m.sendText).toHaveBeenCalledWith({ to: SAVED_WAID, text: 'Ya quedó tu pago' });
    expect(savedMessages()).toEqual([
      expect.objectContaining({ waId: SAVED_WAID, direction: 'outgoing', status: 'sent', messageId: OUT_IDS.text, type: 'text', text: 'Ya quedó tu pago' })
    ]);
    // saveOutgoingMessage guarda metadata null: en null o ausente NO sale (WD 2026-12-03).
    expect(parseJson(result.text)).toStrictEqual({
      id: SAVED_ID, waId: SAVED_WAID, direction: 'outgoing', text: 'Ya quedó tu pago', type: 'text', status: 'sent',
      location: null, deliveryError: null, createdAt: '2026-12-03T18:30:00.000Z'
    });
  });

  // spec-14 A4a punto 4 (salida a las 24 h, marca `lastPanelReplyAt`): además de la hora del último mensaje
  // (saveOutgoingMessage), marca que el panel contestó, solo si la conversación tiene una solicitud de atención. No toca
  // el stage. Antes de la ronda 3 (línea base) solo escribía lastMessageAt.
  // spec-34 (A): el envío del panel también deja `lastTeamMessageAt` (actividad del equipo para la limpieza de prospectos).
  it('en la conversación escribe lastMessageAt, la respuesta del panel (si tiene solicitud de atención) y el mensaje del equipo; nada más', async () => {
    await panelRequest({ method: 'POST', path: '/messages/send', json: { waId: PANEL_WAID, text: 'Ya quedó tu pago' } });
    expect(m.conversationUpdateOne.mock.calls).toHaveLength(3);
    expect(m.conversationUpdateOne.mock.calls).toEqual(expect.arrayContaining([
      [{ waId: SAVED_WAID }, { $set: { lastMessageAt: expect.any(Date) } }],
      [{ waId: SAVED_WAID, attention: { $type: 'object' } }, { $set: { 'attention.lastPanelReplyAt': expect.any(Date) } }],
      [{ waId: SAVED_WAID }, { $set: { lastTeamMessageAt: expect.any(Date) } }]
    ]));
    expect(m.conversationFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('waId y text numéricos → se mandan y guardan como texto (bordes Zod, WD)', async () => {
    await panelRequest({ method: 'POST', path: '/messages/send', json: { waId: 5215512345678, text: 123 } });
    expect(m.sendText).toHaveBeenCalledWith({ to: SAVED_WAID, text: '123' });
    expect(savedMessages()).toEqual([expect.objectContaining({ waId: SAVED_WAID, text: '123' })]);
  });

  // spec-08 (Revisor + decisión A de WD): si Meta no da el id, el envío sigue y se guarda con id propio. Desde spec-34
  // la respuesta de Meta se lee dentro del envío (whatsappMessage.service): aquí llega `undefined`; el aviso del log con
  // código y ruta de cada problema se fija en whatsappSend.service.test.ts.
  it('el envío no trae el id de Meta → 200 y se guarda con id "out-…"', async () => {
    m.sendText.mockResolvedValue(undefined);
    persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
    const result = await panelRequest({ method: 'POST', path: '/messages/send', json: { waId: PANEL_WAID, text: USER_MARKER } });
    expect(result.status).toBe(200);
    expect(savedMessages()[0]?.messageId).toMatch(/^out-\d+-[a-z0-9]+$/);
  });

  it('Meta falla → 500 con mensaje genérico y no se guarda nada', async () => {
    m.sendText.mockRejectedValue(new Error('Meta caído'));
    expect(await panelRequest({ method: 'POST', path: '/messages/send', json: { waId: PANEL_WAID, text: 'Hola' } })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error interno del servidor' })
    });
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});
