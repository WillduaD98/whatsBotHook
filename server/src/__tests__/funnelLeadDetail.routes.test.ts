// Ficha "Detalles del contacto" por la persona del embudo, GET /api/funnel/:id (spec-14 A1, A2a y A5a). Frontera
// falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router de /api, requireAuth, services, mappers y
// errorHandler corren reales. Esperados desde spec-14:
// - A1: la ficha es la tarjeta y su historial (lo más reciente primero, hasta 100); 404 si no existe.
// - A2a: la tarjeta lleva el nombre (título, `cardTitle`), la última campaña y el resumen del prospecto.
// - A5a punto 2 e Inventario A5: "Datos del prospecto" (`answers`): estado y ciudad (nombre del catálogo o el texto de
//   "otro"), su negocio, monto, plazo, pago semanal y cobertura; `null` lo que no contestó y `answers: null` si nunca
//   fue prospecto. Minimización (§18, §23): ni nombre completo, ni fotos, ni comprobante.
// - spec-28 (WD 2026-12-09, "me parece bien ambas recomendaciones"; revierte "ni ubicación ni flags" de spec-14 solo
//   para "Datos del prospecto"): lee `location` y `flags` y manda `businessLocation` ({lat,lng} o null) y
//   `outsideChosenCity` (true solo con la marca UBICACION_FUERA_DE_CIUDAD). Las marcas no salen; el resumen de la
//   tarjeta sigue sin leer ubicación ni marcas.
// - A5a punto 3: `conversation` con el mapper de la lista de chats (spec-08 D10); `null` si nunca escribió.
// - Anexo A5 (b): `conversationId` en la tarjeta; su solicitud (`attention`) solo si está en "Atención personalizada".
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb, givenContactConversation } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import {
  ANSWERED_PROSPECT, CITY_ID, CONTACT_CONVERSATION, CONTACT_CONVERSATION_DTO, CONVERSATION_ID, STATE_ID
} from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';

const ENTERED_AN_HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000);
const NOT_FOUND = { message: 'No encontramos a esa persona en el embudo.', code: 'PERSONA_NO_ENCONTRADA' };
/** Movimientos del panel desde CALIFICANDO: adelante a cualquiera, atrás una, o a Perdido (spec-14 regla 4). */
const MOVES_FROM_CALIFICANDO = ['NUEVO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO'];
/** Filtro de la pestaña "Atención personalizada" (spec-14 A4a). */
const ATTENTION_TAB = { $or: [{ stage: 'ASESOR' }, { 'attention.unansweredAt': { $ne: null } }] };
/** Campos del prospecto que nunca se leen para el resumen de la tarjeta (§18, §23). */
const NEVER_READ = ['fullName', 'location', 'businessPhotos', 'addressProof', 'flags', 'matchedCircleId', 'privacyAcceptedAt', 'confirmedBy'];
/** Campos que "Datos del prospecto" nunca lee (§18, §23); `location` y `flags` sí desde spec-28. */
const NEVER_READ_IN_ANSWERS = ['fullName', 'businessPhotos', 'addressProof', 'matchedCircleId', 'privacyAcceptedAt', 'confirmedBy'];
/** "Datos del prospecto" de quien empezó pero no ha contestado nada: todo `null`. */
const NOTHING_ANSWERED = {
  stateName: null, cityName: null, hasBusiness: null, businessDescription: null, businessAge: null, isMainActivity: null,
  openDays: null, amount: null, termWeeks: null, weeklyPayment: null, coverageKind: null,
  businessLocation: null, outsideChosenCity: false
};

/** La persona del embudo en CALIFICANDO desde hace una hora (no atorada). */
function givenLeadInCalificando(): void {
  funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO', stageEnteredAt: ENTERED_AN_HOUR_AGO }));
}

describe('GET /api/funnel/:id · ficha completa', () => {
  it('prospecto que contestó, llegó por campaña y escribió → tarjeta, historial, "Datos del prospecto" y conversación', async () => {
    givenLeadInCalificando();
    funnelBoardDb.prospectNamesLean.mockResolvedValue([
      {
        waId: LEAD_WAID, fullName: 'María López', amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT', visitDate: 'martes 9',
        cityId: new Types.ObjectId(CITY_ID), businessDescription: 'Tienda de abarrotes'
      }
    ]);
    funnelBoardDb.touchesLean.mockResolvedValue([{ waId: LEAD_WAID, lastKeyword: 'HOLAQUIEROAPLICAR' }]);
    funnelBoardDb.phrasesLean.mockResolvedValue([{ keyword: 'HOLAQUIEROAPLICAR', phrase: '¡Hola! Quiero APLICAR' }]);
    funnelBoardDb.answersLean.mockResolvedValue(ANSWERED_PROSPECT);
    funnelBoardDb.stateNamesLean.mockResolvedValue([{ _id: new Types.ObjectId(STATE_ID), name: 'Guanajuato' }]);
    funnelBoardDb.cityNamesLean.mockResolvedValue([{ _id: new Types.ObjectId(CITY_ID), name: 'León' }]);
    givenContactConversation({ conversation: CONTACT_CONVERSATION, inAttention: null });

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({
      card: {
        leadId: LEAD_ID,
        stage: 'CALIFICANDO',
        lostReason: null,
        stageEnteredAt: ENTERED_AN_HOUR_AGO.toISOString(),
        stale: false,
        allowedMoves: MOVES_FROM_CALIFICANDO,
        conversationId: CONVERSATION_ID,
        waId: LEAD_WAID,
        displayName: 'María López',
        creditName: null,
        campaignKeyword: '¡Hola! Quiero APLICAR',
        prospect: {
          amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'RESULT', visitDate: 'martes 9', cityName: 'León',
          businessDescription: 'Tienda de abarrotes'
        },
        attention: null
      },
      history: [],
      answers: {
        stateName: 'Guanajuato',
        cityName: 'León',
        hasBusiness: true,
        businessDescription: 'Tienda de abarrotes',
        businessAge: 'DE_1_A_3_ANOS',
        isMainActivity: true,
        openDays: 'LUNES_A_SABADO',
        amount: 5000,
        termWeeks: 8,
        weeklyPayment: 750,
        coverageKind: 'CON_COBERTURA',
        businessLocation: { lat: 21.125, lng: -101.686 },
        outsideChosenCity: false
      },
      conversation: CONTACT_CONVERSATION_DTO,
      metaEvents: []
    });
  });

  // spec-17 C1b punto 4 y "decisiones C1b" (1, 2): los eventos a Meta del lead, en una lectura por su id, del más viejo
  // al más nuevo; `at` = sentAt si se mandó, si no updatedAt; `maxAttempts` 5; sin ctwaClid ni fbtraceId.
  it('lead con eventos a Meta → metaEvents con estado, cuándo, intentos y su error explicado', async () => {
    givenLeadInCalificando();
    funnelBoardDb.metaEventsLean.mockResolvedValue([
      { eventName: 'LeadSubmitted', status: 'FAILED', attempts: 5, lastErrorCode: '190', sentAt: null, updatedAt: new Date('2026-12-08T10:00:00.000Z') },
      { eventName: 'LeadSubmitted', status: 'SENT', attempts: 2, lastErrorCode: null, sentAt: new Date('2026-12-08T10:42:00.000Z'), updatedAt: new Date('2026-12-08T10:42:01.000Z') }
    ]);

    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);

    expect(body.metaEvents).toStrictEqual([
      { eventName: 'LeadSubmitted', status: 'FAILED', at: '2026-12-08T10:00:00.000Z', attempts: 5, maxAttempts: 5, errorCode: '190', errorMeaning: 'El token no es válido o expiró' },
      { eventName: 'LeadSubmitted', status: 'SENT', at: '2026-12-08T10:42:00.000Z', attempts: 2, maxAttempts: 5, errorCode: null, errorMeaning: null }
    ]);
    expect(funnelBoardDb.metaEventFind.mock.calls).toStrictEqual([[
      { leadId: new Types.ObjectId(LEAD_ID) },
      { eventName: 1, status: 1, attempts: 1, lastErrorCode: 1, sentAt: 1, updatedAt: 1, _id: 0 }
    ]]);
    expect(funnelBoardDb.metaEventSort).toHaveBeenCalledWith({ createdAt: 1 });
  });

  it('historial: por su teléfono, lo más reciente primero, hasta 100', async () => {
    givenLeadInCalificando();
    const at = new Date('2026-12-07T18:00:00.000Z');
    funnelDb.historyLean.mockResolvedValue([{ _id: new Types.ObjectId(), waId: LEAD_WAID, from: 'NUEVO', to: 'CALIFICANDO', actor: { kind: 'BOT' }, at }]);

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(JSON.parse(result.text).history).toStrictEqual([
      { from: 'NUEVO', to: 'CALIFICANDO', lostReason: null, actor: { kind: 'BOT', username: null }, at: at.toISOString() }
    ]);
    expect(funnelDb.historyFind).toHaveBeenCalledWith({ waId: LEAD_WAID });
    expect(funnelDb.historySort).toHaveBeenCalledWith({ at: -1, _id: -1 });
    expect(funnelDb.historyLimit).toHaveBeenCalledWith(100);
  });

  it('eligió "Otro" estado y ciudad → sus textos, sin buscar nombres en el catálogo', async () => {
    givenLeadInCalificando();
    funnelBoardDb.answersLean.mockResolvedValue({ otherStateText: 'Texas', otherCityText: 'Houston', flags: [] });

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(JSON.parse(result.text).answers).toStrictEqual({ ...NOTHING_ANSWERED, stateName: 'Texas', cityName: 'Houston' });
    expect(funnelBoardDb.stateFind).toHaveBeenCalledWith({ _id: { $in: [] } }, { name: 1 });
    expect(funnelBoardDb.cityFind).toHaveBeenCalledWith({ _id: { $in: [] } }, { name: 1 });
  });

  it('empezó como prospecto pero no ha contestado nada → "Datos del prospecto" con todo en null', async () => {
    givenLeadInCalificando();
    funnelBoardDb.answersLean.mockResolvedValue({ flags: [] });

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(JSON.parse(result.text).answers).toStrictEqual(NOTHING_ANSWERED);
  });

  it('su ubicación cayó fuera de la ciudad que eligió → el punto de su negocio y outsideChosenCity true; las marcas no salen', async () => {
    givenLeadInCalificando();
    funnelBoardDb.answersLean.mockResolvedValue({ location: { lat: 21.5, lng: -101.2 }, flags: ['OTRA_ACTIVIDAD', 'UBICACION_FUERA_DE_CIUDAD'] });

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(JSON.parse(result.text).answers).toStrictEqual({
      ...NOTHING_ANSWERED, businessLocation: { lat: 21.5, lng: -101.2 }, outsideChosenCity: true
    });
  });

  it('nunca fue prospecto, ni llegó por campaña, ni escribió → answers, conversation, nombre y campaña en null', async () => {
    givenLeadInCalificando();

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    const body = JSON.parse(result.text);
    expect([body.answers, body.conversation]).toStrictEqual([null, null]);
    expect([body.card.displayName, body.card.campaignKeyword, body.card.conversationId, body.card.attention]).toStrictEqual([null, null, null, null]);
    expect(body.card.prospect).toStrictEqual({
      amount: null, termWeeks: null, coverageKind: null, step: null, visitDate: null, cityName: null, businessDescription: null
    });
  });

  // spec-14 A6c ("A6c, forma exacta"): en la ficha, `pending` trae además la lista (los 5 más nuevos, del más viejo al
  // más nuevo; el aggregate ya los corta, attentionPendingPipeline.test.ts) con su hora en ISO.
  it('está en "Atención personalizada" → la tarjeta trae su solicitud y sus pendientes con la lista (lectura con el filtro de la pestaña)', async () => {
    givenLeadInCalificando();
    const asesorSince = new Date('2026-12-07T15:00:00.000Z');
    const attention = { status: 'WRITING' as const, name: 'Ana', reason: 'no me llegó mi depósito', reasonMessages: 1, asesorSince, unansweredAt: null };
    givenContactConversation({
      conversation: { ...CONTACT_CONVERSATION, stage: 'ASESOR', attention },
      inAttention: { _id: new Types.ObjectId(CONVERSATION_ID), waId: LEAD_WAID, lastUserInteractionAt: new Date('2026-12-07T15:59:00.000Z'), attention }
    });

    funnelBoardDb.messageAggregate.mockResolvedValue([{
      _id: LEAD_WAID, count: 6, oldestAt: new Date('2026-12-07T16:00:00.000Z'),
      messages: [
        { at: new Date('2026-12-07T16:01:00.000Z'), type: 'text', text: 'hola' },
        { at: new Date('2026-12-07T16:02:00.000Z'), type: 'image', text: '', caption: 'mi comprobante' },
        { at: new Date('2026-12-07T16:03:00.000Z'), type: 'image', text: '' },
        { at: new Date('2026-12-07T16:04:00.000Z'), type: 'audio', text: '' },
        { at: new Date('2026-12-07T16:05:00.000Z'), type: 'text', text: '¿me ayudan?' }
      ]
    }]);

    const result = await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(JSON.parse(result.text).card.attention).toStrictEqual({
      conversationId: CONVERSATION_ID, name: 'Ana', reason: 'no me llegó mi depósito', waitingSince: asesorSince.toISOString(), status: 'WRITING',
      pending: {
        count: 6,
        oldestAt: '2026-12-07T16:00:00.000Z',
        last: { type: 'text', text: '¿me ayudan?' },
        messages: [
          { type: 'text', text: 'hola', at: '2026-12-07T16:01:00.000Z' },
          { type: 'image', text: 'mi comprobante', at: '2026-12-07T16:02:00.000Z' },
          { type: 'image', text: null, at: '2026-12-07T16:03:00.000Z' },
          { type: 'audio', text: null, at: '2026-12-07T16:04:00.000Z' },
          { type: 'text', text: '¿me ayudan?', at: '2026-12-07T16:05:00.000Z' }
        ]
      }
    });
    // Solo los entrantes de esa persona después de que entró a la cola (estricto).
    expect(funnelBoardDb.messageAggregate.mock.calls[0]?.[0][0]).toStrictEqual({
      $match: { $or: [{ waId: LEAD_WAID, direction: 'incoming', createdAt: { $gt: asesorSince } }] }
    });
    expect(funnelBoardDb.conversation.findOne).toHaveBeenCalledWith(
      { waId: LEAD_WAID, ...ATTENTION_TAB },
      { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 }
    );
  });

  it.each(['no-es-un-id', '64b7f0c2a1b2c3d4e5f6ffff'])('id %j que no es de nadie → 404', async (id) => {
    const result = await funnelRequest({ method: 'GET', path: `/funnel/${id}` });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toStrictEqual(NOT_FOUND);
  });
});

describe('GET /api/funnel/:id · qué lee (minimización, §18 y §23)', () => {
  it('lee por su teléfono: resumen de la tarjeta, "Datos del prospecto" y su conversación, cada uno con su proyección', async () => {
    givenLeadInCalificando();
    funnelBoardDb.answersLean.mockResolvedValue(ANSWERED_PROSPECT);

    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(funnelBoardDb.prospectFind.mock.calls).toStrictEqual([[
      { waId: { $in: [LEAD_WAID] } },
      { waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, cityId: 1, otherCityText: 1, businessDescription: 1, _id: 0 }
    ]]);
    expect(funnelBoardDb.prospectFindOne.mock.calls).toStrictEqual([[
      { waId: LEAD_WAID },
      {
        stateId: 1, cityId: 1, otherStateText: 1, otherCityText: 1, hasBusiness: 1, businessDescription: 1, businessAge: 1,
        isMainActivity: 1, openDays: 1, amount: 1, termWeeks: 1, weeklyPayment: 1, coverageKind: 1, location: 1, flags: 1, _id: 0
      }
    ]]);
    expect(funnelBoardDb.stateFind).toHaveBeenCalledWith({ _id: { $in: [STATE_ID] } }, { name: 1 });
    expect(funnelBoardDb.cityFind).toHaveBeenCalledWith({ _id: { $in: [CITY_ID] } }, { name: 1 });
    expect(funnelBoardDb.conversation.find).toHaveBeenCalledWith({ waId: { $in: [LEAD_WAID] } }, { _id: 1, waId: 1 });
    expect(funnelBoardDb.conversation.findOne).toHaveBeenCalledWith({ waId: LEAD_WAID });
  });

  it.each(NEVER_READ_IN_ANSWERS)('"Datos del prospecto" no pide %s', async (field) => {
    givenLeadInCalificando();

    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    const [call] = funnelBoardDb.prospectFindOne.mock.calls;
    expect(call?.[1]).not.toHaveProperty(field);
  });

  it('no está en "Atención personalizada" → no lee mensajes', async () => {
    givenLeadInCalificando();
    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });
    expect(funnelBoardDb.messageAggregate).not.toHaveBeenCalled();
  });

  it.each(NEVER_READ.filter((field) => field !== 'fullName'))('el resumen de la tarjeta no pide %s (el nombre sí: es su título)', async (field) => {
    givenLeadInCalificando();

    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    const [call] = funnelBoardDb.prospectFind.mock.calls;
    expect(call?.[1]).not.toHaveProperty(field);
  });
});
