// Un CSV que no regresa pagos ya cubiertos (spec-41 Parte B) y el resultado UNCHANGED, sobre la BD falsa por modelo
// de la cartera (helpers/creditPaymentStore.ts, proyecto "cartera"). Esperados desde el spec (Parte B 1–4,
// "Decisiones con el inventario de Tests" y los ajustes del inventario del Implementador):
// - la fecha de un pago ya cubierto → se conservan la fecha y el pago actuales (el monto del CSV también se ignora), no
//   se escribe y el reporte cuenta 1 en keptCoveredPayments;
// - una fecha más nueva manda; la misma fecha sigue spec-18 (y no cuenta como conservada); sin historial manda el CSV;
// - UNCHANGED es la regla de cualquier mutate que no cambia nada, y los llamadores lo tratan como antes: un comprobante
//   que vuelve a validarse cuenta como aplicado (no "sin crédito ligado").
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as store from './helpers/creditPaymentStore.js';
import { applyProofReviewSafely, writeCsvPayments } from '../services/creditPayment.service.js';
import { loggedInfoLines } from './helpers/loggedLines.js';

const { creditPaymentDb: db, givenCreditPayment, storedPayment } = store;
const NUMERO = '000123';
const NOW = new Date('2026-12-10T18:00:00.000Z');
const PAID = { kind: 'PHYSICAL' as const, proofId: null, amount: 750, paidOn: '2026-12-07', onTime: true, by: 'ana', at: new Date('2026-12-07T18:00:00.000Z') };
/** El 07/12 ya se pagó completo (cerrado por pagos) y el que toca es el del 14/12, como lo deja la app. */
const ADVANCED_BY_PAYMENT = {
  scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750, currentAmount: null, amountUpdatedDay: null,
  appliedTotal: 0, applications: [], amountChanges: [], shortfall: null, streakEffects: [], progressBase: null, settledAt: null,
  history: [{
    dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, appliedTotal: 750, applications: [PAID], amountChanges: [],
    closedAt: new Date('2026-12-07T18:00:00.000Z'), closedBy: 'PAYMENT' as const, streakEffects: []
  }]
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('writeCsvPayments · un CSV con la fecha de un pago ya cubierto', () => {
  it('se conservan la fecha y el pago actuales (aunque traiga otro monto); no escribe; keptCoveredPayments 1', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-07', amount: 900, progress: null }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 1, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-14', originalAmount: 750, revision: 0, history: [{ dueDay: '2026-12-07', closedBy: 'PAYMENT' }] });
    expect([db.findOneAndUpdate.mock.calls, db.create.mock.calls]).toStrictEqual([[], []]);
  });

  it('una fecha más nueva → manda (el abierto pasa al historial por el CSV); keptCoveredPayments 0', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-21', amount: 900, progress: null }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-21', originalAmount: 900 });
  });

  it('la misma fecha que el abierto → regla de spec-18 (pisa el monto) y no cuenta como conservada', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-14', amount: 900, progress: null }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-14', originalAmount: 900 });
  });

  it('el mismo CSV otra vez (la misma fecha y el mismo monto) → el pago queda igual y no cuenta como conservada', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-14', amount: 750, progress: null }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-14', originalAmount: 750, appliedTotal: 0, history: [{ dueDay: '2026-12-07' }] });
  });

  it('anterior sin un pago cubierto (el abierto vino de otro CSV) → manda el CSV', async () => {
    const fromCsv = { ...ADVANCED_BY_PAYMENT, history: [{ ...ADVANCED_BY_PAYMENT.history[0], appliedTotal: 0, applications: [], closedBy: 'CSV' as const }] };
    givenCreditPayment({ numeroCredito: NUMERO, state: fromCsv });
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-07', amount: 900, progress: null }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-07', originalAmount: 900 });
  });

  it('dos créditos cubiertos y uno nuevo → el reporte cuenta 2', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    givenCreditPayment({ numeroCredito: '000456', state: ADVANCED_BY_PAYMENT });
    const result = await writeCsvPayments({
      payments: [
        { numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-07', amount: 750, progress: null },
        { numeroCredito: '000456', fila: 3, dueDay: '2026-11-30', amount: 750, progress: null },
        { numeroCredito: '000789', fila: 4, dueDay: '2026-12-07', amount: 750, progress: null }
      ]
    });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 2, keptProgress: 0 });
  });
});

describe('UNCHANGED · los llamadores lo tratan como antes', () => {
  it('un comprobante validado otra vez (nada que cambiar) cuenta como aplicado: sin "sin crédito ligado"', async () => {
    const proof = { _id: new Types.ObjectId(), waId: '525512345678', numeroCredito: NUMERO, createdAt: new Date('2026-12-14T16:00:00.000Z'), status: 'pendiente' };
    const review = { proof, phoneCreditNumber: null, translations: new Map(), validatedAmount: 300, username: 'ana', now: NOW };
    givenCreditPayment({ numeroCredito: NUMERO, state: ADVANCED_BY_PAYMENT });
    await applyProofReviewSafely(review);
    vi.mocked(process.stdout.write).mockClear();
    await applyProofReviewSafely({ ...review, proof: { ...proof, status: 'validado' } });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ appliedTotal: 300 });
    expect(loggedInfoLines()).toStrictEqual([]);
  });
});

// spec-42 (Bordes 3 y punto 8): el CSV con menos pagos realizados de los que ya lleva el sistema conserva los del
// sistema y la carga lo cuenta en keptProgress; el avance derivado se guarda con el pago.
describe('writeCsvPayments · el avance del CSV (spec-42)', () => {
  const LOADED = new Date('2026-12-01T18:00:00.000Z');
  const WITH_PROGRESS = { ...ADVANCED_BY_PAYMENT, progressBase: { totalPayments: 8, paymentsMade: 6, balance: 1500, loadedAt: LOADED } };

  it('el CSV trae menos realizados → keptProgress 1 y se guarda el avance del sistema', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: WITH_PROGRESS });
    const progress = { totalPayments: 8, paymentsMade: 4, balance: 3000 };
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-14', amount: 750, progress }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 1 });
    // El sistema lleva 7: los 6 del CSV del 01/12 + el 07/12 cubierto por pagos después de esa carga; saldo 1500 − 750.
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ progress: { totalPayments: 8, paymentsMade: 7, remainingPayments: 1, balance: 750 } });
  });

  it('el CSV trae igual o más → manda; keptProgress 0', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: WITH_PROGRESS });
    const progress = { totalPayments: 8, paymentsMade: 7, balance: 750 };
    const result = await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-14', amount: 750, progress }] });
    expect(result).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ progress: { paymentsMade: 7, remainingPayments: 1, balance: 750 } });
  });
});
