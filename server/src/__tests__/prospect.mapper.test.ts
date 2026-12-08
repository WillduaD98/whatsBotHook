// Tests de las reglas puras del bot de prospectos (spec-11, mappers/prospect.mapper.ts). Reglas:
// - Pasos y transiciones (§16 regla 9): de cada paso solo se pasa a los que el recorrido permite (spec-11 y spec-12).
// - T5: estados activos con al menos una ciudad activa, en el orden alfabético en que vienen. T6: ciudades activas del
//   estado elegido, en el mismo orden (Arquitecto, precisión 5).
// - Zonas que cuentan: activas con su ciudad y su estado activos.
// - Ubicación (precisión 2): la zona que decide es la de mayor prioridad (SIN > REVISAR > CON) y, con empate, la de
//   centro más cercano; "fuera de la ciudad elegida" solo si NINGUNA zona que la contiene es de esa ciudad.
// - Pago semanal: flat 2.5 % semanal, pago = (monto + monto · 0.025 · semanas) / semanas, a centavos; esperados a mano.
// - "Otro estado/Otra ciudad": sin espacios a las orillas y recortado al tope en silencio (precisión 4).
// - spec-12 (WD): N1 "qué vende" con tope 300 y D1 "nombre completo" con tope 120; lo que pasa se recorta en silencio.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  classifyProspectLocation,
  effectiveCircles,
  estimateWeeklyPayment,
  isAllowedProspectTransition,
  selectableCities,
  selectableStates,
  toProspectFreeText
} from '../mappers/prospect.mapper.js';
import {
  MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH,
  MAX_PROSPECT_FULL_NAME_LENGTH,
  MAX_PROSPECT_OTHER_PLACE_LENGTH
} from '../shared/limits.constants.js';
import { PROSPECT_STEPS } from '../shared/prospect.constants.js';
import type { ProspectStep } from '../types/prospect.types.js';
import {
  ACTIVE_COVERAGE,
  AGS_ID,
  AGS_LEAN,
  EMPTY_COVERAGE,
  GTO_ID,
  GTO_LEAN,
  LEON_CENTRO_ID,
  LEON_CENTRO_LEAN,
  LEON_ID,
  LEON_LEAN,
  LEON_NORTE_ID,
  LEON_NORTE_LEAN,
  LEON_POINT,
  NORTH_30001_M,
  NORTH_999_M,
  SILAO_ID,
  SILAO_LEAN,
  SILAO_REVISAR_ID,
  SILAO_REVISAR_LEAN,
  VER_ID,
  VER_LEAN,
  XALAPA_ID,
  XALAPA_LEAN
} from './helpers/prospectFixtures.js';

/**
 * Recorrido del spec-11 y del spec-12 ("Pasos": RESULT → BUSINESS_DESCRIPTION → OPEN_DAYS → PHOTOS → FULL_NAME →
 * ADDRESS_PROOF → AWAITING_VISIT → DONE), paso por paso: a dónde puede ir cada uno (DONE = terminó con su desenlace).
 */
const EXPECTED_TRANSITIONS: Readonly<Record<ProspectStep, readonly ProspectStep[]>> = {
  HAS_BUSINESS: ['BUSINESS_AGE', 'DONE'], // "Voy a empezar" termina
  BUSINESS_AGE: ['MAIN_ACTIVITY'], // menos de 6 meses se marca, no termina
  MAIN_ACTIVITY: ['STATE', 'DONE'], // sin estados con cobertura termina (T-SIN)
  STATE: ['CITY', 'OTHER_STATE'],
  OTHER_STATE: ['DONE'],
  CITY: ['PRIVACY', 'OTHER_CITY'],
  OTHER_CITY: ['DONE'],
  PRIVACY: ['LOCATION', 'DONE'], // "No acepto" termina
  LOCATION: ['AMOUNT', 'DONE'], // sin ubicación no hay salida; SIN_COBERTURA termina
  AMOUNT: ['TERM'],
  TERM: ['RESULT'],
  RESULT: ['AMOUNT', 'BUSINESS_DESCRIPTION'], // "Cambiar monto" / "Seguir" (spec-12: ya no termina)
  BUSINESS_DESCRIPTION: ['OPEN_DAYS'],
  OPEN_DAYS: ['PHOTOS', 'DONE'], // spec-20: "Solo fines de semana" / "Ninguna de estas" terminan (ABRE_POCOS_DIAS)
  PHOTOS: ['FULL_NAME'],
  FULL_NAME: ['ADDRESS_PROOF'],
  ADDRESS_PROOF: ['AWAITING_VISIT'], // C1: queda por confirmar
  AWAITING_VISIT: ['DONE'], // el panel confirma la visita
  DONE: ['AWAITING_VISIT'] // reversa explícita si C2 no sale (spec-12, decisiones de WD sobre los hallazgos, punto 1)
};

const ALL_PAIRS = PROSPECT_STEPS.flatMap((from) =>
  PROSPECT_STEPS.map((to) => ({ from, to, allowed: EXPECTED_TRANSITIONS[from].includes(to) }))
);

describe('isAllowedProspectTransition: solo las transiciones del recorrido', () => {
  it.each(ALL_PAIRS)('$from → $to: $allowed', ({ from, to, allowed }) => {
    expect(isAllowedProspectTransition({ from, to })).toBe(allowed);
  });

  it('sin ubicación no hay atajo: de PRIVACY o LOCATION nunca se salta a la calculadora sin pasar por la ubicación', () => {
    expect(isAllowedProspectTransition({ from: 'PRIVACY', to: 'AMOUNT' })).toBe(false);
    expect(isAllowedProspectTransition({ from: 'CITY', to: 'LOCATION' })).toBe(false);
  });
});

describe('selectableStates (T5)', () => {
  it('ofrece solo los estados con al menos una ciudad activa, en el orden en que vienen', () => {
    expect(selectableStates({ coverage: ACTIVE_COVERAGE })).toStrictEqual([GTO_LEAN, VER_LEAN]);
  });

  it('un estado activo sin ciudades activas (Aguascalientes) no se ofrece', () => {
    const coverage = { states: [AGS_LEAN], cities: [], circles: [] };
    expect(selectableStates({ coverage })).toStrictEqual([]);
  });

  it('el panel sin nada activo → ningún estado', () => {
    expect(selectableStates({ coverage: EMPTY_COVERAGE })).toStrictEqual([]);
  });
});

describe('selectableCities (T6)', () => {
  it.each([
    { label: 'Guanajuato → León y Silao', stateId: GTO_ID, expected: [LEON_LEAN, SILAO_LEAN] },
    { label: 'Veracruz → Xalapa', stateId: VER_ID, expected: [XALAPA_LEAN] },
    { label: 'Aguascalientes (sin ciudades activas) → ninguna', stateId: AGS_ID, expected: [] }
  ])('$label', ({ stateId, expected }) => {
    expect(selectableCities({ coverage: ACTIVE_COVERAGE, stateId: new Types.ObjectId(stateId) })).toStrictEqual(expected);
  });
});

describe('effectiveCircles: zonas activas con su ciudad y su estado activos', () => {
  it('quita la zona de una ciudad inactiva (Irapuato) y la de una ciudad de estado inactivo (Celaya)', () => {
    expect(effectiveCircles({ coverage: ACTIVE_COVERAGE })).toStrictEqual([LEON_CENTRO_LEAN, LEON_NORTE_LEAN, SILAO_REVISAR_LEAN]);
  });
});

describe('classifyProspectLocation', () => {
  it.each([
    {
      label: 'fuera de todas las zonas → SIN_COBERTURA, sin zona, fuera de la ciudad',
      location: NORTH_30001_M, cityId: LEON_ID, kind: 'SIN_COBERTURA', matched: null, outside: true
    },
    {
      label: 'centro de León: los huecos de Celaya e Irapuato no cuentan → CON_COBERTURA por "Centro"',
      location: LEON_POINT, cityId: LEON_ID, kind: 'CON_COBERTURA', matched: LEON_CENTRO_ID, outside: false
    },
    {
      label: 'en León y en Silao, eligió León → gana REVISAR ("Aeropuerto" de Silao), pero NO está fuera de su ciudad',
      location: NORTH_999_M, cityId: LEON_ID, kind: 'REVISAR_ASESOR', matched: SILAO_REVISAR_ID, outside: false
    },
    {
      label: 'en León y en Silao, eligió Silao → REVISAR_ASESOR, dentro de su ciudad',
      location: NORTH_999_M, cityId: SILAO_ID, kind: 'REVISAR_ASESOR', matched: SILAO_REVISAR_ID, outside: false
    },
    {
      label: 'en León y en Silao, eligió Xalapa → fuera de la ciudad elegida (se marca, no se rechaza)',
      location: NORTH_999_M, cityId: XALAPA_ID, kind: 'REVISAR_ASESOR', matched: SILAO_REVISAR_ID, outside: true
    },
    {
      label: 'solo en León, eligió Silao → CON_COBERTURA, fuera de la ciudad elegida',
      location: LEON_POINT, cityId: SILAO_ID, kind: 'CON_COBERTURA', matched: LEON_CENTRO_ID, outside: true
    }
  ])('$label', ({ location, cityId, kind, matched, outside }) => {
    const result = classifyProspectLocation({ coverage: ACTIVE_COVERAGE, location, cityId: new Types.ObjectId(cityId) });
    expect(result.kind).toBe(kind);
    expect(result.matchedCircleId?.toHexString() ?? null).toBe(matched);
    expect(result.outsideChosenCity).toBe(outside);
  });

  it.each([
    { label: 'Centro primero', circles: [LEON_CENTRO_LEAN, LEON_NORTE_LEAN] },
    { label: 'Norte primero', circles: [LEON_NORTE_LEAN, LEON_CENTRO_LEAN] }
  ])('empate de tipo (dos CON_COBERTURA de León): decide la de centro más cercano ("Norte", ~2 m), $label', ({ circles }) => {
    const coverage = { states: [GTO_LEAN], cities: [LEON_LEAN], circles };
    const result = classifyProspectLocation({ coverage, location: NORTH_999_M, cityId: new Types.ObjectId(LEON_ID) });
    expect(result.kind).toBe('CON_COBERTURA');
    expect(result.matchedCircleId?.toHexString()).toBe(LEON_NORTE_ID);
  });

  it('el panel sin zonas → SIN_COBERTURA sin zona', () => {
    const coverage = { states: [GTO_LEAN], cities: [LEON_LEAN], circles: [] };
    const result = classifyProspectLocation({ coverage, location: LEON_POINT, cityId: new Types.ObjectId(LEON_ID) });
    expect(result).toStrictEqual({ kind: 'SIN_COBERTURA', matchedCircleId: null, outsideChosenCity: true });
  });

  it('REVISAR de Silao sin las zonas de León: la del asesor decide aunque esté en otra ciudad', () => {
    const coverage = { states: [GTO_LEAN], cities: [LEON_LEAN, SILAO_LEAN], circles: [SILAO_REVISAR_LEAN] };
    const result = classifyProspectLocation({ coverage, location: NORTH_999_M, cityId: new Types.ObjectId(LEON_ID) });
    expect(result.kind).toBe('REVISAR_ASESOR');
    expect(result.outsideChosenCity).toBe(true);
  });
});

describe('estimateWeeklyPayment: flat 2.5 % semanal, calculado a mano', () => {
  it.each([
    { amount: 3000, termWeeks: 4, expected: 825 },
    { amount: 3000, termWeeks: 8, expected: 450 },
    { amount: 3000, termWeeks: 12, expected: 325 },
    { amount: 3000, termWeeks: 16, expected: 262.5 },
    { amount: 5000, termWeeks: 4, expected: 1375 },
    { amount: 5000, termWeeks: 8, expected: 750 },
    { amount: 5000, termWeeks: 12, expected: 541.67 },
    { amount: 5000, termWeeks: 16, expected: 437.5 },
    { amount: 8000, termWeeks: 4, expected: 2200 },
    { amount: 8000, termWeeks: 8, expected: 1200 },
    { amount: 8000, termWeeks: 12, expected: 866.67 },
    { amount: 8000, termWeeks: 16, expected: 700 },
    { amount: 10000, termWeeks: 4, expected: 2750 },
    { amount: 10000, termWeeks: 8, expected: 1500 },
    { amount: 10000, termWeeks: 12, expected: 1083.33 },
    { amount: 10000, termWeeks: 16, expected: 875 },
    { amount: 15000, termWeeks: 4, expected: 4125 },
    { amount: 15000, termWeeks: 8, expected: 2250 },
    { amount: 15000, termWeeks: 12, expected: 1625 },
    { amount: 15000, termWeeks: 16, expected: 1312.5 },
    { amount: 20000, termWeeks: 4, expected: 5500 },
    { amount: 20000, termWeeks: 8, expected: 3000 },
    { amount: 20000, termWeeks: 12, expected: 2166.67 },
    { amount: 20000, termWeeks: 16, expected: 1750 }
  ] as const)('$amount a $termWeeks semanas → $expected por semana', ({ amount, termWeeks, expected }) => {
    expect(estimateWeeklyPayment({ amount, termWeeks })).toBe(expected);
  });
});

describe('toProspectFreeText con el tope de "Otro estado/Otra ciudad"', () => {
  it('quita espacios de las orillas', () => {
    expect(toProspectFreeText({ text: '  Chihuahua  ', maxLength: MAX_PROSPECT_OTHER_PLACE_LENGTH })).toBe('Chihuahua');
  });

  it('justo en el tope (60) queda igual; uno más se recorta a 60 en silencio', () => {
    expect(toProspectFreeText({ text: 'a'.repeat(MAX_PROSPECT_OTHER_PLACE_LENGTH), maxLength: MAX_PROSPECT_OTHER_PLACE_LENGTH })).toHaveLength(60);
    const cut = toProspectFreeText({ text: `${'b'.repeat(MAX_PROSPECT_OTHER_PLACE_LENGTH)}c`, maxLength: MAX_PROSPECT_OTHER_PLACE_LENGTH });
    expect(cut).toHaveLength(60);
    expect(cut).toBe('b'.repeat(60));
  });

  it('solo espacios → vacío (el flujo vuelve a pedirlo)', () => {
    expect(toProspectFreeText({ text: '   ', maxLength: MAX_PROSPECT_OTHER_PLACE_LENGTH })).toBe('');
  });
});

describe('toProspectFreeText con los topes de N1 y D1 (spec-12, WD)', () => {
  it.each([
    { label: 'N1 qué vende', max: MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH, expected: 300 },
    { label: 'D1 nombre completo', max: MAX_PROSPECT_FULL_NAME_LENGTH, expected: 120 }
  ])('$label: justo en el tope queda igual; uno más se recorta a $expected en silencio', ({ max, expected }) => {
    expect(toProspectFreeText({ text: 'a'.repeat(max), maxLength: max })).toBe('a'.repeat(expected));
    expect(toProspectFreeText({ text: `${'b'.repeat(max)}c`, maxLength: max })).toBe('b'.repeat(expected));
  });
});
