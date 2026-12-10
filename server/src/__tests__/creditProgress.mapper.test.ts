// Número de pago, saldo y liquidado de un crédito (spec-42, puro): las columnas del CSV (mappers/creditPaymentCsv),
// el avance derivado (mappers/creditProgress) y las transiciones de la cartera (mappers/creditPayment). Esperados desde
// el spec ("Qué se agrega", "Bordes del Revisor", puntos 8 y 9, P2–P6, "Revisión del IMPL LISTO", "Precisiones para
// Tests" y la corrección 6):
// - CSV: sin las 3 columnas → sin avance; motivos literales por fila (punto 9 y "Precisiones" 1);
// - realizados = base del CSV + cada pago cerrado CUBIERTO POR PAGOS después de la carga (+1 si se liquidó después);
//   uno cerrado en la misma carga no cuenta (P3); el saldo = el del CSV − cada aplicación después de la carga, también
//   la parcial, nunca negativo; deshacer lo corrige solo (validar → rechazar → validar cuenta una vez);
// - el CSV con menos realizados conserva los del sistema (realizados y saldo) y lo reporta; "Pagos totales" manda;
// - liquidado (P6): cubrir el último pago no abre otro; rechazar el que lo completó lo regresa; el CSV con fecha más
//   nueva lo reabre, con la misma o una anterior sigue liquidado, salvo que suba los totales (corrección 6: se reabre
//   a +7, sin efecto de racha nuevo y con realizados = los del CSV); realizados = totales al cargar → liquidado sin +1.
import { describe, expect, it } from 'vitest';
import { applyCsvRow, applyPayment, removeProofPayment } from '../mappers/creditPayment.mapper.js';
import { readRowProgress, readRowSchedule } from '../mappers/creditPaymentCsv.mapper.js';
import { paymentProgressOf, rebaseProgress } from '../mappers/creditProgress.mapper.js';
import { pendingOf } from '../mappers/creditPaymentAmount.mapper.js';
import type { CreditPaymentState } from '../types/creditPayment.types.js';

const LOADED = new Date('2026-12-01T18:00:00.000Z');
const NOW = new Date('2026-12-08T18:00:00.000Z');
/** El pago que toca: lunes 07/12/2026, $750, sin nada aplicado, con el avance del CSV del 01/12 (6 de 8, saldo $1,500). */
const BASE = { totalPayments: 8, paymentsMade: 6, balance: 1500, loadedAt: LOADED };
const OPEN: CreditPaymentState = {
  scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, amountUpdatedDay: null, appliedTotal: 0,
  applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [],
  progressBase: BASE, settledAt: null
};
const PROOF = { kind: 'PROOF' as const, proofId: 'p1', amount: 750, paidOn: '2026-12-07', onTime: true, by: 'ana', at: NOW };

describe('las columnas del CSV · readRowProgress / readRowSchedule', () => {
  const PAYMENT = { fechaPago: '07/12/2026', monto: '$750.00' };

  it.each([{}, { pagosTotales: '', pagosRealizados: ' ', saldo: '' }])('sin las 3 columnas (%j) → sin avance (no es error)', (cells) => {
    expect(readRowProgress(cells)).toStrictEqual({ ok: true, progress: null });
  });

  it('"8", "5" y saldo "$1,200" → { 8, 5, 1200 }; saldo vacío → null', () => {
    expect(readRowProgress({ pagosTotales: '8', pagosRealizados: '5', saldo: '$1,200' })).toStrictEqual({ ok: true, progress: { totalPayments: 8, paymentsMade: 5, balance: 1200 } });
    expect(readRowProgress({ pagosTotales: '8', pagosRealizados: '5' })).toStrictEqual({ ok: true, progress: { totalPayments: 8, paymentsMade: 5, balance: null } });
  });

  it.each([
    { cells: { pagosTotales: '8', pagosRealizados: '9' }, reason: 'Pagos realizados mayor que Pagos totales' },
    { cells: { pagosTotales: '0', pagosRealizados: '0' }, reason: 'Pagos totales inválido (usa un número entero ≥ 1)' },
    { cells: { pagosTotales: '1.5', pagosRealizados: '1' }, reason: 'Pagos totales inválido (usa un número entero ≥ 1)' },
    { cells: { pagosTotales: '-1', pagosRealizados: '0' }, reason: 'Pagos totales inválido (usa un número entero ≥ 1)' },
    { cells: { pagosTotales: '8', pagosRealizados: 'x' }, reason: 'Pagos realizados inválido (usa un número entero ≥ 0)' },
    { cells: { pagosTotales: '8' }, reason: 'Pagos totales y Pagos realizados van juntos' },
    { cells: { pagosRealizados: '5' }, reason: 'Pagos totales y Pagos realizados van juntos' },
    { cells: { saldo: '$1,200' }, reason: 'Saldo necesita Pagos totales y Pagos realizados' },
    { cells: { pagosTotales: '8', pagosRealizados: '5', saldo: 'abc' }, reason: 'Saldo inválido (usa un monto ≥ 0)' }
  ])('$cells → "$reason"', ({ cells, reason }) => {
    expect(readRowProgress(cells)).toStrictEqual({ ok: false, reason });
  });

  it('avance sin Fecha de pago ni Monto → se rechaza; con ellos, los dos juntos', () => {
    const progress = { pagosTotales: '8', pagosRealizados: '5' };
    expect(readRowSchedule(progress)).toStrictEqual({ ok: false, reason: 'Pagos totales y Pagos realizados necesitan Fecha de pago y Monto' });
    expect(readRowSchedule({ ...PAYMENT, ...progress })).toStrictEqual({
      ok: true, payment: { dueDay: '2026-12-07', amount: 750 }, progress: { totalPayments: 8, paymentsMade: 5, balance: null }
    });
  });
});

describe('paymentProgressOf · el avance derivado', () => {
  it('sin avance cargado → null', () => {
    expect(paymentProgressOf({ state: { ...OPEN, progressBase: null } })).toBeNull();
  });

  it('recién cargado → lo del CSV, 2 restantes', () => {
    expect(paymentProgressOf({ state: OPEN })).toStrictEqual({ totalPayments: 8, paymentsMade: 6, remainingPayments: 2, balance: 1500 });
  });

  it('un parcial baja el saldo pero no cuenta como realizado; el que lo completa, sí (+1)', () => {
    const partial = applyPayment({ state: OPEN, application: { ...PROOF, amount: 300 }, now: NOW });
    expect(paymentProgressOf({ state: partial })).toMatchObject({ paymentsMade: 6, balance: 1200 });
    const covered = applyPayment({ state: partial, application: { ...PROOF, proofId: 'p2', amount: 450 }, now: NOW });
    expect(paymentProgressOf({ state: covered })).toStrictEqual({ totalPayments: 8, paymentsMade: 7, remainingPayments: 1, balance: 750 });
  });

  it('el saldo nunca es negativo', () => {
    const overpaid = applyPayment({ state: { ...OPEN, progressBase: { ...BASE, balance: 100 } }, application: PROOF, now: NOW });
    expect(paymentProgressOf({ state: overpaid })?.balance).toBe(0);
  });

  it('obligatorio: validar → rechazar → validar cuenta una sola vez (realizados y saldo)', () => {
    const validated = applyPayment({ state: OPEN, application: PROOF, now: NOW });
    const rejected = removeProofPayment({ state: validated, proofId: 'p1', now: NOW });
    expect(rejected && paymentProgressOf({ state: rejected })).toMatchObject({ paymentsMade: 6, balance: 1500 });
    const again = applyPayment({ state: rejected ?? OPEN, application: PROOF, now: NOW });
    expect(paymentProgressOf({ state: again })).toMatchObject({ paymentsMade: 7, remainingPayments: 1, balance: 750 });
  });
});

describe('rebaseProgress · el CSV contra el sistema', () => {
  const SEVEN_OF_EIGHT = applyPayment({ state: OPEN, application: PROOF, now: NOW });

  it('el CSV trae menos realizados → se conservan realizados y saldo del sistema, totales del CSV; kept', () => {
    expect(rebaseProgress({ state: SEVEN_OF_EIGHT, progress: { totalPayments: 10, paymentsMade: 6, balance: 9000 }, now: NOW })).toStrictEqual({
      base: { totalPayments: 10, paymentsMade: 7, balance: 750, loadedAt: NOW }, kept: true
    });
  });

  it.each([7, 8])('el CSV trae %i (igual o más) → manda el CSV', (paymentsMade) => {
    expect(rebaseProgress({ state: SEVEN_OF_EIGHT, progress: { totalPayments: 8, paymentsMade, balance: 300 }, now: NOW })).toStrictEqual({
      base: { totalPayments: 8, paymentsMade, balance: 300, loadedAt: NOW }, kept: false
    });
  });
});

describe('liquidado (P6)', () => {
  /** 7 de 8 con el pago que toca abierto: el siguiente es el último. */
  const LAST_OPEN: CreditPaymentState = { ...OPEN, progressBase: { totalPayments: 8, paymentsMade: 7, balance: 750, loadedAt: LOADED } };
  const SETTLED = applyPayment({ state: LAST_OPEN, application: PROOF, now: NOW });

  it('cubrir el último pago → no abre otro: el que toca queda cubierto con settledAt y su efecto de racha; 8 de 8', () => {
    expect(SETTLED).toMatchObject({ dueDay: '2026-12-07', appliedTotal: 750, history: [], settledAt: NOW, streakEffects: [{ change: 'INCREMENT', appliedAt: null }] });
    expect([pendingOf({ cycle: SETTLED }), paymentProgressOf({ state: SETTLED })]).toStrictEqual([0, { totalPayments: 8, paymentsMade: 8, remainingPayments: 0, balance: 0 }]);
  });

  it('sin avance → como siempre: se cierra y se abre el siguiente a +7', () => {
    const plain = applyPayment({ state: { ...OPEN, progressBase: null }, application: PROOF, now: NOW });
    expect([plain.dueDay, plain.settledAt, plain.history.length]).toStrictEqual(['2026-12-14', null, 1]);
  });

  it('rechazar el comprobante que lo completó → deja de estar liquidado, pendiente otra vez, racha deshecha y 7 de 8', () => {
    const rejected = removeProofPayment({ state: SETTLED, proofId: 'p1', now: NOW });
    expect(rejected).toMatchObject({ settledAt: null, appliedTotal: 0 });
    expect(rejected && [pendingOf({ cycle: rejected }), paymentProgressOf({ state: rejected })?.paymentsMade]).toStrictEqual([750, 7]);
    expect((rejected?.streakEffects ?? []).map((effect) => effect.change)).toStrictEqual(['INCREMENT', 'DECREMENT']);
  });

  it('validar → rechazar → validar el último → liquidado otra vez, 8 de 8, sin contar doble', () => {
    const rejected = removeProofPayment({ state: SETTLED, proofId: 'p1', now: NOW }) ?? LAST_OPEN;
    const again = applyPayment({ state: rejected, application: PROOF, now: NOW });
    expect([again.settledAt, paymentProgressOf({ state: again })?.paymentsMade]).toStrictEqual([NOW, 8]);
  });

  const LATER = new Date('2026-12-15T18:00:00.000Z');
  const CSV_PROGRESS = { totalPayments: 8, paymentsMade: 8, balance: 0 };

  it.each([
    { label: 'la misma fecha', dueDay: '2026-12-07' },
    { label: 'una fecha anterior', dueDay: '2026-11-30' }
  ])('el CSV con $label y sin subir los totales → sigue liquidado', ({ dueDay }) => {
    const { next } = applyCsvRow({ state: SETTLED, payment: { dueDay, amount: 750 }, progress: CSV_PROGRESS, now: LATER });
    expect([next?.settledAt, next?.dueDay, next?.history.length]).toStrictEqual([NOW, '2026-12-07', 0]);
  });

  // spec-42, regla (B) escrita por el Arquitecto (corrige P6 "una fecha nueva lo reabre"): con 0 restantes (sin columnas
  // de avance o con realizados = totales), una fecha más nueva NO lo reabre: sigue liquidado tal cual (mismo settledAt,
  // mismo historial, sin pago nuevo y 8 realizados, no 9). Solo se reabre si le quedan pagos (corrección 6, abajo).
  it.each([
    { label: 'sin columnas de avance', progress: null },
    { label: 'con sus columnas 8 de 8', progress: CSV_PROGRESS }
  ])('el CSV con una fecha más nueva y 0 restantes ($label) → sigue liquidado tal cual', ({ progress }) => {
    const { next } = applyCsvRow({ state: SETTLED, payment: { dueDay: '2026-12-21', amount: 800 }, progress, now: LATER });
    const kept = next ?? SETTLED;
    expect([kept.settledAt, kept.dueDay, kept.history]).toStrictEqual([NOW, '2026-12-07', []]);
    expect(paymentProgressOf({ state: kept })).toMatchObject({ totalPayments: 8, paymentsMade: 8, remainingPayments: 0 });
  });

  it('corrección 6: el CSV sube los totales (8 → 10) con la misma fecha → se reabre a +7; 8 realizados (los del CSV), 2 restantes; sin racha nueva', () => {
    const { next } = applyCsvRow({ state: SETTLED, payment: { dueDay: '2026-12-07', amount: 750 }, progress: { totalPayments: 10, paymentsMade: 8, balance: 1500 }, now: LATER });
    expect(next).toMatchObject({ scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750, settledAt: null, history: [{ dueDay: '2026-12-07', closedBy: 'PAYMENT', closedAt: NOW }] });
    expect(next && paymentProgressOf({ state: next })).toStrictEqual({ totalPayments: 10, paymentsMade: 8, remainingPayments: 2, balance: 1500 });
    expect(next?.history[0]?.streakEffects).toStrictEqual(SETTLED.streakEffects);
    expect(next?.streakEffects).toStrictEqual([]);
  });

  it('corrección 6 con menos realizados en el CSV (7 de 10) → se conservan los del sistema (8), 2 restantes; keptProgress', () => {
    const { next, note } = applyCsvRow({ state: SETTLED, payment: { dueDay: '2026-12-07', amount: 750 }, progress: { totalPayments: 10, paymentsMade: 7, balance: 1500 }, now: LATER });
    expect(note).toStrictEqual({ keptCoveredPayment: false, keptProgress: true });
    expect(next && paymentProgressOf({ state: next })).toMatchObject({ totalPayments: 10, paymentsMade: 8, remainingPayments: 2 });
  });

  it('regla (B): el CSV sube los totales (8 → 10) con una fecha más nueva → el cubierto al historial (PAYMENT, settledAt) y el del CSV abierto', () => {
    const { next } = applyCsvRow({ state: SETTLED, payment: { dueDay: '2026-12-21', amount: 800 }, progress: { totalPayments: 10, paymentsMade: 8, balance: 1500 }, now: LATER });
    expect(next).toMatchObject({ dueDay: '2026-12-21', originalAmount: 800, settledAt: null, history: [{ dueDay: '2026-12-07', closedBy: 'PAYMENT', closedAt: NOW }] });
    expect(next && paymentProgressOf({ state: next })).toMatchObject({ paymentsMade: 8, remainingPayments: 2 });
  });

  it('un crédito NO liquidado con un CSV 8 de 8 → queda liquidado al cargarlo (decisión 1)', () => {
    const { next } = applyCsvRow({ state: OPEN, payment: { dueDay: '2026-12-07', amount: 750 }, progress: CSV_PROGRESS, now: LATER });
    expect([next?.settledAt, next && paymentProgressOf({ state: next })?.remainingPayments]).toStrictEqual([LATER, 0]);
  });

  it('un CSV con realizados = totales → liquidado al cargar, sin +1 (8 de 8) y sin aplicaciones', () => {
    const { next } = applyCsvRow({ state: null, payment: { dueDay: '2026-12-07', amount: 750 }, progress: CSV_PROGRESS, now: NOW });
    expect(next).toMatchObject({ settledAt: NOW, applications: [], appliedTotal: 0 });
    expect(next && paymentProgressOf({ state: next })).toMatchObject({ paymentsMade: 8, remainingPayments: 0 });
  });
});
