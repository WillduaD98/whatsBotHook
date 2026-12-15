// Tests puros del tablero del embudo y del clic del anuncio (spec-14 A1), sin BD: lectura de lo que manda el panel
// (Zod, §17), formas que responde (ids en texto, fechas ISO, §3), el pipeline de columnas (§15), los errores del panel
// y la lectura del `ctwa_clid` del `referral`.
// Esperados desde spec-14:
// - Pestañas Prospectos, Clientes, Perdidos y Asesor (A2 y P2); en el body de "Mover a…" solo `from`, `to` y
//   `lostReason` (§23); cualquier otra forma → 400 con el genérico "Revisa los datos e intenta de nuevo.".
// - Textos de error aprobados por WD (2026-12-07, "okay, estoy de acuerdo, apruebo"): 404 "No encontramos a esa
//   persona en el embudo.", 400 "Ese cambio de etapa no está permitido.", 409 "Alguien más ya cambió la etapa de esta
//   persona. Recarga el tablero.".
// - Atorada: más de 24 horas en la misma etapa (regla 5).
// - Tope de tarjetas por columna 200 y del `ctwa_clid` 512 caracteres (Inventario A1): literales (§4).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { FunnelError } from '../errors/FunnelErrores.js';
import { readCtwaClid } from '../mappers/adReferral.mapper.js';
import {
  toCityNamesByWaId,
  toFunnelBoardDto,
  toFunnelBoardQuery,
  toFunnelCardDto,
  toFunnelColumns,
  toFunnelMoveBody,
  toFunnelProspectDetailDto,
  toFunnelStageChangeDto,
  toProspectsByWaId
} from '../mappers/funnelDto.mapper.js';
import { buildFunnelColumnsPipeline, buildLoadedClientsColumnPipeline, buildLoadedClientsCountPipeline } from '../services/funnelListPipeline.js';
import { MAX_CTWA_CLID_LENGTH } from '../shared/limits.constants.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';

const ENTERED = new Date('2026-12-06T15:00:00.000Z');
const INVALID_DATA = { status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' };

describe('FunnelError · textos y códigos del panel (WD 2026-12-07)', () => {
  it.each([
    ['PERSONA_NO_ENCONTRADA', 404, 'No encontramos a esa persona en el embudo.'],
    ['MOVIMIENTO_NO_PERMITIDO', 400, 'Ese cambio de etapa no está permitido.'],
    ['ETAPA_YA_CAMBIO', 409, 'Alguien más ya cambió la etapa de esta persona. Recarga el tablero.'],
    ['DATOS_INVALIDOS', 400, 'Revisa los datos e intenta de nuevo.'],
    // spec-14 A5 (WD: "Textos: aprueba todos, incluido 'No encontramos esa conversación. Recarga el tablero.'").
    ['CONVERSACION_NO_ENCONTRADA', 404, 'No encontramos esa conversación. Recarga el tablero.']
  ] as const)('%s → %i %j', (funnelCode, status, message) => {
    expect(new FunnelError({ funnelCode })).toMatchObject({ status, code: funnelCode, message });
  });
});

describe('toFunnelBoardQuery · la pestaña que pide el panel', () => {
  it.each(['prospectos', 'perdidos', 'clientes', 'asesor'] as const)('tab %j → se acepta', (tab) => {
    expect(toFunnelBoardQuery({ query: { tab, extra: 'x' } })).toStrictEqual({ tab });
  });

  it.each([{}, { tab: 'cartera' }, { tab: '' }, { tab: ['prospectos'] }])('query %j → 400 datos inválidos', (query) => {
    expect(() => toFunnelBoardQuery({ query })).toThrow(expect.objectContaining(INVALID_DATA));
  });
});

describe('toFunnelMoveBody · body de "Mover a…"', () => {
  // spec-44 (cambio declarado): antes una llave de más se ignoraba; ahora el body es estricto y da 400.
  it('from, to y lostReason → se aceptan tal cual', () => {
    const body = { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'DESISTIO' };
    expect(toFunnelMoveBody({ body })).toStrictEqual({ from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'DESISTIO' });
  });

  it.each([true, false])('a Perdido con No cumplió condiciones y notify %s → se acepta con su notify', (notify) => {
    const body = { from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', notify };
    expect(toFunnelMoveBody({ body })).toStrictEqual(body);
  });

  it.each([
    {},
    { from: 'CALIFICANDO' },
    { from: 'CALIFICANDO', to: 'CARTERA' },
    { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'OTRO' },
    'texto',
    // spec-44: el body es estricto (una llave de más) y notify solo va con Perdido + No cumplió condiciones.
    { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'DESISTIO', username: 'otro' },
    { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'DESISTIO', waId: '52' },
    { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'RECHAZADO_BURO', notify: true },
    { from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'RECHAZADO_BURO', notify: false },
    { from: 'CALIFICANDO', to: 'EN_ANALISIS', notify: true },
    { from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', notify: 'si' }
  ])('body %j → 400 datos inválidos', (body) => {
    expect(() => toFunnelMoveBody({ body })).toThrow(expect.objectContaining(INVALID_DATA));
  });
});

// spec-14 A2a ("Inventario A2… y decisiones", WD "3.- si"): la tarjeta lleva las etapas a las que el panel la puede
// mover (la regla del servidor, regla 4), su última campaña, el nombre y el detalle de su prospecto (monto, plazo,
// zona, en qué pregunta va y la fecha de visita; null lo que no ha contestado). Cada columna dice quién la mueve (P1).
/** spec-32: sin prospecto (o sin ubicación) la ciudad y zona de cobertura y el punto del negocio van en null. */
const NO_DETAIL = {
  amount: null, termWeeks: null, coverageKind: null, step: null, visitDate: null, cityName: null, businessDescription: null,
  coverageCityName: null, coverageZoneName: null, businessLocation: null
};
const NO_SUPPORT = {
  prospectsByWaId: new Map(), cityNameByWaId: new Map(), campaignByWaId: new Map(), conversationIdByWaId: new Map(), creditContactByWaId: new Map(),
  coverageByWaId: new Map(),
  // spec-35: los bloqueos activos de cada tarjeta.
  blockByWaId: new Map(),
  // spec-36: cuándo escribió por última vez cada teléfono (la ventana de 24 h de la marca "Por confirmar").
  lastUserInteractionByWaId: new Map()
};
/** Id de la conversación de la persona (spec-14 Anexo A5 b: va en todas las tarjetas, `null` si nunca escribió). */
const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';
const PROSPECT = {
  waId: LEAD_WAID, fullName: 'María', amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA' as const, step: 'AWAITING_VISIT' as const, outcome: 'POR_CONFIRMAR' as const, visitDate: '2026-12-10',
  businessDescription: 'Tienda de abarrotes'
};
/** spec-14 A6c: la línea de la tarjeta de prospecto, "monto · plazo · ciudad · a qué se dedica". */
const CITY_ID = '64b7f0c2a1b2c3d4e5f61101';

describe('tarjetas y columnas para el panel', () => {
  it('tarjeta con persona: id y fechas en texto, su etapa, no atorada antes de 24 h, sus movimientos, campaña y detalle', () => {
    const lead = leadAt({ stage: 'CALIFICANDO', stageEnteredAt: ENTERED });
    const card = { lead, waId: LEAD_WAID, prospect: PROSPECT, cityName: 'León', campaignKeyword: 'SURTIR', conversationId: CONVERSATION_ID, conversation: null, pending: null, creditContact: null, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null };
    expect(toFunnelCardDto({ card, now: new Date('2026-12-07T14:00:00.000Z'), withPendingMessages: false })).toStrictEqual({
      leadId: LEAD_ID,
      stage: 'CALIFICANDO',
      lostReason: null,
      stageEnteredAt: '2026-12-06T15:00:00.000Z',
      stale: false,
      // spec-31: CITA_AGENDADA ya no se ofrece desde CALIFICANDO (solo se llega confirmando la cita).
      allowedMoves: ['NUEVO', 'SOLICITUD_COMPLETA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO'],
      conversationId: CONVERSATION_ID,
      waId: LEAD_WAID,
      displayName: 'María',
      creditName: null,
      campaignKeyword: 'SURTIR',
      prospect: {
        amount: 5000, termWeeks: 8, coverageKind: 'CON_COBERTURA', step: 'AWAITING_VISIT', visitDate: '2026-12-10', cityName: 'León',
        businessDescription: 'Tienda de abarrotes',
        // spec-32: todavía no manda su ubicación → sin ciudad ni zona de cobertura ni punto.
        coverageCityName: null, coverageZoneName: null, businessLocation: null
      },
      attention: null,
      // spec-30: fuera del tablero de prospectos (o sin dato) la tarjeta no lleva quién mandó el último mensaje.
      lastMessage: null,
      // spec-35 (cambio declarado): sin bloqueo → null.
      block: null,
      blockAttention: null,
      // spec-36 (cambio declarado): su solicitud está POR_CONFIRMAR y no está en Perdido → la marca; sin fecha de su
      // último mensaje → null.
      pendingConfirmation: { lastUserInteractionAt: null }
    });
  });

  it('tarjeta en PERDIDO con más de 24 h en la etapa → su motivo, atorada y solo puede volver a la etapa en que estaba', () => {
    const lead = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'CITA_AGENDADA', stageEnteredAt: ENTERED });
    const card = { lead, waId: LEAD_WAID, prospect: null, cityName: null, campaignKeyword: null, conversationId: null, conversation: null, pending: null, creditContact: null, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null };
    const dto = toFunnelCardDto({ card, now: new Date('2026-12-07T16:00:00.000Z'), withPendingMessages: false });
    expect(dto).toMatchObject({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stale: true, allowedMoves: ['CITA_AGENDADA'] });
  });

  it('tarjeta sin persona en el embudo (cliente cargado) → sin etapa, sin fecha, nunca atorada, sin movimientos ni detalle', () => {
    const card = { lead: null, waId: LEAD_WAID, prospect: null, cityName: null, campaignKeyword: null, conversationId: null, conversation: null, pending: null, creditContact: { creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null };
    expect(toFunnelCardDto({ card, now: ENTERED, withPendingMessages: false })).toStrictEqual({
      leadId: null, stage: null, lostReason: null, stageEnteredAt: null, stale: false, allowedMoves: [], conversationId: null,
      waId: LEAD_WAID, displayName: null, campaignKeyword: null, prospect: NO_DETAIL, attention: null, lastMessage: null, block: null, blockAttention: null, pendingConfirmation: null,
      // spec-16: el nombre del CSV de créditos (resuelve "los clientes cargados salen sin nombre"); el número no va en la tarjeta.
      creditName: 'Ana Ruiz'
    });
  });

  it('detalle del prospecto: sin prospecto todo null; lo que no ha contestado, null; la pregunta en que va, tal cual', () => {
    expect(toFunnelProspectDetailDto({ prospect: null, cityName: null, coverage: null })).toStrictEqual(NO_DETAIL);
    expect(toFunnelProspectDetailDto({ prospect: { waId: LEAD_WAID, step: 'TERM', outcome: 'EN_CURSO', amount: 5000 }, cityName: null, coverage: null })).toStrictEqual({
      amount: 5000, termWeeks: null, coverageKind: null, step: 'TERM', visitDate: null, cityName: null, businessDescription: null,
      coverageCityName: null, coverageZoneName: null, businessLocation: null
    });
  });

  it('toCityNamesByWaId: la ciudad del catálogo o el texto de "Otro", por teléfono; sin ciudad no aparece', () => {
    const prospects = [
      { ...PROSPECT, waId: '525511111111', cityId: new Types.ObjectId(CITY_ID) },
      { ...PROSPECT, waId: '525522222222', otherCityText: 'Houston' },
      { ...PROSPECT, waId: '525533333333' },
      { ...PROSPECT, waId: '525544444444', cityId: new Types.ObjectId() }
    ];
    const names = { stateNames: new Map(), cityNames: new Map([[CITY_ID, 'León']]) };
    expect([...toCityNamesByWaId({ prospects, names })]).toStrictEqual([['525511111111', 'León'], ['525522222222', 'Houston']]);
  });

  it('toProspectsByWaId: un prospecto por teléfono', () => {
    expect([...toProspectsByWaId({ rows: [PROSPECT] })]).toStrictEqual([[LEAD_WAID, PROSPECT]]);
  });

  it('las columnas salen en el orden pedido, con 0 y sin tarjetas las vacías; cada tarjeta con su prospecto y campaña', () => {
    const lead = leadAt({ stage: 'CALIFICANDO' });
    const rows = [{ _id: 'CALIFICANDO' as const, count: 7, leads: [lead] }];
    const support = {
      prospectsByWaId: new Map([[LEAD_WAID, PROSPECT]]),
      cityNameByWaId: new Map([[LEAD_WAID, 'León']]),
      campaignByWaId: new Map([[LEAD_WAID, 'SURTIR']]),
      conversationIdByWaId: new Map([[LEAD_WAID, CONVERSATION_ID]]),
      creditContactByWaId: new Map([[LEAD_WAID, { creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }]]),
      // spec-32: la ciudad y zona de cobertura de cada tarjeta.
      coverageByWaId: new Map([[LEAD_WAID, { cityName: 'León', zoneName: 'Col. Centro' }]]),
      // spec-35: sin bloqueo → la tarjeta lleva `block: null`.
      blockByWaId: new Map(),
      // spec-36: cuándo escribió por última vez cada teléfono (la ventana de 24 h de la marca "Por confirmar").
      lastUserInteractionByWaId: new Map()
    };
    // spec-30: el último mensaje de cada tarjeta viene en su propio mapa (lo arma readCardLastMessages).
    const lastMessageByWaId = new Map([[LEAD_WAID, { direction: 'incoming' as const, at: ENTERED }]]);
    const columns = toFunnelColumns({ rows, keys: ['NUEVO', 'CALIFICANDO'], support, lastMessageByWaId });
    expect(columns).toStrictEqual([
      { key: 'NUEVO', count: 0, cards: [] },
      { key: 'CALIFICANDO', count: 7, cards: [{ lead, waId: LEAD_WAID, prospect: PROSPECT, cityName: 'León', campaignKeyword: 'SURTIR', conversationId: CONVERSATION_ID, conversation: null, pending: null, creditContact: { creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }, lastMessage: { direction: 'incoming', at: ENTERED }, coverage: { cityName: 'León', zoneName: 'Col. Centro' }, block: null, blockAttention: null, lastUserInteractionAt: null }] }
    ]);
    const tabCounts = { prospectos: 7, perdidos: 0, clientes: 0, asesor: 0 };
    const dto = toFunnelBoardDto({ tab: 'prospectos', board: { columns, tabCounts, pendingConfirmationCount: 0 }, now: ENTERED });
    expect(dto.tabCounts).toStrictEqual(tabCounts);
    expect(dto.columns.map((column) => [column.key, column.count, column.movedBy, column.items.length]))
      .toStrictEqual([['NUEVO', 0, 'BOT', 0], ['CALIFICANDO', 7, 'BOT', 1]]);
  });

  it('una tarjeta sin prospecto, campaña ni conversación en los datos de apoyo → null en los tres', () => {
    const lead = leadAt({ stage: 'NUEVO' });
    const [column] = toFunnelColumns({ rows: [{ _id: 'NUEVO', count: 1, leads: [lead] }], keys: ['NUEVO'], support: NO_SUPPORT, lastMessageByWaId: new Map() });
    expect(column?.cards).toStrictEqual([{ lead, waId: LEAD_WAID, prospect: null, cityName: null, campaignKeyword: null, conversationId: null, conversation: null, pending: null, creditContact: null, lastMessage: null, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null }]);
  });

  it('historial: from null en la entrada a NUEVO; el usuario solo cuando lo movió el panel; fecha ISO', () => {
    const at = new Date('2026-12-07T18:00:00.000Z');
    const base = { _id: new Types.ObjectId(), waId: LEAD_WAID, at };
    expect(toFunnelStageChangeDto({ change: { ...base, to: 'NUEVO', actor: { kind: 'BOT' } } })).toStrictEqual({
      from: null, to: 'NUEVO', lostReason: null, actor: { kind: 'BOT', username: null }, at: '2026-12-07T18:00:00.000Z'
    });
    const byPanel = { ...base, from: 'CALIFICANDO' as const, to: 'PERDIDO' as const, lostReason: 'DESISTIO' as const, actor: { kind: 'PANEL' as const, username: 'panel-tester' } };
    expect(toFunnelStageChangeDto({ change: byPanel })).toStrictEqual({
      from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'DESISTIO', actor: { kind: 'PANEL', username: 'panel-tester' }, at: '2026-12-07T18:00:00.000Z'
    });
  });
});

describe('buildFunnelColumnsPipeline · columnas del tablero', () => {
  it('solo las etapas pedidas, las más viejas primero, agrupadas con su conteo y hasta 200 tarjetas', () => {
    expect(buildFunnelColumnsPipeline({ stages: ['PERDIDO'], groupBy: 'lostReason' })).toStrictEqual([
      { $match: { stage: { $in: ['PERDIDO'] } } },
      { $sort: { stageEnteredAt: 1, _id: 1 } },
      { $group: { _id: '$lostReason', count: { $sum: 1 }, leads: { $push: '$$ROOT' } } },
      { $project: { count: 1, leads: { $slice: ['$leads', 200] } } }
    ]);
  });
});

// spec-14 "A2a, pestaña Clientes, sin duplicados": la pestaña cuenta personas; quien está en Crédito colocado y además
// en ClienteCredito sale solo en Crédito colocado. Comparación por waId (los dos lados ya se guardan normalizados).
describe('clientes cargados que no están ya en Crédito colocado (pipelines)', () => {
  const NOT_PLACED = [
    {
      $lookup: {
        from: 'funnelleads',
        let: { waId: '$waId' },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ['$waId', '$$waId'] }, { $eq: ['$stage', 'CREDITO_COLOCADO'] }] } } },
          { $project: { _id: 1 } }
        ],
        as: 'placedLead'
      }
    },
    { $match: { placedLead: { $size: 0 } } }
  ];

  it('columna: excluye a los colocados; total y hasta 200 tarjetas, los primeros cargados primero, solo el teléfono', () => {
    expect(buildLoadedClientsColumnPipeline({ funnelLeadsCollection: 'funnelleads' })).toStrictEqual([
      ...NOT_PLACED,
      {
        $facet: {
          total: [{ $count: 'count' }],
          clientes: [{ $sort: { createdAt: 1, _id: 1 } }, { $limit: 200 }, { $project: { waId: 1, _id: 0 } }]
        }
      }
    ]);
  });

  it('conteo de la pestaña: la misma exclusión y un solo número', () => {
    expect(buildLoadedClientsCountPipeline({ funnelLeadsCollection: 'funnelleads' })).toStrictEqual([...NOT_PLACED, { $count: 'count' }]);
  });
});

describe('readCtwaClid · el clic del anuncio en el referral (Zod)', () => {
  it('mensaje con referral.ctwa_clid → el clid; lo demás del referral no se lee', () => {
    expect(readCtwaClid({ value: { type: 'text', referral: { source_type: 'ad', ctwa_clid: 'ARAkLmN0' } } })).toBe('ARAkLmN0');
  });

  it('clid de 512 caracteres → se acepta; de 513 → se ignora', () => {
    expect(readCtwaClid({ value: { referral: { ctwa_clid: 'a'.repeat(MAX_CTWA_CLID_LENGTH) } } })).toHaveLength(512);
    expect(readCtwaClid({ value: { referral: { ctwa_clid: 'a'.repeat(MAX_CTWA_CLID_LENGTH + 1) } } })).toBeNull();
  });

  it.each([
    ['sin referral', { type: 'text' }],
    ['referral sin ctwa_clid', { referral: { source_type: 'ad' } }],
    ['ctwa_clid vacío', { referral: { ctwa_clid: '' } }],
    ['ctwa_clid que no es texto', { referral: { ctwa_clid: 123 } }],
    ['referral que no es objeto', { referral: 'ad' }],
    ['mensaje que no es objeto', 'texto']
  ])('%s → null', (_label, value) => {
    expect(readCtwaClid({ value })).toBeNull();
  });
});
