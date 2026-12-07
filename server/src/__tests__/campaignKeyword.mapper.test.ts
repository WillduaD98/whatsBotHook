// Tests de mappers/campaignKeyword.mapper.ts y services/campaignKeywordPipeline.ts (spec-06 tarea 0b), puros, sin BD.
// Reglas (spec-06, aprobadas por WD 2026-12-02):
// - Una palabra de campaña se guarda normalizada: sin acentos y en MAYÚSCULAS ("Súrtir" → "SURTIR").
// - Es UNA sola palabra de 3–20 letras/números: espacios, signos o emoji → no se acepta.
// - No puede ser una palabra que el bot ya usa: MENU, CLIENTE, RETOMAR, REGRESAR, REGRESA, 0, INFORMACION, HOLA.
// - El panel manda solo `keyword` al crear y solo `active` al activar/desactivar; el resto del body se ignora.
// - El panel ve id, palabra, activa, fecha de alta ISO y prospectos (los que llegaron por primera vez con ella);
//   nunca el historial ni `__v`. Una palabra sin prospectos tiene 0.
// - El catálogo del bot vive 60 s en memoria.
import { describe, expect, it } from 'vitest';
import {
  attachProspectCounts,
  isCampaignKeywordCacheFresh,
  readCampaignKeywordActiveRequest,
  readCampaignKeywordCreateRequest,
  toCampaignKeywordDto,
  toCampaignKeywordListDto,
  toCampaignKeywordRejectionMessage,
  toProspectCountMap,
  validateCampaignKeyword
} from '../mappers/campaignKeyword.mapper.js';
import { buildProspectCountPipeline } from '../services/campaignKeywordPipeline.js';
import { PROMO_ID, PROMO_LEAN, SURTIR_INACTIVE_LEAN } from './helpers/campaignKeywordFixtures.js';

describe('validateCampaignKeyword · aceptada y normalizada', () => {
  it.each([
    ['SURTIR', 'SURTIR'],
    ['promo', 'PROMO'],
    ['Súrtir', 'SURTIR'],
    [' aplicó ', 'APLICO'],
    ['Promo2026', 'PROMO2026'],
    ['ABC', 'ABC'],
    ['A'.repeat(20), 'A'.repeat(20)]
  ])('%j → VALID %j', (keyword, expected) => {
    expect(validateCampaignKeyword({ keyword })).toEqual({ kind: 'VALID', keyword: expected });
  });
});

describe('validateCampaignKeyword · rechazos', () => {
  it.each(['', 'AB', 'a', ' á '])('%j (menos de 3) → TOO_SHORT', (keyword) => {
    expect(validateCampaignKeyword({ keyword })).toEqual({ kind: 'TOO_SHORT' });
  });

  it('21 letras → TOO_LONG', () => {
    expect(validateCampaignKeyword({ keyword: 'A'.repeat(21) })).toEqual({ kind: 'TOO_LONG' });
  });

  it.each(['SURTIR YA', 'SURTIR!', 'PRO-MO', 'promo_1', 'PROMO🔥', '¡promo!'])('%j (no es una sola palabra de letras y números) → INVALID_CHARS', (keyword) => {
    expect(validateCampaignKeyword({ keyword })).toEqual({ kind: 'INVALID_CHARS' });
  });

  it.each(['MENU', 'Menú', 'cliente', 'RETOMAR', 'regresar', 'REGRESA', 'INFORMACION', 'Información', 'hola'])(
    '%j (el bot ya la usa) → RESERVED',
    (keyword) => {
      expect(validateCampaignKeyword({ keyword })).toEqual({ kind: 'RESERVED' });
    }
  );

  it('"0" está reservada, pero por largo ya no pasa: TOO_SHORT', () => {
    expect(validateCampaignKeyword({ keyword: '0' })).toEqual({ kind: 'TOO_SHORT' });
  });
});

describe('toCampaignKeywordRejectionMessage · mensaje claro para el panel', () => {
  it.each([
    ['TOO_SHORT', 'La palabra debe tener al menos 3 letras o números'],
    ['TOO_LONG', 'La palabra debe tener como máximo 20 letras o números'],
    ['INVALID_CHARS', 'La palabra debe ser una sola palabra, solo con letras y números (sin espacios ni signos)'],
    ['RESERVED', 'Esa palabra ya la usa el bot para otra cosa; elige otra'],
    ['DUPLICATE', 'Esa palabra ya existe en el catálogo']
  ] as const)('%s → %j', (kind, message) => {
    expect(toCampaignKeywordRejectionMessage({ kind })).toBe(message);
  });
});

describe('readCampaignKeywordCreateRequest · solo `keyword`, como texto', () => {
  it('toma solo keyword; los demás campos del body se ignoran', () => {
    const body = { keyword: 'promo', active: false, history: [], _id: 'x' };
    expect(readCampaignKeywordCreateRequest({ body })).toEqual({ ok: true, input: { keyword: 'promo' } });
  });

  it.each([[{}], [{ keyword: 123 }], [{ keyword: null }], [{ keyword: ['PROMO'] }]])('body %j → 400 "keyword es obligatorio…"', (body) => {
    expect(readCampaignKeywordCreateRequest({ body })).toEqual({ ok: false, message: 'keyword es obligatorio y debe ser texto' });
  });
});

describe('readCampaignKeywordActiveRequest · solo `active`, como booleano', () => {
  it.each([true, false])('active %j → entrada con el id de la ruta; los demás campos se ignoran', (active) => {
    const body = { active, keyword: 'OTRA' };
    expect(readCampaignKeywordActiveRequest({ id: PROMO_ID, body })).toEqual({ ok: true, input: { id: PROMO_ID, active } });
  });

  it.each([[{}], [{ active: 'true' }], [{ active: 1 }], [{ active: null }]])('body %j → 400 "active es obligatorio…"', (body) => {
    expect(readCampaignKeywordActiveRequest({ id: PROMO_ID, body })).toEqual({
      ok: false,
      message: 'active es obligatorio y debe ser true o false'
    });
  });
});

describe('conteo de prospectos por palabra', () => {
  it('buildProspectCountPipeline: solo las palabras pedidas, una fila por firstKeyword con su conteo', () => {
    expect(buildProspectCountPipeline({ keywords: ['PROMO', 'SURTIR'] })).toEqual([
      { $match: { firstKeyword: { $in: ['PROMO', 'SURTIR'] } } },
      { $group: { _id: '$firstKeyword', prospectCount: { $sum: 1 } } }
    ]);
  });

  it('una palabra que no aparece en el conteo trajo 0 prospectos', () => {
    const counts = toProspectCountMap({ rows: [{ _id: 'PROMO', prospectCount: 7 }] });
    expect(attachProspectCounts({ keywords: [PROMO_LEAN, SURTIR_INACTIVE_LEAN], counts })).toEqual([
      { keyword: PROMO_LEAN, prospectCount: 7 },
      { keyword: SURTIR_INACTIVE_LEAN, prospectCount: 0 }
    ]);
  });
});

describe('salida al panel (DTO)', () => {
  it('id string, palabra, activa, fecha de alta ISO y prospectos; sin historial, _id, __v ni updatedAt', () => {
    expect(toCampaignKeywordDto({ keyword: PROMO_LEAN, prospectCount: 7 })).toStrictEqual({
      id: PROMO_ID,
      keyword: 'PROMO',
      active: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      prospectCount: 7
    });
  });

  it('el listado conserva el orden que trae', () => {
    const entries = [
      { keyword: PROMO_LEAN, prospectCount: 7 },
      { keyword: SURTIR_INACTIVE_LEAN, prospectCount: 0 }
    ];
    expect(toCampaignKeywordListDto({ entries }).map((dto) => [dto.keyword, dto.active, dto.prospectCount])).toEqual([
      ['PROMO', true, 7],
      ['SURTIR', false, 0]
    ]);
  });
});

describe('isCampaignKeywordCacheFresh · el catálogo vive 60 s en memoria', () => {
  const loadedAt = 1_000_000;
  it.each([
    [0, true],
    [59_999, true],
    [60_000, false],
    [120_000, false]
  ])('leído hace %i ms → vigente %j', (elapsed, fresh) => {
    expect(isCampaignKeywordCacheFresh({ cache: { keywords: ['PROMO'], loadedAt }, now: loadedAt + elapsed })).toBe(fresh);
  });

  it('caché invalidada (loadedAt = -∞) → vencida', () => {
    expect(isCampaignKeywordCacheFresh({ cache: { keywords: ['PROMO'], loadedAt: Number.NEGATIVE_INFINITY }, now: loadedAt })).toBe(false);
  });
});
