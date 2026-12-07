// Tests de mappers/campaignKeyword.mapper.ts y services/campaignKeywordPipeline.ts (spec-06 tarea 0b, spec-13), puros,
// sin BD. Reglas (spec-06, aprobadas por WD 2026-12-02; spec-13, aprobada por WD 2026-12-07: "si, A con 120" y "si a
// todo menos a agergar el plan de t area de leer la etiqueta del anuncio…"):
// - El catálogo acepta palabras o frases (letras, números, espacios y signos). Se guarda la frase tal como se escribió
//   (con trim) y aparte su llave: la forma compactada, sin acentos y en MAYÚSCULAS ("Súrtir" → "SURTIR").
// - Largo: mínimo 3 letras o números (sobre la llave: "!!!" → TOO_SHORT) y máximo 120 caracteres (sobre la frase con
//   trim: 121 → TOO_LONG).
// - No puede ser una palabra que el bot ya usa: MENU, CLIENTE, RETOMAR, REGRESAR, REGRESA, 0, INFORMACION, HOLA; ni una
//   frase que otra regla anterior del bot atendería primero (spec-13 P2): con "cliente", con "retomar", que empieza con
//   "Solo…", solo números, "renovar" y "regresar al menú".
// - Mensajes de rechazo: los textos de WD (spec-13).
// - El panel manda solo `keyword` al crear y solo `active` al activar/desactivar; el resto del body se ignora.
// - El panel ve id, la frase (o la llave si es de antes de spec-13), activa, fecha de alta ISO y prospectos (los que
//   llegaron por primera vez con su llave); nunca el historial ni `__v`. Una palabra sin prospectos tiene 0.
// - El catálogo del bot vive 60 s en memoria.
import { describe, expect, it } from 'vitest';
import {
  attachProspectCounts,
  isCampaignKeywordCacheFresh,
  readCampaignKeywordActiveRequest,
  readCampaignKeywordCreateRequest,
  toCampaignKeywordDisplayTexts,
  toCampaignKeywordDto,
  toCampaignKeywordListDto,
  toCampaignKeywordRejectionMessage,
  toProspectCountMap,
  validateCampaignKeyword
} from '../mappers/campaignKeyword.mapper.js';
import { buildProspectCountPipeline } from '../services/campaignKeywordPipeline.js';
import { PROMO_ID, PROMO_LEAN, PROMO_WITH_PHRASE_LEAN, SURTIR_INACTIVE_LEAN } from './helpers/campaignKeywordFixtures.js';

describe('validateCampaignKeyword · aceptada: la frase con trim y su llave compactada', () => {
  it.each([
    ['SURTIR', 'SURTIR', 'SURTIR'],
    ['promo', 'PROMO', 'promo'],
    ['Súrtir', 'SURTIR', 'Súrtir'],
    [' aplicó ', 'APLICO', 'aplicó'],
    ['Promo2026', 'PROMO2026', 'Promo2026'],
    ['ABC', 'ABC', 'ABC'],
    ['SURTIR YA', 'SURTIRYA', 'SURTIR YA'],
    ['¡promo!', 'PROMO', '¡promo!'],
    ['¡Hola! Quiero APLICAR para un Crédito TandaYa', 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA', '¡Hola! Quiero APLICAR para un Crédito TandaYa'],
    // "cliente" con negación no lo toma el menú de cliente (E15): sí puede ser de campaña.
    ['no soy cliente aún', 'NOSOYCLIENTEAUN', 'no soy cliente aún']
  ])('%j → VALID, llave %j y frase %j', (keyword, key, phrase) => {
    expect(validateCampaignKeyword({ keyword })).toStrictEqual({ kind: 'VALID', keyword: key, phrase });
  });
});

describe('validateCampaignKeyword · largo: mínimo 3 letras o números, máximo 120 caracteres', () => {
  it.each(['', 'AB', 'a', ' á ', '!!!', '¡¿?!', '🔥🔥🔥🔥'])('%j (menos de 3 letras o números) → TOO_SHORT', (keyword) => {
    expect(validateCampaignKeyword({ keyword })).toStrictEqual({ kind: 'TOO_SHORT' });
  });

  it('120 caracteres (con espacios y signos) → VALID', () => {
    const keyword = `${'ab, '.repeat(29)}abcd`;
    expect(keyword).toHaveLength(120);
    expect(validateCampaignKeyword({ keyword })).toMatchObject({ kind: 'VALID', phrase: keyword });
  });

  it('121 caracteres → TOO_LONG', () => {
    expect(validateCampaignKeyword({ keyword: 'A'.repeat(121) })).toStrictEqual({ kind: 'TOO_LONG' });
  });

  it('los espacios de las orillas no cuentan: 120 caracteres rodeados de espacios → VALID', () => {
    expect(validateCampaignKeyword({ keyword: `  ${'A'.repeat(120)}  ` })).toStrictEqual({
      kind: 'VALID',
      keyword: 'A'.repeat(120),
      phrase: 'A'.repeat(120)
    });
  });
});

describe('validateCampaignKeyword · reservadas', () => {
  it.each(['MENU', 'Menú', 'cliente', 'RETOMAR', 'regresar', 'REGRESA', 'INFORMACION', 'Información', 'hola', '¡Hola!'])(
    '%j (el bot ya la usa) → RESERVED',
    (keyword) => {
      expect(validateCampaignKeyword({ keyword })).toStrictEqual({ kind: 'RESERVED' });
    }
  );

  it('"0" está reservada, pero por largo ya no pasa: TOO_SHORT', () => {
    expect(validateCampaignKeyword({ keyword: '0' })).toStrictEqual({ kind: 'TOO_SHORT' });
  });

  // spec-13 P2 (WD 2026-12-07): otra regla anterior del bot atendería ese mensaje; el prospecto nunca entraría al flujo.
  it.each([
    ['Quiero ser cliente', 'contiene "cliente"'],
    ['quiero retomar', 'contiene "retomar"'],
    ['Solo informes', 'empieza con "Solo…"'],
    ['12345', 'solo números'],
    ['renovar', '"renovar" exacta'],
    ['Regresar al menú', '"regresar al menú" exacta']
  ])('%j (%s) → RESERVED', (keyword) => {
    expect(validateCampaignKeyword({ keyword })).toStrictEqual({ kind: 'RESERVED' });
  });
});

describe('toCampaignKeywordRejectionMessage · mensaje claro para el panel (textos de WD, spec-13)', () => {
  it.each([
    ['TOO_SHORT', 'La palabra o frase debe tener al menos 3 letras o números'],
    ['TOO_LONG', 'La palabra o frase debe tener como máximo 120 caracteres'],
    ['RESERVED', 'Esa palabra o frase ya la usa el bot para otra cosa; elige otra'],
    ['DUPLICATE', 'Esa palabra o frase ya existe en el catálogo']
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
  // Una palabra de antes de spec-13 no tiene frase: se ve igual que antes (su llave).
  it('id string, palabra, activa, fecha de alta ISO y prospectos; sin historial, _id, __v ni updatedAt', () => {
    expect(toCampaignKeywordDto({ keyword: PROMO_LEAN, prospectCount: 7 })).toStrictEqual({
      id: PROMO_ID,
      keyword: 'PROMO',
      active: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      prospectCount: 7
    });
  });

  it('spec-13: una alta con frase muestra la frase tal como se escribió (no la llave)', () => {
    expect(toCampaignKeywordDto({ keyword: PROMO_WITH_PHRASE_LEAN, prospectCount: 0 }).keyword).toBe('promo');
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

describe('toCampaignKeywordDisplayTexts · lo que el panel muestra por llave (spec-13 P5)', () => {
  it('con frase → la frase; de antes de spec-13 (sin frase) → la llave', () => {
    const rows = [{ keyword: 'HOLAQUIEROAPLICAR', phrase: '¡Hola! Quiero APLICAR' }, { keyword: 'SURTIR' }];
    expect([...toCampaignKeywordDisplayTexts({ rows })]).toStrictEqual([
      ['HOLAQUIEROAPLICAR', '¡Hola! Quiero APLICAR'],
      ['SURTIR', 'SURTIR']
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
