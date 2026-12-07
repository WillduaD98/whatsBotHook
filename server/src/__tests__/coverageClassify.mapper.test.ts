// Tests de `classifyCoverage` (spec-10, "¿esta ubicación cae en cobertura?"): función pura con haversine propio.
// Reglas (spec-10, decisión 5 y "Contrato técnico"):
// - Fuera de todo círculo activo → SIN_COBERTURA; sin círculos → SIN_COBERTURA.
// - Si la ubicación cae en varios círculos, gana la prioridad SIN_COBERTURA > REVISAR_ASESOR > CON_COBERTURA
//   (los huecos SIN_COBERTURA ganan siempre), sin importar el orden de la lista.
// - Los círculos con `active: false` (efectivo: círculo, ciudad y estado) no cuentan.
// Las coordenadas de prueba son LITERALES a distancias conocidas del centro (León, 21.125, -101.686), medidas con
// haversine y con margen de ±1 m respecto al radio: el resultado no depende de usar R = 6 371 000 m o 6 371 008.8 m
// (radio MEDIO de la Tierra, el que usa haversine). Con el radio ecuatorial (6 378 137 m) el punto de 29 999 m
// saldría a ~30 032 m y el test fallaría a propósito: ese radio no es el de la fórmula.
// Orilla (WD 2026-12-03): distancia igual o menor al radio = dentro. La igualdad exacta no se prueba con
// coordenadas (flotantes); el margen de 1 m de cada lado fija de qué lado cae el borde.
import { describe, expect, it } from 'vitest';
import { classifyCoverage, matchCoverage } from '../mappers/coverageClassify.mapper.js';
import type { CoverageCircleFixture, CoverageLocationFixture } from './helpers/coverageTest.types.js';

/** Centro de todos los círculos de prueba. */
const LEON: CoverageLocationFixture = { lat: 21.125, lng: -101.686 };

/** 999 m al norte del centro. */
const NORTH_999_M: CoverageLocationFixture = { lat: 21.1339842, lng: -101.686 };
/** 1 001 m al norte del centro. */
const NORTH_1001_M: CoverageLocationFixture = { lat: 21.1340022, lng: -101.686 };
/** 499 m al este del centro (sobre el paralelo: ejercita el coseno de la latitud). */
const EAST_499_M: CoverageLocationFixture = { lat: 21.125, lng: -101.6811891 };
/** 501 m al este del centro. */
const EAST_501_M: CoverageLocationFixture = { lat: 21.125, lng: -101.6811698 };
/** 29 999 m al norte del centro (radio máximo de un círculo: 30 000 m). */
const NORTH_29999_M: CoverageLocationFixture = { lat: 21.3947875, lng: -101.686 };
/** 30 001 m al norte del centro. */
const NORTH_30001_M: CoverageLocationFixture = { lat: 21.3948055, lng: -101.686 };

/** Colonia con cobertura de 1 km. */
const CON_1_KM: CoverageCircleFixture = { kind: 'CON_COBERTURA', center: LEON, radiusMeters: 1000, active: true };
/** Colonia a revisar por un asesor, 1 km. */
const REVISAR_1_KM: CoverageCircleFixture = { kind: 'REVISAR_ASESOR', center: LEON, radiusMeters: 1000, active: true };
/** Hueco sin cobertura, 1 km. */
const SIN_1_KM: CoverageCircleFixture = { kind: 'SIN_COBERTURA', center: LEON, radiusMeters: 1000, active: true };
/** Colonia con cobertura de 500 m. */
const CON_500_M: CoverageCircleFixture = { kind: 'CON_COBERTURA', center: LEON, radiusMeters: 500, active: true };
/** Ciudad completa: círculo con el radio máximo (30 km). */
const CON_30_KM: CoverageCircleFixture = { kind: 'CON_COBERTURA', center: LEON, radiusMeters: 30000, active: true };
/** Hueco SIN_COBERTURA desactivado (o de una ciudad/estado desactivado). */
const SIN_1_KM_INACTIVE: CoverageCircleFixture = { ...SIN_1_KM, active: false };
/** Hueco SIN_COBERTURA chico (500 m) en el mismo centro. */
const SIN_500_M: CoverageCircleFixture = { kind: 'SIN_COBERTURA', center: LEON, radiusMeters: 500, active: true };

describe('classifyCoverage: un círculo', () => {
  it.each([
    { label: '999 m al norte, radio 1 km → dentro', location: NORTH_999_M, circle: CON_1_KM, expected: 'CON_COBERTURA' },
    { label: '1 001 m al norte, radio 1 km → fuera', location: NORTH_1001_M, circle: CON_1_KM, expected: 'SIN_COBERTURA' },
    { label: '499 m al este, radio 500 m → dentro', location: EAST_499_M, circle: CON_500_M, expected: 'CON_COBERTURA' },
    { label: '501 m al este, radio 500 m → fuera', location: EAST_501_M, circle: CON_500_M, expected: 'SIN_COBERTURA' },
    { label: 'el mismo centro → dentro', location: LEON, circle: CON_500_M, expected: 'CON_COBERTURA' },
    { label: '29 999 m, radio 30 km → dentro', location: NORTH_29999_M, circle: CON_30_KM, expected: 'CON_COBERTURA' },
    { label: '30 001 m, radio 30 km → fuera', location: NORTH_30001_M, circle: CON_30_KM, expected: 'SIN_COBERTURA' },
    { label: 'dentro de un REVISAR_ASESOR', location: NORTH_999_M, circle: REVISAR_1_KM, expected: 'REVISAR_ASESOR' },
    { label: 'fuera de un REVISAR_ASESOR', location: NORTH_1001_M, circle: REVISAR_1_KM, expected: 'SIN_COBERTURA' },
    { label: 'dentro de un hueco SIN_COBERTURA', location: NORTH_999_M, circle: SIN_1_KM, expected: 'SIN_COBERTURA' }
  ])('$label', ({ location, circle, expected }) => {
    expect(classifyCoverage({ location, circles: [circle] })).toBe(expected);
  });
});

describe('classifyCoverage: sin círculos o inactivos', () => {
  it('sin círculos → SIN_COBERTURA', () => {
    expect(classifyCoverage({ location: LEON, circles: [] })).toBe('SIN_COBERTURA');
  });

  it('solo un círculo CON_COBERTURA inactivo que contiene el punto → SIN_COBERTURA', () => {
    const inactive: CoverageCircleFixture = { ...CON_1_KM, active: false };
    expect(classifyCoverage({ location: NORTH_999_M, circles: [inactive] })).toBe('SIN_COBERTURA');
  });

  it('hueco SIN_COBERTURA inactivo encima de un CON_COBERTURA activo → CON_COBERTURA (el inactivo no cuenta)', () => {
    expect(classifyCoverage({ location: NORTH_999_M, circles: [CON_1_KM, SIN_1_KM_INACTIVE] })).toBe('CON_COBERTURA');
    expect(classifyCoverage({ location: NORTH_999_M, circles: [SIN_1_KM_INACTIVE, CON_1_KM] })).toBe('CON_COBERTURA');
  });

  it('REVISAR_ASESOR inactivo encima de un CON_COBERTURA activo → CON_COBERTURA', () => {
    const inactive: CoverageCircleFixture = { ...REVISAR_1_KM, active: false };
    expect(classifyCoverage({ location: NORTH_999_M, circles: [CON_1_KM, inactive] })).toBe('CON_COBERTURA');
  });
});

describe('classifyCoverage: círculos cruzados (SIN_COBERTURA > REVISAR_ASESOR > CON_COBERTURA)', () => {
  it.each([
    { label: 'CON + REVISAR → REVISAR_ASESOR', circles: [CON_1_KM, REVISAR_1_KM], expected: 'REVISAR_ASESOR' },
    { label: 'REVISAR + CON → REVISAR_ASESOR', circles: [REVISAR_1_KM, CON_1_KM], expected: 'REVISAR_ASESOR' },
    { label: 'CON + SIN → SIN_COBERTURA', circles: [CON_1_KM, SIN_1_KM], expected: 'SIN_COBERTURA' },
    { label: 'SIN + CON → SIN_COBERTURA', circles: [SIN_1_KM, CON_1_KM], expected: 'SIN_COBERTURA' },
    { label: 'REVISAR + SIN → SIN_COBERTURA', circles: [REVISAR_1_KM, SIN_1_KM], expected: 'SIN_COBERTURA' },
    { label: 'CON + REVISAR + SIN → SIN_COBERTURA', circles: [CON_1_KM, REVISAR_1_KM, SIN_1_KM], expected: 'SIN_COBERTURA' },
    { label: 'SIN + REVISAR + CON → SIN_COBERTURA', circles: [SIN_1_KM, REVISAR_1_KM, CON_1_KM], expected: 'SIN_COBERTURA' },
    { label: 'ciudad completa (30 km) + colonia a revisar → REVISAR_ASESOR', circles: [CON_30_KM, REVISAR_1_KM], expected: 'REVISAR_ASESOR' }
  ])('punto dentro de todos: $label', ({ circles, expected }) => {
    expect(classifyCoverage({ location: NORTH_999_M, circles })).toBe(expected);
  });

  it('un hueco SIN_COBERTURA cercano que NO contiene el punto no gana: 999 m fuera del hueco de 500 m → CON_COBERTURA', () => {
    expect(classifyCoverage({ location: NORTH_999_M, circles: [SIN_500_M, CON_1_KM] })).toBe('CON_COBERTURA');
  });

  it('un REVISAR_ASESOR cercano que NO contiene el punto no gana: 1 001 m, dentro solo de la ciudad completa → CON_COBERTURA', () => {
    expect(classifyCoverage({ location: NORTH_1001_M, circles: [REVISAR_1_KM, CON_30_KM] })).toBe('CON_COBERTURA');
  });

  it('ciudad completa con hueco: dentro del hueco → SIN_COBERTURA; fuera del hueco → CON_COBERTURA', () => {
    expect(classifyCoverage({ location: EAST_499_M, circles: [CON_30_KM, SIN_500_M] })).toBe('SIN_COBERTURA');
    expect(classifyCoverage({ location: EAST_501_M, circles: [CON_30_KM, SIN_500_M] })).toBe('CON_COBERTURA');
  });
});

// `matchCoverage` (spec-11, precisión 2 del Arquitecto): además del tipo, la zona que decidió (la de mayor prioridad y,
// con empate, la de centro más cercano) y todas las zonas activas que contienen el punto.
describe('matchCoverage: zona que decide y zonas que contienen', () => {
  /** Con cobertura, 100 m alrededor del punto a 1 001 m: el punto a 999 m queda a ~2 m de su centro. */
  const CON_100_M_NORTH: CoverageCircleFixture = { kind: 'CON_COBERTURA', center: NORTH_1001_M, radiusMeters: 100, active: true };

  it('fuera de todo → SIN_COBERTURA, sin zona y sin zonas que contengan', () => {
    expect(matchCoverage({ location: NORTH_30001_M, circles: [CON_1_KM, SIN_500_M] })).toStrictEqual({
      kind: 'SIN_COBERTURA',
      matched: null,
      containing: []
    });
  });

  it('dentro de CON y REVISAR → decide REVISAR; contienen las dos, en el orden de la lista', () => {
    const result = matchCoverage({ location: NORTH_999_M, circles: [CON_1_KM, REVISAR_1_KM] });
    expect(result.kind).toBe('REVISAR_ASESOR');
    expect(result.matched).toBe(REVISAR_1_KM);
    expect(result.containing).toStrictEqual([CON_1_KM, REVISAR_1_KM]);
  });

  it.each([
    { label: 'la de 1 km primero', circles: [CON_1_KM, CON_100_M_NORTH] },
    { label: 'la de 100 m primero', circles: [CON_100_M_NORTH, CON_1_KM] }
  ])('empate de tipo: decide la de centro más cercano ($label)', ({ circles }) => {
    expect(matchCoverage({ location: NORTH_999_M, circles }).matched).toBe(CON_100_M_NORTH);
  });

  it('un hueco inactivo no decide ni aparece entre las que contienen', () => {
    const result = matchCoverage({ location: NORTH_999_M, circles: [SIN_1_KM_INACTIVE, CON_1_KM] });
    expect(result.kind).toBe('CON_COBERTURA');
    expect(result.matched).toBe(CON_1_KM);
    expect(result.containing).toStrictEqual([CON_1_KM]);
  });

  it('una zona cercana que no contiene el punto no aparece: 999 m, hueco de 500 m → solo la de 1 km', () => {
    expect(matchCoverage({ location: NORTH_999_M, circles: [SIN_500_M, CON_1_KM] }).containing).toStrictEqual([CON_1_KM]);
  });
});
