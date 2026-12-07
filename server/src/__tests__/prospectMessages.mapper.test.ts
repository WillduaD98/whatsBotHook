// Tests de los mensajes con datos del bot de prospectos (spec-11, mappers/prospectMessages.mapper.ts): listas de T3,
// T5, T6, T8 y T9 y el resultado T10, con textos, botones de lista e ids LITERALES (spec-11 "Textos del bot" e ids que
// fijó el Implementador). Dinero con el formato de la renovación (Arquitecto, precisión 7): "$750", "$541.67",
// "$5,000". El CAT es el del plazo elegido, con los valores que puso WD (spec-12 ronda 6, 2026-12-07).
// Título de opción de lista ≤ 24 (límite de Meta): si el nombre es más largo, el título se recorta y el nombre
// completo va en la descripción.
import { describe, expect, it } from 'vitest';
import {
  amountFromReply,
  buildAmountList,
  buildBusinessAgeList,
  buildCityList,
  buildResultText,
  buildStateList,
  buildTermList,
  businessAgeFromReply,
  cityFromReply,
  stateFromReply,
  termFromReply
} from '../mappers/prospectMessages.mapper.js';
import { GTO_ID, GTO_LEAN, LEON_ID, LEON_LEAN, SILAO_ID, SILAO_LEAN, VER_ID, VER_LEAN } from './helpers/prospectFixtures.js';

/**
 * Parte fija de T10 (spec-11) que va después de la línea del CAT. spec-12 ronda 6 (WD 2026-12-07, spec-12:509): el CAT
 * es el del plazo elegido, con los valores que puso WD: 4 → 764.8, 8 → 724.4, 12 → 683.9 y 16 → 647.6.
 */
const RESULT_ESTIMATE_NOTICE =
  'Esto es un *estimado*, no una oferta de crédito. Monto y plazo dependen de lo que se te autorice después de la visita.\n\n' +
  'Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.';

describe('listas fijas', () => {
  it('T3: tiempo del negocio', () => {
    expect(buildBusinessAgeList()).toStrictEqual({
      bodyText: '¿Cuánto tiempo tiene tu negocio?',
      buttonText: 'Ver opciones',
      rows: [
        { id: 'PRS_AGE_MENOS_6_MESES', title: 'Menos de 6 meses' },
        { id: 'PRS_AGE_DE_6_A_12_MESES', title: 'De 6 a 12 meses' },
        { id: 'PRS_AGE_DE_1_A_3_ANOS', title: 'De 1 a 3 años' },
        { id: 'PRS_AGE_MAS_DE_3_ANOS', title: 'Más de 3 años' }
      ]
    });
  });

  it('T8: montos', () => {
    expect(buildAmountList()).toStrictEqual({
      bodyText: 'Te hago un estimado de tu pago. ¿Cuánto necesitas?',
      buttonText: 'Elegir monto',
      rows: [
        { id: 'PRS_AMOUNT_3000', title: '$3,000' },
        { id: 'PRS_AMOUNT_5000', title: '$5,000' },
        { id: 'PRS_AMOUNT_8000', title: '$8,000' },
        { id: 'PRS_AMOUNT_10000', title: '$10,000' },
        { id: 'PRS_AMOUNT_15000', title: '$15,000' },
        { id: 'PRS_AMOUNT_20000', title: '$20,000' }
      ]
    });
  });

  it('T9: plazos', () => {
    expect(buildTermList()).toStrictEqual({
      bodyText: '¿En cuántas semanas quieres pagarlo?',
      buttonText: 'Elegir plazo',
      rows: [
        { id: 'PRS_TERM_4', title: '4 semanas' },
        { id: 'PRS_TERM_8', title: '8 semanas' },
        { id: 'PRS_TERM_12', title: '12 semanas' },
        { id: 'PRS_TERM_16', title: '16 semanas' }
      ]
    });
  });
});

describe('listas del panel (T5 y T6)', () => {
  it('T5: estados más "Otro estado"; Veracruz (31 caracteres) se recorta a 24 y su nombre completo va en la descripción', () => {
    expect(buildStateList({ states: [GTO_LEAN, VER_LEAN] })).toStrictEqual({
      bodyText: '¿En qué estado está tu negocio?',
      buttonText: 'Elegir estado',
      rows: [
        { id: `PRS_STATE_${GTO_ID}`, title: 'Guanajuato' },
        { id: `PRS_STATE_${VER_ID}`, title: 'Veracruz de Ignacio de l', description: 'Veracruz de Ignacio de la Llave' },
        { id: 'PRS_STATE_OTHER', title: 'Otro estado' }
      ]
    });
  });

  it('T5 sin estados: solo "Otro estado"', () => {
    expect(buildStateList({ states: [] }).rows).toStrictEqual([{ id: 'PRS_STATE_OTHER', title: 'Otro estado' }]);
  });

  it('T6: ciudades más "Otra ciudad"', () => {
    expect(buildCityList({ cities: [LEON_LEAN, SILAO_LEAN] })).toStrictEqual({
      bodyText: '¿En qué ciudad?',
      buttonText: 'Elegir ciudad',
      rows: [
        { id: `PRS_CITY_${LEON_ID}`, title: 'León' },
        { id: `PRS_CITY_${SILAO_ID}`, title: 'Silao' },
        { id: 'PRS_CITY_OTHER', title: 'Otra ciudad' }
      ]
    });
  });

  it('un nombre de exactamente 24 caracteres no lleva descripción', () => {
    const name24 = 'Dolores Hidalgo C. I. N.';
    const rows = buildCityList({ cities: [{ ...LEON_LEAN, name: name24 }] }).rows;
    expect(rows[0]).toStrictEqual({ id: `PRS_CITY_${LEON_ID}`, title: 'Dolores Hidalgo C. I. N.' });
  });

  it('un nombre recortado no termina en espacio: "Dolores Hidalgo Cuna de la Independencia" → "Dolores Hidalgo Cuna de"', () => {
    const name = 'Dolores Hidalgo Cuna de la Independencia';
    const rows = buildCityList({ cities: [{ ...LEON_LEAN, name }] }).rows;
    expect(rows[0]).toStrictEqual({ id: `PRS_CITY_${LEON_ID}`, title: 'Dolores Hidalgo Cuna de', description: name });
  });

  it('las listas caben en WhatsApp: 9 estados (tope de spec-10) + "Otro estado" = 10 opciones', () => {
    const nine = Array.from({ length: 9 }, (_, index) => ({ ...GTO_LEAN, name: `Estado ${index + 1}` }));
    expect(buildStateList({ states: nine }).rows).toHaveLength(10);
  });
});

describe('T10: resultado de la calculadora', () => {
  it.each([
    { amount: 5000, termWeeks: 4, weeklyPayment: 1375, line: 'Con *$5,000* a *4 semanas*, tu pago sería de *$1,375 por semana*.', cat: '764.8' },
    { amount: 5000, termWeeks: 8, weeklyPayment: 750, line: 'Con *$5,000* a *8 semanas*, tu pago sería de *$750 por semana*.', cat: '724.4' },
    { amount: 5000, termWeeks: 12, weeklyPayment: 541.67, line: 'Con *$5,000* a *12 semanas*, tu pago sería de *$541.67 por semana*.', cat: '683.9' },
    { amount: 3000, termWeeks: 16, weeklyPayment: 262.5, line: 'Con *$3,000* a *16 semanas*, tu pago sería de *$262.50 por semana*.', cat: '647.6' },
    { amount: 20000, termWeeks: 12, weeklyPayment: 2166.67, line: 'Con *$20,000* a *12 semanas*, tu pago sería de *$2,166.67 por semana*.', cat: '683.9' }
  ] as const)('$amount a $termWeeks semanas → CAT $cat', ({ amount, termWeeks, weeklyPayment, line, cat }) => {
    const catLine = `CAT promedio *${cat}*% sin IVA, para fines informativos y de comparación.`;
    expect(buildResultText({ amount, termWeeks, weeklyPayment })).toBe(`${line}\n\n${catLine}\n${RESULT_ESTIMATE_NOTICE}`);
  });
});

describe('lectura de la opción que tocó', () => {
  it.each([
    { buttonId: 'PRS_AGE_MENOS_6_MESES', expected: 'MENOS_6_MESES' },
    { buttonId: 'PRS_AGE_MAS_DE_3_ANOS', expected: 'MAS_DE_3_ANOS' },
    { buttonId: 'PRS_AGE_OTRO', expected: null },
    { buttonId: 'PRS_TERM_8', expected: null },
    { buttonId: undefined, expected: null }
  ])('tiempo del negocio $buttonId → $expected', ({ buttonId, expected }) => {
    expect(businessAgeFromReply({ buttonId })).toBe(expected);
  });

  it.each([
    { buttonId: 'PRS_AMOUNT_3000', expected: 3000 },
    { buttonId: 'PRS_AMOUNT_20000', expected: 20000 },
    { buttonId: 'PRS_AMOUNT_7000', expected: null },
    { buttonId: 'PRS_TERM_4', expected: null }
  ])('monto $buttonId → $expected', ({ buttonId, expected }) => {
    expect(amountFromReply({ buttonId })).toBe(expected);
  });

  it.each([
    { buttonId: 'PRS_TERM_4', expected: 4 },
    { buttonId: 'PRS_TERM_16', expected: 16 },
    { buttonId: 'PRS_TERM_6', expected: null },
    { buttonId: 'PRS_AMOUNT_8', expected: null }
  ])('plazo $buttonId → $expected', ({ buttonId, expected }) => {
    expect(termFromReply({ buttonId })).toBe(expected);
  });

  it('estado que se ofrece → ese estado; uno que ya no se ofrece, de otra lista u "Otro estado" → null', () => {
    const states = [GTO_LEAN];
    expect(stateFromReply({ states, buttonId: `PRS_STATE_${GTO_ID}` })).toBe(GTO_LEAN);
    expect(stateFromReply({ states, buttonId: `PRS_STATE_${VER_ID}` })).toBeNull();
    expect(stateFromReply({ states, buttonId: `PRS_CITY_${GTO_ID}` })).toBeNull();
    expect(stateFromReply({ states, buttonId: 'PRS_STATE_OTHER' })).toBeNull();
    expect(stateFromReply({ states, buttonId: undefined })).toBeNull();
  });

  it('ciudad que se ofrece → esa ciudad; una que no se ofrece, el id de un estado u "Otra ciudad" → null', () => {
    const cities = [LEON_LEAN, SILAO_LEAN];
    expect(cityFromReply({ cities, buttonId: `PRS_CITY_${SILAO_ID}` })).toBe(SILAO_LEAN);
    expect(cityFromReply({ cities: [LEON_LEAN], buttonId: `PRS_CITY_${SILAO_ID}` })).toBeNull();
    expect(cityFromReply({ cities, buttonId: `PRS_STATE_${LEON_ID}` })).toBeNull();
    expect(cityFromReply({ cities, buttonId: 'PRS_CITY_OTHER' })).toBeNull();
  });
});
