// Reglas puras de "Corregir teléfono" de un crédito (spec-41 Parte A, mappers/creditPhone.mapper.ts; el teléfono de
// cada fila del CSV está en creditPhone.mapper.test.ts). Esperados desde el spec (Parte A, "Decisiones con el
// inventario de Tests" 3, decisiones de WD 1A y 2A, "Huecos H1 y H2" y textos):
// - el cuerpo: solo `waId`, normalizado con la regla del CSV (521, espacios, guiones); 10 dígitos sin 52 o letras →
//   400 TELEFONO_INVALIDO "Escribe el teléfono con 52 + 10 dígitos."; otra forma del cuerpo → 400 DATOS_INVALIDOS;
// - misma persona = mismo nombre sin acentos, mayúsculas ni espacios de sobra (una renovación repite el teléfono);
// - otro crédito activo de otra persona → 409; un perfil del piloto en el número: de otra persona, de un crédito
//   inactivo o inexistente → 409; de la misma persona → se cambia el crédito y su perfil NO se mueve; sin nadie → el
//   perfil se mueve con el crédito;
// - el CSV no pisa un teléfono corregido a mano: sus filas llevan el teléfono actual del crédito.
import { describe, expect, it } from 'vitest';
import { decideCreditPhoneChange, isSamePersonName, toCreditPhoneBody, withEditedPhones } from '../mappers/creditPhone.mapper.js';

const INVALID_PHONE = { status: 400, code: 'TELEFONO_INVALIDO', message: 'Escribe el teléfono con 52 + 10 dígitos.' };
const INVALID_DATA = { status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' };

describe('toCreditPhoneBody', () => {
  it.each([
    { label: 'ya en el formato interno', waId: '525512345678' },
    { label: 'con 521 y espacios', waId: '521 55 1234 5678' },
    { label: 'con guiones', waId: '52-55-1234-5678' }
  ])('$label → 525512345678', ({ waId }) => {
    expect(toCreditPhoneBody({ body: { waId } })).toStrictEqual({ waId: '525512345678' });
  });

  it.each(['5512345678', 'abc', '52551234567'])('%j (no da 52 + 10 dígitos) → 400 TELEFONO_INVALIDO con su texto', (waId) => {
    expect(() => toCreditPhoneBody({ body: { waId } })).toThrow(expect.objectContaining(INVALID_PHONE));
  });

  it.each([{}, { waId: '' }, { waId: 5512345678 }, { waId: '525512345678', nombre: 'otro' }, null])('cuerpo %j → 400 DATOS_INVALIDOS', (body) => {
    expect(() => toCreditPhoneBody({ body })).toThrow(expect.objectContaining(INVALID_DATA));
  });
});

describe('isSamePersonName', () => {
  it.each([
    ['María López', 'MARIA LOPEZ', true],
    ['  Ana  Ruiz ', 'ana ruiz', true],
    ['Ana Ruiz', 'Ana Ruíz Pérez', false]
  ])('%j y %j → %j', (first, second, expected) => {
    expect(isSamePersonName({ first, second })).toBe(expected);
  });
});

describe('decideCreditPhoneChange', () => {
  it.each([
    { label: 'nadie más lo usa → cambia y el perfil se mueve', others: [], owner: { kind: 'NONE' as const }, expected: { kind: 'CHANGE', moveProfile: true } },
    { label: 'otro crédito activo de la misma persona (renovación) → cambia', others: ['ANA RUIZ'], owner: { kind: 'NONE' as const }, expected: { kind: 'CHANGE', moveProfile: true } },
    { label: 'otro crédito activo de otra persona → 409', others: ['Luis Pérez'], owner: { kind: 'NONE' as const }, expected: { kind: 'IN_USE' } },
    { label: 'perfil de otro crédito de otra persona → 409', others: [], owner: { kind: 'OTHER' as const, creditName: 'Luis Pérez' }, expected: { kind: 'IN_USE' } },
    { label: 'perfil de un crédito inactivo o que no existe → 409', others: [], owner: { kind: 'OTHER' as const, creditName: null }, expected: { kind: 'IN_USE' } },
    { label: 'perfil de la misma persona → cambia y su perfil no se mueve', others: [], owner: { kind: 'OTHER' as const, creditName: 'ana ruiz' }, expected: { kind: 'CHANGE', moveProfile: false } }
  ])('$label', ({ others, owner, expected }) => {
    expect(decideCreditPhoneChange({ creditName: 'Ana Ruiz', otherCreditNames: others, owner })).toStrictEqual(expected);
  });
});

describe('withEditedPhones · el CSV no pisa un teléfono corregido a mano', () => {
  it('solo las filas de créditos corregidos llevan el teléfono actual (numeroWhatsapp y waId); las demás, igual', () => {
    const rows = [
      { numeroCredito: '000123', numeroWhatsapp: '525500000000', waId: '525500000000', nombre: 'Ana Ruiz' },
      { numeroCredito: '000456', numeroWhatsapp: '525511111111', waId: '525511111111', nombre: 'Luis Pérez' }
    ];
    const editedPhones = new Map([['000123', '525512345678']]);
    expect(withEditedPhones({ rows, editedPhones })).toStrictEqual([
      { numeroCredito: '000123', numeroWhatsapp: '525512345678', waId: '525512345678', nombre: 'Ana Ruiz' },
      rows[1]
    ]);
  });
});
