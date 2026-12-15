// Ficha "Detalles del contacto" por la conversación, GET /api/funnel/conversation/:conversationId (spec-14 Anexo A5 b):
// para abrir la ficha y el chat de quien no está en el embudo (p.ej. un cliente en "Atención personalizada").
// Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router de /api, requireAuth, Zod, services,
// mappers y errorHandler corren reales. Esperados desde spec-14:
// - Anexo A5 (b): ruta privada nueva (`requireAuth`, §23), sin teléfono en la URL; id inválido → 400 "datos
//   inválidos"; conversación que no existe → 404 `CONVERSACION_NO_ENCONTRADA` con el texto que aprobó WD ("Textos:
//   aprueba todos, incluido 'No encontramos esa conversación. Recarga el tablero.'"); responde la misma forma de detalle
//   `{ card, history, answers, conversation }`.
// - Sin persona del embudo: la tarjeta sin etapa (como los clientes cargados, A2a) y sin historial.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb, givenContactConversation } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { CONTACT_CONVERSATION, CONTACT_CONVERSATION_DTO, CONVERSATION_ID } from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';

const PATH = `/funnel/conversation/${CONVERSATION_ID}`;
const CLIENT_WAID = '525598765432';
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const CONVERSATION_NOT_FOUND = { message: 'No encontramos esa conversación. Recarga el tablero.', code: 'CONVERSACION_NO_ENCONTRADA' };

describe('GET /api/funnel/conversation/:conversationId · errores', () => {
  it('sin token → 401 sin tocar la BD', async () => {
    const result = await funnelRequest({ method: 'GET', path: PATH, authorization: null });
    expect(result.status).toBe(401);
    expect(funnelBoardDb.conversation.findById).not.toHaveBeenCalled();
  });

  it.each(['no-es-un-id', '64b7f0c2a1b2c3d4e5f6ZZZZ'])('id %j que no es de una conversación → 400 datos inválidos, sin tocar la BD', async (id) => {
    const result = await funnelRequest({ method: 'GET', path: `/funnel/conversation/${id}` });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toStrictEqual(INVALID_DATA);
    expect(funnelBoardDb.conversation.findById).not.toHaveBeenCalled();
  });

  it('la conversación no existe → 404 con el texto aprobado, sin buscar en el embudo', async () => {
    const result = await funnelRequest({ method: 'GET', path: PATH });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toStrictEqual(CONVERSATION_NOT_FOUND);
    expect(funnelDb.leadFindOne).not.toHaveBeenCalled();
  });
});

describe('GET /api/funnel/conversation/:conversationId · la ficha', () => {
  it('cliente que no está en el embudo → tarjeta sin etapa, sin historial, sin "Datos del prospecto" y con su chat', async () => {
    const conversation = { ...CONTACT_CONVERSATION, waId: CLIENT_WAID };
    funnelBoardDb.conversation.byIdLean.mockResolvedValue({ waId: CLIENT_WAID });
    givenContactConversation({ conversation, inAttention: null });
    funnelBoardDb.creditAggregate.mockResolvedValue([{ _id: CLIENT_WAID, creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }]);

    const result = await funnelRequest({ method: 'GET', path: PATH });

    expect(result.status).toBe(200);
    // spec-16: el cliente sale con el nombre del CSV en la tarjeta (sin número) y en su chat (nombre y "crédito NNNNNN").
    expect(JSON.parse(result.text)).toStrictEqual({
      card: {
        leadId: null,
        stage: null,
        lostReason: null,
        stageEnteredAt: null,
        stale: false,
        allowedMoves: [],
        conversationId: CONVERSATION_ID,
        waId: CLIENT_WAID,
        displayName: null,
        creditName: 'Ana Ruiz',
        campaignKeyword: null,
        prospect: {
          amount: null, termWeeks: null, coverageKind: null, step: null, visitDate: null, cityName: null, businessDescription: null,
          coverageCityName: null, coverageZoneName: null, businessLocation: null
        },
        attention: null,
        lastMessage: null, // spec-30: la ficha no lo lleva (Aclaración)
        block: null, // spec-35 (cambio declarado): sin bloqueo → null
        blockAttention: null, // spec-35 ronda 3 (cambio declarado): sin marca de atención → null
        pendingConfirmation: null // spec-36 (cambio declarado): sin solicitud por confirmar → sin marca
      },
      history: [],
      answers: null,
      conversation: { ...CONTACT_CONVERSATION_DTO, waId: CLIENT_WAID, creditName: 'Ana Ruiz', creditNumber: '000123' },
      // spec-17 "C1b: precisiones": sin lead, `metaEvents` viene vacío y no se consulta.
      metaEvents: [],
      // spec-31: sin solicitud de prospecto, `application` en null.
      application: null,
      // spec-35 (cambio declarado): nunca se bloqueó → historial del bloqueo vacío.
      blockHistory: [],
      // spec-46 (cambio declarado): sin tarjeta, nunca se colocó → sin monto ni frecuencia.
      placed: null
    });
    expect(funnelBoardDb.metaEventFind).not.toHaveBeenCalled();
    expect(funnelBoardDb.conversation.findById).toHaveBeenCalledWith(CONVERSATION_ID, { waId: 1 });
    expect(funnelDb.leadFindOne).toHaveBeenCalledWith({ waId: CLIENT_WAID });
    expect(funnelDb.historyFind).not.toHaveBeenCalled();
  });

  it('persona del embudo → su ficha normal: etapa, movimientos e historial por su teléfono', async () => {
    funnelBoardDb.conversation.byIdLean.mockResolvedValue({ waId: LEAD_WAID });
    funnelDb.leadFoundLean.mockResolvedValue(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    const at = new Date('2026-12-07T18:00:00.000Z');
    funnelDb.historyLean.mockResolvedValue([{ _id: new Types.ObjectId(), waId: LEAD_WAID, from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', actor: { kind: 'BOT' }, at }]);
    givenContactConversation({ conversation: CONTACT_CONVERSATION, inAttention: null });

    const result = await funnelRequest({ method: 'GET', path: PATH });

    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    expect(body.card).toMatchObject({ leadId: LEAD_ID, stage: 'SOLICITUD_COMPLETA', conversationId: CONVERSATION_ID, waId: LEAD_WAID });
    expect(body.history).toStrictEqual([
      { from: 'CALIFICANDO', to: 'SOLICITUD_COMPLETA', lostReason: null, actor: { kind: 'BOT', username: null }, at: at.toISOString() }
    ]);
    expect(body.conversation).toStrictEqual(CONTACT_CONVERSATION_DTO);
    // spec-17 "C1b: precisiones": esta ficha también lee los eventos a Meta del lead (aquí, ninguno → []).
    expect(body.metaEvents).toStrictEqual([]);
    expect(funnelBoardDb.metaEventFind).toHaveBeenCalledWith({ leadId: new Types.ObjectId(LEAD_ID) }, expect.any(Object));
    expect(funnelDb.historyFind).toHaveBeenCalledWith({ waId: LEAD_WAID });
  });
});
