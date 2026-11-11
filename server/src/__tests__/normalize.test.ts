// Tests puros de utils/normalize.ts (spec-01 Tarea 0e). Sin I/O ni mocks. El esperado sale de la regla de cada helper:
// - normalizeText: minúsculas, sin acentos, letras repetidas a máximo 2, signos → espacio, espacios colapsados + trim.
// - normalizeCreditNumber: solo dígitos; null/undefined → "".
// - normalizeTo: "521" + 10 dígitos (13 en total) → "52" + esos 10; cualquier otro valor, igual.
// Además: los services de origen re-exportan la MISMA función (los importadores legado no cambian).
import { describe, expect, it } from 'vitest';
import { normalizeCreditNumber, normalizeText, normalizeTo } from '../utils/normalize.js';
import { normalizeCreditNumber as creditServiceNormalizeCreditNumber } from '../services/credit.service.js';
import { normalizeText as routerNormalizeText } from '../services/router.service.js';
import { normalizeTo as waidNormalizeTo } from '../services/waid.service.js';

describe('normalizeText · acentos', () => {
  it.each([
    ['café', 'cafe'],
    ['PAGUÉ', 'pague'],
    ['pingüino', 'pinguino'],
    ['Ñandú', 'nandu'],
    ['àèìòù âêîôû', 'aeiou aeiou']
  ])('%j → %j (se quita el acento y se queda la letra)', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it('marcas combinantes sueltas en los bordes del rango U+0300–U+036F también se quitan', () => {
    expect(normalizeText('àbͯc')).toBe('abc');
  });
});

describe('normalizeText · letras repetidas', () => {
  it.each([
    ['holaaaa', 'holaa'],
    ['HOLAAAA', 'holaa'],
    ['siiiii nooooo', 'sii noo'],
    ['holááá', 'holaa']
  ])('%j → %j (3 o más iguales quedan en 2)', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it('2 letras iguales se quedan; los dígitos repetidos NO se reducen (la regla es solo para letras)', () => {
    expect(normalizeText('llamar')).toBe('llamar');
    expect(normalizeText('10000')).toBe('10000');
  });
});

describe('normalizeText · signos y espacios', () => {
  it.each([
    ['¿Qué tal?', 'que tal'],
    ['hola,mundo', 'hola mundo'],
    ['Ya PAGUÉ ✅', 'ya pague'],
    ['$8,000', '8 000'],
    ['  Hola   Mundo  ', 'hola mundo'],
    ['hola\tmundo\n', 'hola mundo']
  ])('%j → %j', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it.each(['', '   ', '!!! ✅ ¿?'])('%j (vacío, solo espacios o solo signos) → ""', (input) => {
    expect(normalizeText(input)).toBe('');
  });
});

describe('normalizeCreditNumber · solo dígitos', () => {
  it.each([
    [' 12-34 a5', '12345'],
    ['CR-000123', '000123'],
    [12345, '12345'],
    ['abc', '']
  ])('%j → %j (los ceros a la izquierda se conservan: es texto, no número)', (input, expected) => {
    expect(normalizeCreditNumber(input)).toBe(expected);
  });

  it.each([null, undefined])('%j → ""', (input) => {
    expect(normalizeCreditNumber(input)).toBe('');
  });
});

describe('normalizeTo · 521 + 10 dígitos → 52…', () => {
  it('"5215512345678" (521 + 10 dígitos) → "525512345678"', () => {
    expect(normalizeTo('5215512345678')).toBe('525512345678');
  });

  it.each([
    ['525512345678', 'ya normalizado (52 + 10)'],
    ['52155123456', '521 con 11 dígitos'],
    ['521551234567890', '521 con 15 dígitos'],
    ['5225512345678', '13 dígitos que no empiezan con 521'],
    ['15512345678', 'otro país'],
    ['', 'vacío']
  ])('%j (%s) → sin cambio', (input) => {
    expect(normalizeTo(input)).toBe(input);
  });
});

describe('re-export desde los services de origen (importadores legado sin cambios)', () => {
  it('router.service, credit.service y waid.service exponen la MISMA función de utils/normalize', () => {
    expect(routerNormalizeText).toBe(normalizeText);
    expect(creditServiceNormalizeCreditNumber).toBe(normalizeCreditNumber);
    expect(waidNormalizeTo).toBe(normalizeTo);
  });
});
