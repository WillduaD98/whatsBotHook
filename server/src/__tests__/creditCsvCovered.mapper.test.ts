// ¿La fecha del CSV es la de un pago ya cubierto? (spec-41 Parte B, mappers/creditPayment.mapper.ts, puro). Esperados
// desde el spec ("Decisiones con el inventario de Tests" 1 y 2 y los ajustes del inventario del Implementador): una
// fecha ANTERIOR al pago abierto se conserva solo si el historial tiene un pago cerrado POR PAGOS con fecha igual o
// posterior a la del CSV (≥, por el festivo que corre el día); si el abierto vino de otro CSV o no hay historial, manda
// el CSV; la misma fecha sigue la regla de spec-18 y una más nueva manda.
import { describe, expect, it } from 'vitest';
import { isCoveredCsvPayment } from '../mappers/creditPayment.mapper.js';
import type { ClosedCreditPayment } from '../types/creditPayment.types.js';
import type { ClosedOnInput, OpenOnDec14Input } from './helpers/creditPaymentTest.types.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const EMPTY = {
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [],
  progressBase: null, settledAt: null // spec-42
};
/** Un pago ya cerrado (por pagos o por el CSV) de ese día. */
function closedOn(input: ClosedOnInput): ClosedCreditPayment {
  return { dueDay: input.dueDay, originalAmount: 750, currentAmount: null, appliedTotal: input.closedBy === 'PAYMENT' ? 750 : 0, applications: [], amountChanges: [], closedAt: AT, closedBy: input.closedBy, streakEffects: [] };
}
/** El pago que toca el 14/12/2026 con ese historial. */
function openOnDec14(input: OpenOnDec14Input) {
  return { ...EMPTY, scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750, history: input.history };
}

describe('isCoveredCsvPayment', () => {
  it.each([
    { label: 'anterior, con su pago cerrado por pagos', history: [closedOn({ dueDay: '2026-12-07', closedBy: 'PAYMENT' })], csv: '2026-12-07', expected: true },
    { label: 'anterior, con un pago cubierto posterior a ella', history: [closedOn({ dueDay: '2026-12-07', closedBy: 'PAYMENT' })], csv: '2026-11-30', expected: true },
    { label: 'festivo: el cubierto se corrió al martes y el CSV trae el lunes', history: [closedOn({ dueDay: '2026-11-17', closedBy: 'PAYMENT' })], csv: '2026-11-16', expected: true },
    { label: 'anterior, pero el abierto vino de otro CSV', history: [closedOn({ dueDay: '2026-12-07', closedBy: 'CSV' })], csv: '2026-12-07', expected: false },
    { label: 'anterior, el cubierto es más viejo que el CSV', history: [closedOn({ dueDay: '2026-11-30', closedBy: 'PAYMENT' })], csv: '2026-12-07', expected: false },
    { label: 'anterior, sin historial', history: [], csv: '2026-12-07', expected: false },
    { label: 'la misma fecha que el abierto (regla de spec-18)', history: [closedOn({ dueDay: '2026-12-07', closedBy: 'PAYMENT' })], csv: '2026-12-14', expected: false },
    { label: 'más nueva que el abierto (manda)', history: [closedOn({ dueDay: '2026-12-07', closedBy: 'PAYMENT' })], csv: '2026-12-21', expected: false }
  ])('$label → $expected', ({ history, csv, expected }) => {
    expect(isCoveredCsvPayment({ state: openOnDec14({ history }), payment: { dueDay: csv, amount: 800 } })).toBe(expected);
  });
});
