// Tests puros de la ficha "Detalles del contacto" del embudo (spec-14 A5a), sin BD: "Datos del prospecto"
// (mappers/funnelDetail.mapper.ts), los nombres de estado y ciudad (mappers/coverageNames.mapper.ts, movidos tal cual
// de "Solicitudes por confirmar", §6), el id de la conversación de cada tarjeta y la respuesta de la ficha
// (mappers/funnelDto.mapper.ts). Esperados desde spec-14:
// - A5a punto 2: estado y ciudad con el nombre del catálogo o el texto de "otro"; su negocio, monto, plazo, pago
//   semanal y cobertura; `null` lo que falte. Minimización (§18, §23): solo esos campos.
// - Inventario A5: sin prospecto, `answers` es `null` (el panel no muestra el bloque).
// - A5a punto 3: `conversation` con el mapper de la lista de chats (spec-08 D10); `null` si nunca escribió.
// - spec-28 (WD 2026-12-09, "me parece bien ambas recomendaciones"): la ficha también manda el punto del negocio
//   (`businessLocation`, solo lat/lng; `null` si no lo mandó) y `outsideChosenCity` (true solo con la marca
//   UBICACION_FUERA_DE_CIUDAD). Revierte la exclusión de spec-14 ("ni ubicación").
// - Anexo A5 (b): el id de la conversación por teléfono; el id de la ruta por conversación con Zod (`isValidObjectId`),
//   inválido → 400 "Revisa los datos e intenta de nuevo.".
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { catalogIdsOf, cityNameOf, namesById, stateNameOf } from '../mappers/coverageNames.mapper.js';
import { toFunnelProspectAnswersDto } from '../mappers/funnelDetail.mapper.js';
import { toConversationIdParams, toConversationIdsByWaId, toFunnelLeadDetailDto } from '../mappers/funnelDto.mapper.js';
import { ANSWERED_PROSPECT, CITY_ID, CONTACT_CONVERSATION, CONTACT_CONVERSATION_DTO, CONVERSATION_ID, STATE_ID } from './helpers/funnelDetailFixtures.js';
import { LEAD_WAID } from './helpers/funnelFixtures.js';

const NAMES = {
  stateNames: new Map([[STATE_ID, 'Guanajuato']]),
  cityNames: new Map([[CITY_ID, 'León']])
};
const NO_NAMES = { stateNames: new Map(), cityNames: new Map() };
/** "Datos del prospecto" completos de ANSWERED_PROSPECT con los nombres de NAMES. */
const ANSWERS_DTO = {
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
};
const NOTHING_ANSWERED = {
  stateName: null, cityName: null, hasBusiness: null, businessDescription: null, businessAge: null, isMainActivity: null,
  openDays: null, amount: null, termWeeks: null, weeklyPayment: null, coverageKind: null,
  businessLocation: null, outsideChosenCity: false
};

describe('toFunnelProspectAnswersDto · "Datos del prospecto"', () => {
  it('contestó todo → sus respuestas con los nombres del catálogo, solo los 13 campos aprobados (spec-28: +businessLocation y outsideChosenCity)', () => {
    const dto = toFunnelProspectAnswersDto({ answers: { prospect: { ...ANSWERED_PROSPECT, businessAge: 'DE_1_A_3_ANOS', openDays: 'LUNES_A_SABADO', coverageKind: 'CON_COBERTURA' }, names: NAMES } });
    expect(dto).toStrictEqual(ANSWERS_DTO);
  });

  it('no ha contestado nada → cada campo en null', () => {
    expect(toFunnelProspectAnswersDto({ answers: { prospect: { flags: [] }, names: NO_NAMES } })).toStrictEqual(NOTHING_ANSWERED);
  });

  it('dijo que no tiene negocio → false (no "sin dato"); lo que no se le preguntó, null', () => {
    const dto = toFunnelProspectAnswersDto({ answers: { prospect: { hasBusiness: false, flags: [] }, names: NO_NAMES } });
    expect(dto).toStrictEqual({ ...NOTHING_ANSWERED, hasBusiness: false });
  });

  it('su ubicación cayó fuera de la ciudad que eligió (marca UBICACION_FUERA_DE_CIUDAD) → outsideChosenCity true, con su punto', () => {
    const prospect = { location: { lat: 21.5, lng: -101.2 }, flags: ['UBICACION_FUERA_DE_CIUDAD' as const] };
    const dto = toFunnelProspectAnswersDto({ answers: { prospect, names: NO_NAMES } });
    expect(dto).toStrictEqual({ ...NOTHING_ANSWERED, businessLocation: { lat: 21.5, lng: -101.2 }, outsideChosenCity: true });
  });

  it('otras marcas (negocio nuevo, otra actividad, foto repetida) → outsideChosenCity false; las marcas no salen en la ficha', () => {
    const flags = ['NEGOCIO_MENOS_6_MESES' as const, 'OTRA_ACTIVIDAD' as const, 'FOTO_REPETIDA' as const];
    const dto = toFunnelProspectAnswersDto({ answers: { prospect: { location: { lat: 21.125, lng: -101.686 }, flags }, names: NO_NAMES } });
    expect(dto).toStrictEqual({ ...NOTHING_ANSWERED, businessLocation: { lat: 21.125, lng: -101.686 }, outsideChosenCity: false });
  });
});

describe('coverageNames.mapper · nombres de estado y ciudad', () => {
  it('catalogIdsOf: los ids elegidos de la lista, en texto y sin repetir; los de "Otro" no', () => {
    const places = [
      { stateId: new Types.ObjectId(STATE_ID), cityId: new Types.ObjectId(CITY_ID) },
      { stateId: new Types.ObjectId(STATE_ID) },
      { otherStateText: 'Texas', otherCityText: 'Houston' }
    ];
    expect(catalogIdsOf({ places })).toStrictEqual({ stateIds: [STATE_ID], cityIds: [CITY_ID] });
  });

  it('namesById: el nombre de cada uno por su id en texto', () => {
    const entries = [{ _id: new Types.ObjectId(STATE_ID), name: 'Guanajuato' }];
    expect([...namesById({ entries })]).toStrictEqual([[STATE_ID, 'Guanajuato']]);
  });

  it('eligió de la lista → el nombre del catálogo (aunque también tenga texto de "Otro")', () => {
    const place = { stateId: new Types.ObjectId(STATE_ID), cityId: new Types.ObjectId(CITY_ID), otherStateText: 'X', otherCityText: 'Y' };
    expect([stateNameOf({ place, names: NAMES }), cityNameOf({ place, names: NAMES })]).toStrictEqual(['Guanajuato', 'León']);
  });

  it('escribió "Otro" → su texto', () => {
    const place = { otherStateText: 'Texas', otherCityText: 'Houston' };
    expect([stateNameOf({ place, names: NO_NAMES }), cityNameOf({ place, names: NO_NAMES })]).toStrictEqual(['Texas', 'Houston']);
  });

  // spec-14 "TESTS LISTOS A5a", decisión del Arquitecto: si se borró del catálogo, "Sin dato" (null), sin caer al
  // texto de "Otro"; igual que en "Solicitudes por confirmar".
  it('eligió de la lista pero el id ya no está en el catálogo → null', () => {
    const place = { stateId: new Types.ObjectId(STATE_ID), cityId: new Types.ObjectId(CITY_ID) };
    expect([stateNameOf({ place, names: NO_NAMES }), cityNameOf({ place, names: NO_NAMES })]).toStrictEqual([null, null]);
  });
});

describe('funnelDto.mapper · conversación de la ficha y de las tarjetas', () => {
  it('toConversationIdsByWaId: el id (en texto) de cada conversación, por teléfono', () => {
    const rows = [{ _id: new Types.ObjectId(CONVERSATION_ID), waId: LEAD_WAID, lastUserInteractionAt: new Date('2026-12-07T15:59:00.000Z') }];
    expect([...toConversationIdsByWaId({ rows })]).toStrictEqual([[LEAD_WAID, CONVERSATION_ID]]);
  });

  it('toConversationIdParams: un id de Mongo → solo ese id (lo demás se descarta)', () => {
    expect(toConversationIdParams({ params: { conversationId: CONVERSATION_ID, waId: LEAD_WAID } })).toStrictEqual({ conversationId: CONVERSATION_ID });
  });

  it.each([{}, { conversationId: 'no-es-un-id' }, { conversationId: '64b7f0c2a1b2c3d4e5f6ZZZZ' }])('toConversationIdParams %j → 400 datos inválidos', (params) => {
    expect(() => toConversationIdParams({ params })).toThrow(expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' }));
  });

  it('toFunnelLeadDetailDto: con prospecto y conversación → answers y conversation armados', () => {
    const card = { lead: null, waId: LEAD_WAID, prospect: null, campaignKeyword: null, conversationId: CONVERSATION_ID, conversation: null, cityName: null, pending: null, creditContact: null, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null };
    const prospect = { ...ANSWERED_PROSPECT, businessAge: 'DE_1_A_3_ANOS' as const, openDays: 'LUNES_A_SABADO' as const, coverageKind: 'CON_COBERTURA' as const };
    const metaEvents = [{
      eventName: 'LeadSubmitted', status: 'PENDING' as const, attempts: 0, lastErrorCode: null, lastErrorSubcode: null, lastErrorDetail: null, sentAt: null,
      updatedAt: new Date('2026-12-07T16:00:00.000Z')
    }];
    const detail = { card, history: [], answers: { prospect, names: NAMES }, conversation: CONTACT_CONVERSATION, metaEvents, application: null, blockHistory: [] };
    const dto = toFunnelLeadDetailDto({ detail, now: new Date('2026-12-07T17:00:00.000Z') });
    expect([dto.answers, dto.conversation, dto.history]).toStrictEqual([ANSWERS_DTO, CONTACT_CONVERSATION_DTO, []]);
    // spec-17 C1b: cada evento leído → su renglón (los detalles del renglón, en metaEvents.mapper.test.ts).
    expect(dto.metaEvents).toStrictEqual([
      { eventName: 'LeadSubmitted', status: 'PENDING', at: '2026-12-07T16:00:00.000Z', attempts: 0, maxAttempts: 5, errorCode: null, errorMeaning: null, errorSubcode: null, errorDetail: null }
    ]);
  });

  it('toFunnelLeadDetailDto: nunca fue prospecto ni escribió → answers y conversation en null', () => {
    const card = { lead: null, waId: LEAD_WAID, prospect: null, campaignKeyword: null, conversationId: null, conversation: null, cityName: null, pending: null, creditContact: null, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null };
    const dto = toFunnelLeadDetailDto({ detail: { card, history: [], answers: null, conversation: null, metaEvents: [], application: null, blockHistory: [] }, now: new Date() });
    expect([dto.answers, dto.conversation, dto.metaEvents, dto.application]).toStrictEqual([null, null, [], null]);
  });
});
