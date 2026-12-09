// Reglas puras de la limpieza de prospectos inactivos (mappers/prospectPurge.mapper.ts, spec-34). Esperados desde el spec:
// - el registro de análisis NO lleva nombre, teléfono, waId, fotos, conversación ni coordenadas; sí fechas, origen,
//   hasta dónde llegó, lo que pidió, dónde (nombres), marcas y su negocio (D3);
// - la descripción se corta en 500 caracteres + "…" (D6, 501 en total, como spec-29);
// - entran todos los que se borran, terminaran o no el embudo (sin solicitud ni tarjeta → partes en null);
// - un bloqueo en cualquier formato del teléfono (52 o 521) protege ("ante la duda, no se borra");
// - se borran sus archivos: los del chat, las fotos del negocio y el comprobante;
// - el aviso cuenta por etapa; quien no tiene tarjeta cuenta en "SIN_ETAPA".
import { describe, expect, it } from 'vitest';
import { prospectMediaUrlsOf, purgeableCandidates, tallyPurgeByStage, toProspectArchiveRecord } from '../mappers/prospectPurge.mapper.js';
import type { ProspectArchiveSourceInput } from '../types/prospectPurge.types.js';
import { waIdListVariants, waIdVariants } from '../utils/normalize.js';
import { leadAt } from './helpers/funnelFixtures.js';
import {
  OTHER_PLACE_PROSPECT,
  PURGE_CIRCLE_ID,
  PURGE_CITY_ID,
  PURGE_CONVERSATION,
  PURGE_FULL_NAME,
  PURGE_PROSPECT,
  PURGE_STATE_ID,
  PURGE_WAID,
  PURGE_WAID_521
} from './helpers/prospectPurgeFixtures.js';

/** Cuándo se pasó al registro. */
const PURGED_AT = new Date('2026-12-02T09:00:00.000Z');

/** La persona completa: campaña, tarjeta en Calificando, solicitud a medias, nombres del catálogo y su zona. */
const FULL_SOURCE: ProspectArchiveSourceInput = {
  conversation: PURGE_CONVERSATION,
  prospect: PURGE_PROSPECT,
  lead: leadAt({ stage: 'CALIFICANDO' }),
  touch: { firstKeyword: 'CREDITO', lastKeyword: 'NEGOCIO' },
  hasAdReferral: false,
  names: { stateNames: new Map([[PURGE_STATE_ID, 'Guanajuato']]), cityNames: new Map([[PURGE_CITY_ID, 'León']]) },
  zoneName: 'León Centro',
  now: PURGED_AT
};

/** Quien solo escribió al bot: sin solicitud, sin tarjeta, sin campaña ni anuncio. */
const BARE_SOURCE: ProspectArchiveSourceInput = {
  ...FULL_SOURCE,
  prospect: null,
  lead: null,
  touch: null,
  names: { stateNames: new Map(), cityNames: new Map() },
  zoneName: null
};

describe('waIdVariants / waIdListVariants · las dos formas del teléfono de México', () => {
  it.each([
    ['52 + 10', PURGE_WAID],
    ['521 + 10', PURGE_WAID_521]
  ])('%s → [52…, 521…]', (_label, waId) => {
    expect(waIdVariants({ waId })).toStrictEqual(['525598765432', '5215598765432']);
  });

  it('otro país → solo él', () => {
    expect(waIdVariants({ waId: '14155550100' })).toStrictEqual(['14155550100']);
  });

  it('varias, sin repetir (la misma persona en los dos formatos cuenta una vez)', () => {
    expect(waIdListVariants({ waIds: [PURGE_WAID, PURGE_WAID_521, '14155550100'] })).toStrictEqual([
      '525598765432',
      '5215598765432',
      '14155550100'
    ]);
  });
});

describe('purgeableCandidates · un bloqueo en cualquier formato protege', () => {
  const other = { ...PURGE_CONVERSATION, waId: '525511112222' };

  it.each([
    ['guardado con 52', PURGE_WAID],
    ['guardado con 521', PURGE_WAID_521]
  ])('su crédito %s → no se borra; la otra sí', (_label, blocked) => {
    expect(purgeableCandidates({ candidates: [PURGE_CONVERSATION, other], blockedWaIds: [blocked] })).toStrictEqual([other]);
  });

  it('sin bloqueos → todas', () => {
    expect(purgeableCandidates({ candidates: [PURGE_CONVERSATION, other], blockedWaIds: [] })).toStrictEqual([PURGE_CONVERSATION, other]);
  });
});

describe('toProspectArchiveRecord · el registro anónimo de análisis', () => {
  it('persona completa → fechas, origen, embudo, solicitud, lugar por nombre, marcas y negocio', () => {
    expect(toProspectArchiveRecord(FULL_SOURCE)).toStrictEqual({
      conversationId: PURGE_CONVERSATION._id,
      arrivedAt: new Date('2026-10-01T16:00:00.000Z'),
      lastActivityAt: new Date('2026-11-02T05:00:00.000Z'),
      origin: 'CAMPAIGN',
      firstCampaignKeyword: 'CREDITO',
      lastCampaignKeyword: 'NEGOCIO',
      funnelStage: 'CALIFICANDO',
      lostReason: null,
      stageBeforeLost: null,
      prospectStep: 'PHOTOS',
      prospectOutcome: 'EN_CURSO',
      amount: 5000,
      termWeeks: 8,
      weeklyPayment: 750,
      stateName: 'Guanajuato',
      cityName: 'León',
      zoneName: 'León Centro',
      coverageKind: 'CON_COBERTURA',
      flags: ['UBICACION_FUERA_DE_CIUDAD'],
      hasBusiness: true,
      businessAge: 'DE_1_A_3_ANOS',
      isMainActivity: true,
      openDays: 'LUNES_A_SABADO',
      businessDescription: 'Tienda de abarrotes',
      purgedAt: new Date('2026-12-02T09:00:00.000Z')
    });
  });

  it('no lleva nombre, teléfono, waId, fotos, comprobante, coordenadas ni ids de catálogo', () => {
    const record = toProspectArchiveRecord(FULL_SOURCE);
    const written = JSON.stringify(record);
    for (const personal of [PURGE_FULL_NAME, '5598765432', 'purge-fachada', 'purge-comprobante', '21.125', '-101.686', PURGE_CIRCLE_ID]) {
      expect(written).not.toContain(personal);
    }
    for (const field of ['waId', 'fullName', 'location', 'businessPhotos', 'addressProof', 'stateId', 'cityId', 'matchedCircleId']) {
      expect(record).not.toHaveProperty(field);
    }
  });

  it('solo escribió al bot (sin solicitud ni tarjeta) → entra igual, DIRECT, con todo lo demás en null y sin marcas', () => {
    expect(toProspectArchiveRecord(BARE_SOURCE)).toStrictEqual({
      conversationId: PURGE_CONVERSATION._id,
      arrivedAt: new Date('2026-10-01T16:00:00.000Z'),
      lastActivityAt: new Date('2026-11-02T05:00:00.000Z'),
      origin: 'DIRECT',
      firstCampaignKeyword: null,
      lastCampaignKeyword: null,
      funnelStage: null,
      lostReason: null,
      stageBeforeLost: null,
      prospectStep: null,
      prospectOutcome: null,
      amount: null,
      termWeeks: null,
      weeklyPayment: null,
      stateName: null,
      cityName: null,
      zoneName: null,
      coverageKind: null,
      flags: [],
      hasBusiness: null,
      businessAge: null,
      isMainActivity: null,
      openDays: null,
      businessDescription: null,
      purgedAt: new Date('2026-12-02T09:00:00.000Z')
    });
  });

  it.each([
    ['anuncio y palabra de campaña', { hasAdReferral: true, touch: { firstKeyword: 'CREDITO', lastKeyword: 'CREDITO' } }, 'AD'],
    ['solo anuncio', { hasAdReferral: true, touch: null }, 'AD'],
    ['solo palabra de campaña', { hasAdReferral: false, touch: { firstKeyword: 'CREDITO', lastKeyword: 'CREDITO' } }, 'CAMPAIGN'],
    ['ninguno', { hasAdReferral: false, touch: null }, 'DIRECT']
  ])('origen con %s → %s', (_label, origin, expected) => {
    expect(toProspectArchiveRecord({ ...FULL_SOURCE, ...origin }).origin).toBe(expected);
  });

  it('en Perdido → su motivo y desde qué etapa', () => {
    const lead = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'SOLICITUD_COMPLETA' });
    const record = toProspectArchiveRecord({ ...FULL_SOURCE, lead });
    expect([record.funnelStage, record.lostReason, record.stageBeforeLost]).toStrictEqual(['PERDIDO', 'NO_CONTESTA', 'SOLICITUD_COMPLETA']);
  });

  it('escribió "Otro estado" y "Otra ciudad" → se guarda su texto', () => {
    const record = toProspectArchiveRecord({ ...FULL_SOURCE, prospect: OTHER_PLACE_PROSPECT });
    expect([record.stateName, record.cityName]).toStrictEqual(['Zacatecas', 'Fresnillo']);
  });

  it('descripción de 500 caracteres → se guarda tal cual', () => {
    const description = `${'x'.repeat(499)}Z`;
    const record = toProspectArchiveRecord({ ...FULL_SOURCE, prospect: { ...PURGE_PROSPECT, businessDescription: description } });
    expect(record.businessDescription).toBe(description);
  });

  it('descripción de 502 caracteres → los primeros 500 + "…" (501 en total)', () => {
    const record = toProspectArchiveRecord({ ...FULL_SOURCE, prospect: { ...PURGE_PROSPECT, businessDescription: `${'x'.repeat(500)}YZ` } });
    expect(record.businessDescription).toBe(`${'x'.repeat(500)}…`);
    expect(Array.from(record.businessDescription ?? '')).toHaveLength(501);
  });
});

describe('prospectMediaUrlsOf · los archivos que se borran', () => {
  it('los del chat, las fotos del negocio y el comprobante, sin repetir', () => {
    const messageMediaUrls = ['/uploads/chat-ine.jpg', '/uploads/purge-fachada.jpg'];
    expect(prospectMediaUrlsOf({ messageMediaUrls, prospect: PURGE_PROSPECT })).toStrictEqual([
      '/uploads/chat-ine.jpg',
      '/uploads/purge-fachada.jpg',
      '/uploads/purge-interior.jpg',
      '/uploads/purge-comprobante.pdf'
    ]);
  });

  it('sin solicitud → solo los del chat', () => {
    expect(prospectMediaUrlsOf({ messageMediaUrls: ['/uploads/chat-ine.jpg'], prospect: null })).toStrictEqual(['/uploads/chat-ine.jpg']);
  });
});

describe('tallyPurgeByStage · el aviso por etapa', () => {
  it('cuenta por etapa, sin tarjeta → SIN_ETAPA, de la que tiene más a la que tiene menos', () => {
    const stageByWaId = new Map([
      ['525500000001', 'NUEVO' as const],
      ['525500000002', 'CALIFICANDO' as const],
      ['525500000003', 'CALIFICANDO' as const]
    ]);
    const waIds = ['525500000001', '525500000002', '525500000003', '525500000005', '525500000006', '525500000007'];
    expect(tallyPurgeByStage({ waIds, stageByWaId })).toStrictEqual([
      { stage: 'SIN_ETAPA', count: 3 },
      { stage: 'CALIFICANDO', count: 2 },
      { stage: 'NUEVO', count: 1 }
    ]);
  });

  it('nadie → lista vacía', () => {
    expect(tallyPurgeByStage({ waIds: [], stageByWaId: new Map() })).toStrictEqual([]);
  });
});
