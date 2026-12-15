// Piezas puras del catálogo de niveles (spec-55 E1), sin BD. Esperados literales del spec:
// - "nivel" es un entero ≥ 1, sin tope (`isLoyaltyLevelNumber`, Bordes del tope: el modelo y la regla no llevan máximo;
//   E3 sube el nivel por renovación). Reemplaza los casos de `isNivelConfianza` (cambio declarado).
// - spec-55 E2 (WD, cambio declarado): sin respaldo al nivel anterior; un nivel solo usa su imagen propia. Se van
//   `levelImageFor` e `imageFromLevel` (E1 R1).
// - El DTO identifica el nivel por `number`: sin `_id` ni `__v`; la imagen es solo la suya (Notas del Revisor).
// - Lo que escribe una persona (la ruta del catálogo): número de 1 a 24 (WD), nombre obligatorio (no vacío) y recompensa
//   que puede ir vacía ("" nunca null); Zod estricto: un campo de más → 400. El PATCH no cambia el número (Bordes 3).
// - Textos de error aprobados por WD ("Textos de E1 aprobados por WD").
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { PilotoError } from '../errors/PilotoErrores.js';
import { toUploadedImage } from '../mappers/pilotoRequest.mapper.js';
import {
  toLoyaltyLevelCreateBody,
  toLoyaltyLevelDto,
  toLoyaltyLevelNumber,
  toLoyaltyLevelUpdateBody
} from '../mappers/loyaltyLevel.mapper.js';
import type { LevelImage } from '../types/loyaltyLevel.types.js';
import { isCapturedLoyaltyLevel, isLoyaltyLevelNumber } from '../utils/loyaltyLevel.js';

const INVALID = expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' });

/** Imagen de prueba del nivel 3 (como la devuelve el disco). */
const IMAGE_3: LevelImage = { path: '/u/piloto/niveles/nivel-3.jpg', filename: 'nivel-3.jpg', mimeType: 'image/jpeg', url: '/uploads/piloto/niveles/nivel-3.jpg?v=3' };

describe('isLoyaltyLevelNumber · entero desde 1, sin tope', () => {
  it.each([1, 2, 24, 25, 100])('%j → es un nivel', (value) => {
    expect(isLoyaltyLevelNumber({ value })).toBe(true);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('%j → no es un nivel', (value) => {
    expect(isLoyaltyLevelNumber({ value })).toBe(false);
  });
});

// spec-55 E1 R1: lo que captura una persona (CSV y alta en el catálogo) es un entero de 1 a 24 (WD); el sistema no usa ese tope.
describe('isCapturedLoyaltyLevel · entero de 1 a 24', () => {
  it.each([1, 2, 24])('%j → se puede capturar', (value) => {
    expect(isCapturedLoyaltyLevel({ value })).toBe(true);
  });

  it.each([0, -1, 1.5, 25, 100, Number.NaN])('%j → no se puede capturar', (value) => {
    expect(isCapturedLoyaltyLevel({ value })).toBe(false);
  });
});

describe('toLoyaltyLevelDto · el nivel para el panel', () => {
  const level = { _id: new Types.ObjectId(), number: 3, name: 'Confianza', reward: 'aumento pequeño de monto' };

  // spec-55 E2 (cambio declarado): sin `imageFromLevel`; la imagen es solo la propia del nivel.
  it('con imagen → número, nombre, recompensa y la URL de la suya; sin _id ni __v', () => {
    expect(toLoyaltyLevelDto({ level, image: IMAGE_3 })).toStrictEqual({
      number: 3, name: 'Confianza', reward: 'aumento pequeño de monto', imageUrl: '/uploads/piloto/niveles/nivel-3.jpg?v=3'
    });
  });

  it('sin imagen propia → imageUrl null', () => {
    expect(toLoyaltyLevelDto({ level, image: null })).toStrictEqual({ number: 3, name: 'Confianza', reward: 'aumento pequeño de monto', imageUrl: null });
  });
});

describe('toLoyaltyLevelNumber · el número de la ruta', () => {
  it.each([['1', 1], ['3', 3], ['24', 24]])('"%s" → %j', (number, expected) => {
    expect(toLoyaltyLevelNumber({ params: { number } })).toBe(expected);
  });

  it.each([['0'], ['25'], ['-1'], ['1.5'], ['abc'], ['']])('"%s" → 400', (number) => {
    expect(() => toLoyaltyLevelNumber({ params: { number } })).toThrow(INVALID);
  });

  it('un parámetro de más → 400', () => {
    expect(() => toLoyaltyLevelNumber({ params: { number: '3', extra: 'x' } })).toThrow(INVALID);
  });
});

describe('toLoyaltyLevelCreateBody · "Agregar nivel"', () => {
  it('número, nombre y recompensa sin espacios de las orillas', () => {
    expect(toLoyaltyLevelCreateBody({ body: { number: 5, name: '  Leyenda ', reward: ' congelador de racha ' } })).toStrictEqual({
      number: 5, name: 'Leyenda', reward: 'congelador de racha'
    });
  });

  it.each([
    ['nivel 24 (el tope)', { number: 24, name: 'Dos años', reward: '' }],
    ['recompensa vacía', { number: 1, name: 'Arranque', reward: '' }],
    ['nombre de 40 y recompensa de 200', { number: 2, name: 'n'.repeat(40), reward: 'r'.repeat(200) }]
  ])('%s → entra', (_label, body) => {
    expect(toLoyaltyLevelCreateBody({ body })).toStrictEqual(body);
  });

  it.each([
    ['nivel 25', { number: 25, name: 'X', reward: '' }],
    ['nivel 0', { number: 0, name: 'X', reward: '' }],
    ['nivel con decimales', { number: 1.5, name: 'X', reward: '' }],
    ['nivel como texto', { number: '3', name: 'X', reward: '' }],
    ['nombre vacío', { number: 3, name: '', reward: '' }],
    ['nombre de solo espacios', { number: 3, name: '   ', reward: '' }],
    ['nombre de 41', { number: 3, name: 'n'.repeat(41), reward: '' }],
    ['recompensa de 201', { number: 3, name: 'X', reward: 'r'.repeat(201) }],
    ['recompensa null', { number: 3, name: 'X', reward: null }],
    ['sin recompensa', { number: 3, name: 'X' }],
    ['un campo de más', { number: 3, name: 'X', reward: '', imageUrl: '/x.png' }]
  ])('%s → 400', (_label, body) => {
    expect(() => toLoyaltyLevelCreateBody({ body })).toThrow(INVALID);
  });
});

describe('toLoyaltyLevelUpdateBody · "Editar" (nombre y recompensa)', () => {
  it('nombre y recompensa (vacía vale)', () => {
    expect(toLoyaltyLevelUpdateBody({ body: { name: ' Socio ', reward: '' } })).toStrictEqual({ name: 'Socio', reward: '' });
  });

  it.each([
    ['trae el número (no se edita)', { number: 4, name: 'Socio', reward: '' }],
    ['nombre vacío', { name: '', reward: '' }],
    ['recompensa null', { name: 'Socio', reward: null }]
  ])('%s → 400', (_label, body) => {
    expect(() => toLoyaltyLevelUpdateBody({ body })).toThrow(INVALID);
  });
});

describe('errores del catálogo (textos aprobados por WD)', () => {
  it.each([
    [{ pilotoCode: 'NIVEL_DUPLICADO', levelNumber: 3 } as const, 409, 'Ya existe el nivel 3.'],
    [{ pilotoCode: 'NIVEL_EN_USO' } as const, 409, 'Ese nivel lo tienen clientes: no se puede borrar, solo editar.'],
    [{ pilotoCode: 'NIVEL_NO_ENCONTRADO' } as const, 404, 'Ese nivel ya no existe.']
  ])('%j → %j "%s"', (input, status, message) => {
    expect(new PilotoError(input)).toMatchObject({ status, code: input.pilotoCode, message });
  });
});

// spec-55 E2 (cambio declarado): la imagen subida es solo la de un nivel; sin archivo o fuera de JPG/PNG → 400
// DATOS_INVALIDOS (ya no hay IMAGEN_GANCHO_INVALIDA).
describe('toUploadedImage · la imagen que subió el panel', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

  it('"IMAGE/PNG" → sus bytes y el formato en minúsculas', () => {
    expect(toUploadedImage({ file: { mimetype: 'IMAGE/PNG', buffer: PNG } })).toStrictEqual({ buffer: PNG, mimeType: 'image/png' });
  });

  it.each([
    ['sin archivo', undefined],
    ['un GIF', { mimetype: 'image/gif', buffer: PNG }]
  ] as const)('%s → 400 DATOS_INVALIDOS', (_label, file) => {
    expect(() => toUploadedImage({ file })).toThrow(INVALID);
  });
});
