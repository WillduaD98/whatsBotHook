// Tests puros de mappers/credit.mapper.ts (spec-03b 2c-1). Sin BD. Reglas:
// - Fila a cargar: el número de crédito se guarda solo en dígitos y los demás campos recortados; si falta uno, la
//   fila se omite con el motivo de la PRIMERA columna vacía, en el orden numeroCredito → nombre → clabe → referencia
//   (mismos textos que hoy). Las válidas recuerdan su índice original para ubicar después los errores de BD.
// - Paginación del panel (igual que hoy): página ≥ 1 (1 por defecto), tamaño entre 1 y 100 (20 por defecto); lo
//   que no es número, o es 0, cuenta como no enviado; búsqueda recortada.
// - DTO (D-a): exactamente id (string), numeroCredito, nombre, clabe, referencia y activo; nada de _id, __v ni fechas.
// La búsqueda (dígitos / literal con signos) se prueba de punta a punta en credits.list.test.ts.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { classifyCreditRows, toCreditDto, toCreditFields, toCreditListDto, toCreditListInput } from '../mappers/credit.mapper.js';
import type { CreditLean } from '../types/credit.types.js';

const CREDIT_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60718');
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');

/** Crédito tal como sale de BD con `.lean()`, con los campos internos que el DTO no debe exponer. */
const CREDIT_LEAN: CreditLean = {
  _id: CREDIT_ID,
  numeroCredito: '000123',
  nombre: 'Ana Ruiz',
  clabe: '012180001234567890',
  referencia: 'REF-9',
  activo: true,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT
};

const CREDIT_DTO = {
  id: '64b7f0c2a1b2c3d4e5f60718',
  numeroCredito: '000123',
  nombre: 'Ana Ruiz',
  clabe: '012180001234567890',
  referencia: 'REF-9',
  // spec-56 E1c (cambio declarado): el número de cliente, null si el crédito todavía no lo tiene.
  numeroCliente: null,
  activo: true
};

describe('toCreditFields (validación de una fila)', () => {
  it('fila completa → número solo en dígitos y demás campos recortados', () => {
    expect(toCreditFields({ numeroCredito: ' CR-000.123 ', nombre: '  Ana ', clabe: ' 0121 ', referencia: ' R1 ' })).toEqual({
      ok: true,
      fields: { numeroCredito: '000123', nombre: 'Ana', clabe: '0121', referencia: 'R1' },
      // spec-18: sin fecha ni monto, la fila se carga sin cartera. spec-42 (cambio declarado): sin las columnas de avance → progress null.
      payment: null,
      progress: null
    });
  });

  it.each([
    [{ numeroCredito: 'CR-', nombre: 'Ana', clabe: 'C', referencia: 'R' }, 'NumeroCredito vacío o inválido'],
    [{ nombre: 'Ana', clabe: 'C', referencia: 'R' }, 'NumeroCredito vacío o inválido'],
    [{ numeroCredito: '1', nombre: '   ', clabe: 'C', referencia: 'R' }, 'nombre requerido'],
    [{ numeroCredito: '1', nombre: 'Ana', referencia: 'R' }, 'clabe requerida'],
    [{ numeroCredito: '1', nombre: 'Ana', clabe: 'C', referencia: '' }, 'referencia requerida'],
    [{}, 'NumeroCredito vacío o inválido'],
    [{ numeroCredito: '1' }, 'nombre requerido']
  ])('%j → omitida: %j (la primera columna que falta)', (row, reason) => {
    expect(toCreditFields(row)).toEqual({ ok: false, reason });
  });
});

describe('classifyCreditRows', () => {
  it('separa válidas (con su índice original) de rechazadas (con su fila y motivo)', () => {
    const classification = classifyCreditRows({
      rows: [
        { numeroCredito: '1', nombre: 'Ana', clabe: 'C1', referencia: 'R1' },
        { numeroCredito: '2', nombre: 'Luis', referencia: 'R2' },
        { numeroCredito: '3', nombre: 'Eva', clabe: 'C3', referencia: 'R3', fechaPago: '07/12/2026', monto: '$750.00' }
      ]
    });

    expect(classification).toEqual({
      fields: [
        { numeroCredito: '1', nombre: 'Ana', clabe: 'C1', referencia: 'R1' },
        { numeroCredito: '3', nombre: 'Eva', clabe: 'C3', referencia: 'R3' }
      ],
      rowIndexByOperation: [0, 2],
      errores: [{ fila: 1, motivo: 'clabe requerida' }],
      // spec-18: el pago que toca de cada fila que lo trae, con su número y su fila.
      // spec-42 (cambio declarado): sin las columnas de avance → progress null.
      payments: [{ dueDay: '2026-12-07', amount: 750, numeroCredito: '3', fila: 2, progress: null }]
    });
  });

  it('sin filas → nada que escribir ni reportar', () => {
    expect(classifyCreditRows({ rows: [] })).toEqual({ fields: [], rowIndexByOperation: [], errores: [], payments: [] });
  });
});

describe('toCreditListInput (paginación y búsqueda del panel)', () => {
  it('sin parámetros → página 1, 20 por página, sin búsqueda', () => {
    expect(toCreditListInput({ page: undefined, pageSize: undefined, search: undefined })).toEqual({
      page: 1,
      pageSize: 20,
      search: ''
    });
  });

  it('valores válidos se respetan y la búsqueda se recorta', () => {
    expect(toCreditListInput({ page: '3', pageSize: '10', search: '  CR-12 ' })).toEqual({ page: 3, pageSize: 10, search: 'CR-12' });
  });

  it.each([
    ['100', 100],
    ['101', 100],
    ['500', 100],
    ['1', 1],
    ['-5', 1],
    ['0', 20],
    ['abc', 20],
    ['', 20]
  ])('pageSize %j → %i (tope 100, mínimo 1; 0 o no número = por defecto)', (pageSize, expected) => {
    expect(toCreditListInput({ page: undefined, pageSize, search: undefined }).pageSize).toBe(expected);
  });

  it.each([
    ['2', 2],
    ['0', 1],
    ['-2', 1],
    ['abc', 1]
  ])('page %j → %i (mínimo 1)', (page, expected) => {
    expect(toCreditListInput({ page, pageSize: undefined, search: undefined }).page).toBe(expected);
  });
});

describe('toCreditDto / toCreditListDto (salida al panel, D-a)', () => {
  it('lean → exactamente los 7 campos de la tabla (con numeroCliente, spec-56 E1c), con id string y sin _id/__v/fechas', () => {
    const dto = toCreditDto(CREDIT_LEAN);
    expect(dto).toStrictEqual(CREDIT_DTO);
    expect(Object.keys(dto).sort()).toEqual(['activo', 'clabe', 'id', 'nombre', 'numeroCliente', 'numeroCredito', 'referencia']);
  });

  it('crédito inactivo conserva activo=false', () => {
    expect(toCreditDto({ ...CREDIT_LEAN, activo: false }).activo).toBe(false);
  });

  it('la página conserva total/page/pageSize y cada item sale como DTO', () => {
    expect(toCreditListDto({ items: [CREDIT_LEAN], total: 41, page: 3, pageSize: 20 })).toStrictEqual({
      items: [CREDIT_DTO],
      total: 41,
      page: 3,
      pageSize: 20
    });
  });
});
