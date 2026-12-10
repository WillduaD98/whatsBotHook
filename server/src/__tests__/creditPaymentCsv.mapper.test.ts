// La fecha y el monto de cada fila del CSV de créditos (spec-18 B1), sin BD: `readRowPayment`
// (mappers/creditPaymentCsv.mapper.ts) y cómo los usa `toCreditFields` (credit.mapper). Esperados desde spec-18:
// - "Respuestas de WD (segunda tanda)": la fecha dd/mm/aaaa o dd/mm/aa, día primero; el monto con o sin `$`, comas de
//   miles y espacios, mayor que 0. Una fila sin fecha ni monto se carga como hoy, sin cartera; no es error.
// - "Motivos exactos" (1): con solo uno de los dos, el motivo nombra el que falta; (2): "31/02/2026" es fecha inválida.
//   Textos: "Fecha de pago inválida (usa dd/mm/aaaa)" y "Monto inválido".
import { describe, expect, it } from 'vitest';
import { toCreditFields } from '../mappers/credit.mapper.js';
import { readRowPayment } from '../mappers/creditPaymentCsv.mapper.js';

const INVALID_DATE = 'Fecha de pago inválida (usa dd/mm/aaaa)';
const INVALID_AMOUNT = 'Monto inválido';
const CREDIT_ROW = { numeroCredito: '000123', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1' };

describe('readRowPayment · el pago que toca de la fila', () => {
  it.each([
    ['07/12/2026', '750.00', { dueDay: '2026-12-07', amount: 750 }],
    ['02/09/2026', '$750.00', { dueDay: '2026-09-02', amount: 750 }],
    ['7/12/26', '$1,200.00', { dueDay: '2026-12-07', amount: 1200 }],
    [' 07/12/26 ', ' $ 1,200.50 ', { dueDay: '2026-12-07', amount: 1200.5 }]
  ])('fecha %j y monto %j → %j', (fechaPago, monto, payment) => {
    expect(readRowPayment({ fechaPago, monto })).toStrictEqual({ ok: true, payment });
  });

  it.each([{}, { fechaPago: '', monto: '' }, { fechaPago: '  ', monto: ' ' }])('sin fecha ni monto (%j) → sin cartera, no es error', (row) => {
    expect(readRowPayment(row)).toStrictEqual({ ok: true, payment: null });
  });

  it.each([
    ['monto sin fecha', { monto: '750' }, INVALID_DATE],
    ['fecha sin monto', { fechaPago: '07/12/2026' }, INVALID_AMOUNT],
    ['fecha que no existe', { fechaPago: '31/02/2026', monto: '750' }, INVALID_DATE],
    ['fecha con año primero', { fechaPago: '2026-12-07', monto: '750' }, INVALID_DATE],
    ['monto 0', { fechaPago: '07/12/2026', monto: '0' }, INVALID_AMOUNT],
    ['monto negativo', { fechaPago: '07/12/2026', monto: '-750' }, INVALID_AMOUNT],
    ['monto con letras', { fechaPago: '07/12/2026', monto: 'setecientos' }, INVALID_AMOUNT]
  ])('%s → %j', (_label, row, reason) => {
    expect(readRowPayment(row)).toStrictEqual({ ok: false, reason });
  });

  // Sin fuente escrita, fijado como está hoy: con los dos mal, el motivo es el de la fecha (va primero).
  it('fecha y monto inválidos → el motivo de la fecha', () => {
    expect(readRowPayment({ fechaPago: 'ayer', monto: 'x' })).toStrictEqual({ ok: false, reason: INVALID_DATE });
  });
});

describe('toCreditFields · la fila completa con su pago', () => {
  it('con fecha y monto → los campos del crédito y su pago', () => {
    expect(toCreditFields({ ...CREDIT_ROW, fechaPago: '07/12/2026', monto: '$750.00' })).toStrictEqual({
      // spec-42 (cambio declarado): sin las columnas de avance → progress null.
      ok: true, fields: CREDIT_ROW, payment: { dueDay: '2026-12-07', amount: 750 }, progress: null
    });
  });

  it('pago inválido → la fila completa se rechaza con su motivo', () => {
    expect(toCreditFields({ ...CREDIT_ROW, fechaPago: '31/02/2026', monto: '750' })).toStrictEqual({ ok: false, reason: INVALID_DATE });
  });

  // Sin fuente escrita, fijado como está hoy: las columnas obligatorias y el teléfono se revisan antes que el pago.
  it('le falta una columna obligatoria y el pago es inválido → el motivo de la columna', () => {
    expect(toCreditFields({ ...CREDIT_ROW, clabe: '', fechaPago: 'x', monto: '750' })).toStrictEqual({ ok: false, reason: 'clabe requerida' });
  });
});
