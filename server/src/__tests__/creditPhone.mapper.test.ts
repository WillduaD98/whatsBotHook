// El teléfono de cada fila del CSV de créditos (spec-16), sin BD: `parseWaId` y `resolveRowWaId`
// (mappers/creditsCsv.mapper.ts), y cómo lo usan las dos cargas: el catálogo (`toCreditFields`, credit.mapper) y el
// piloto (`hasPilotData` / `parseClienteCreditoCsvRow`, clienteCreditoCsv.mapper). Esperados desde spec-16:
// - "Regla del teléfono" 1–4: `NumeroWhatsapp` manda; vacío → `waId` normalizado (sin el "1" de 521); los dos y
//   distintos ya normalizados → "NumeroWhatsapp y waId no coinciden"; sin ninguno, la fila se guarda sin teléfono.
// - 4b: el que se usa inválido → la fila se rechaza con el motivo de su columna.
// - "Inventario: decisiones" (1): el mismo teléfono va a las dos cargas; una fila sin teléfono no lo manda en el `$set`.
//   (2): el teléfono solo ya no hace piloto; el piloto sigue exigiéndolo ("waId inválido").
import { describe, expect, it } from 'vitest';
import { hasPilotData, parseClienteCreditoCsvRow } from '../mappers/clienteCreditoCsv.mapper.js';
import { toCreditFields } from '../mappers/credit.mapper.js';
import { parseWaId, resolveRowWaId } from '../mappers/creditsCsv.mapper.js';

const NUMERO_INVALID = 'NumeroWhatsapp inválido (usa 52 + 10 dígitos)';
const WAID_INVALID = 'waId inválido (usa 52 + 10 dígitos)';
const MISMATCH = 'NumeroWhatsapp y waId no coinciden';
const CREDIT_ROW = { numeroCredito: '000123', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1' };
const PILOT_ROW = { numeroCredito: '000123', limite: '8000', plazos: '4|8' };

describe('parseWaId · celda de teléfono → 52 + 10 dígitos', () => {
  it.each([
    ['525512345678', '525512345678'],
    ['5215512345678', '525512345678'],
    [' 52 55 1234-5678 ', '525512345678']
  ])('%j → %j', (cell, waId) => {
    expect(parseWaId({ cell })).toBe(waId);
  });

  it.each(['5512345678', 'abc', '52551234567890', '', undefined])('%j → null', (cell) => {
    expect(parseWaId({ cell })).toBeNull();
  });
});

describe('resolveRowWaId · el teléfono de la fila', () => {
  it.each([
    ['solo NumeroWhatsapp', { numeroWhatsapp: '525512345678' }, '525512345678'],
    ['NumeroWhatsapp vacío → waId (sin el 1 de 521)', { numeroWhatsapp: '  ', waId: '5215512345678' }, '525512345678'],
    ['los dos iguales ya normalizados', { numeroWhatsapp: '525512345678', waId: '5215512345678' }, '525512345678']
  ])('%s → ese teléfono', (_label, row, waId) => {
    expect(resolveRowWaId(row)).toStrictEqual({ ok: true, waId });
  });

  it.each([{}, { numeroWhatsapp: '', waId: '   ' }])('sin teléfono (%j) → se carga sin teléfono (no es error)', (row) => {
    expect(resolveRowWaId(row)).toStrictEqual({ ok: true, waId: null });
  });

  it.each([
    ['los dos distintos ya normalizados', { numeroWhatsapp: '525512345678', waId: '5215598765432' }, MISMATCH],
    ['NumeroWhatsapp inválido', { numeroWhatsapp: '5512345678' }, NUMERO_INVALID],
    ['NumeroWhatsapp inválido aunque waId sea válido (se usa NumeroWhatsapp)', { numeroWhatsapp: 'abc', waId: '5215512345678' }, NUMERO_INVALID],
    ['NumeroWhatsapp vacío y waId inválido', { waId: '55-1234' }, WAID_INVALID]
  ])('%s → se rechaza: %j', (_label, row, reason) => {
    expect(resolveRowWaId(row)).toStrictEqual({ ok: false, reason });
  });

  // Sin fuente escrita, fijado como está hoy (reportado al Arquitecto): NumeroWhatsapp válido y waId con texto que no es
  // teléfono → cuenta como "no coinciden".
  it('NumeroWhatsapp válido y waId con texto inválido → "no coinciden"', () => {
    expect(resolveRowWaId({ numeroWhatsapp: '525512345678', waId: 'abc' })).toStrictEqual({ ok: false, reason: MISMATCH });
  });
});

describe('toCreditFields · el crédito guarda su teléfono', () => {
  it('con teléfono → los 4 campos más waId (52 + 10 dígitos)', () => {
    expect(toCreditFields({ ...CREDIT_ROW, numeroWhatsapp: '', waId: '5215512345678' })).toStrictEqual({
      // spec-42 (cambio declarado): sin las columnas de avance → progress null.
      ok: true, fields: { ...CREDIT_ROW, waId: '525512345678' }, payment: null, progress: null
    });
  });

  it('sin teléfono → solo los 4 campos (no se manda waId: no borra el guardado)', () => {
    expect(toCreditFields(CREDIT_ROW)).toStrictEqual({ ok: true, fields: CREDIT_ROW, payment: null, progress: null }); // spec-42 (cambio declarado): sin las columnas de avance → progress null.
  });

  it.each([
    [{ numeroWhatsapp: '525512345678', waId: '5215598765432' }, MISMATCH],
    [{ numeroWhatsapp: '123' }, NUMERO_INVALID],
    [{ waId: 'abc' }, WAID_INVALID]
  ])('teléfono %j → la fila completa se rechaza: %j', (phone, reason) => {
    expect(toCreditFields({ ...CREDIT_ROW, ...phone })).toStrictEqual({ ok: false, reason });
  });

  it('le falta una columna obligatoria y el teléfono no coincide → el motivo de la columna (va primero)', () => {
    expect(toCreditFields({ ...CREDIT_ROW, clabe: '', numeroWhatsapp: '525512345678', waId: '5215598765432' })).toStrictEqual({
      ok: false, reason: 'clabe requerida'
    });
  });
});

describe('piloto · el mismo teléfono de la fila', () => {
  it.each([{ waId: '5215512345678' }, { numeroWhatsapp: '525512345678' }])('solo teléfono (%j) → no es fila del piloto', (phone) => {
    expect(hasPilotData({ numeroCredito: '000123', ...phone })).toBe(false);
  });

  it('teléfono por NumeroWhatsapp → el perfil lo usa', () => {
    const result = parseClienteCreditoCsvRow({ ...PILOT_ROW, numeroWhatsapp: '525512345678' });
    expect(result.ok && result.input.waId).toBe('525512345678');
  });

  it.each([
    [{ numeroWhatsapp: '525512345678', waId: '5215598765432' }, MISMATCH],
    [{ numeroWhatsapp: 'abc' }, NUMERO_INVALID],
    [{}, WAID_INVALID]
  ])('teléfono %j → el perfil se rechaza: %j', (phone, reason) => {
    expect(parseClienteCreditoCsvRow({ ...PILOT_ROW, ...phone })).toStrictEqual({ ok: false, reason });
  });
});
