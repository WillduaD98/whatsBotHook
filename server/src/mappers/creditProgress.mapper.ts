// Avance de un crédito (spec-42), sin BD: en qué pago va, cuántos le faltan y su saldo. La base es lo que trajo el CSV
// ("Pagos totales", "Pagos realizados", "Saldo") y lo de después se DERIVA de la cartera (P2): +1 por cada pago cerrado
// cubierto por pagos después de la carga (y el último, si se liquidó), y al saldo se le resta cada pago aplicado
// después de la carga. Deshacer un comprobante quita su pago y su cobertura, así que el avance se corrige solo y
// validar → rechazar → validar nunca cuenta doble. También: si el CSV trae menos pagos de los que ya lleva el sistema,
// se conserva lo del sistema (borde 3), cuándo un crédito queda liquidado (P6) y cuándo le toca el gancho de
// renovación (spec-55 E2).
import type {
  ClosedProgressInput,
  CreditPaymentState,
  CreditPaymentStateInput,
  CreditPaymentStateOnlyInput,
  ProgressBalanceInput,
  ProgressRebase,
  ProgressRebaseInput
} from "../types/creditPayment.types.js";
import type { CreditPaymentProgress } from "../types/creditProgress.types.js";
import { round2 } from "../utils/money.js";
import { pendingOf } from "./creditPaymentAmount.mapper.js";

/**
 * Un pago cerrado cuenta como realizado si lo cerraron pagos, sigue cubierto (deshacer un comprobante lo descuenta) y
 * se cerró después de la carga del CSV. Uno cerrado en la misma carga no cuenta: el CSV ya trae su número (P3).
 */
function countsAfterLoad(input: ClosedProgressInput): boolean {
  const { closed, base } = input;
  return closed.closedBy === "PAYMENT" && pendingOf({ cycle: closed }) === 0 && closed.closedAt.getTime() > base.loadedAt.getTime();
}

/** El saldo: el del CSV menos cada pago aplicado después de la carga (nunca negativo); `null` si el CSV no lo trajo. */
function balanceAfterLoad(input: ProgressBalanceInput): number | null {
  const { state, base } = input;
  if (base.balance === null) return null;
  const applications = [state, ...state.history].flatMap((cycle) => cycle.applications);
  const paid = applications.filter((application) => application.at.getTime() > base.loadedAt.getTime());
  return Math.max(0, round2(base.balance - paid.reduce((total, application) => total + application.amount, 0)));
}

/**
 * El avance del crédito hoy: los pagos realizados del CSV más los cubiertos después de la carga (más el último, si se
 * liquidó después), los que faltan y el saldo. `null` si el crédito no tiene avance (CSV sin esas columnas).
 */
export function paymentProgressOf(input: CreditPaymentStateOnlyInput): CreditPaymentProgress | null {
  const { state } = input;
  const base = state.progressBase;
  if (!base) return null;
  const closedAfter = state.history.filter((closed) => countsAfterLoad({ closed, base })).length;
  const settledAfter = state.settledAt && state.settledAt.getTime() > base.loadedAt.getTime() ? 1 : 0;
  const paymentsMade = base.paymentsMade + closedAfter + settledAfter;
  return {
    totalPayments: base.totalPayments,
    paymentsMade,
    remainingPayments: Math.max(0, base.totalPayments - paymentsMade),
    balance: balanceAfterLoad({ state, base })
  };
}

/**
 * El pago que toca es el último del crédito (P6): con el avance conocido, cubrirlo deja 0 restantes. Sin avance no se
 * sabe, y el crédito sigue como siempre (+7).
 */
export function isLastPayment(input: CreditPaymentStateOnlyInput): boolean {
  const progress = paymentProgressOf(input);
  return progress !== null && progress.remainingPayments <= 1;
}

/**
 * Toca el gancho de renovación (spec-55 E2): crédito sin liquidar, con avance y pagos por hacer, y le falta 1 pago o
 * su saldo ya cabe en una cuota (la programada del pago vigente, `originalAmount`). Sin avance, con 0 restantes o
 * liquidado, no. Es otra regla que la pestaña "Renovaciones" (2 o menos, 0 incluido).
 */
export function isRenewalHookDue(input: CreditPaymentStateOnlyInput): boolean {
  const { state } = input;
  const progress = paymentProgressOf(input);
  if (state.settledAt || !progress || progress.remainingPayments <= 0) return false;
  if (progress.remainingPayments === 1) return true;
  return progress.balance !== null && progress.balance <= state.originalAmount;
}

/**
 * La base del avance tras el CSV: si el archivo trae menos pagos realizados de los que ya lleva el sistema, se
 * conservan los realizados y el saldo del sistema (se mueven juntos, borde 3) y se reporta; si no, el CSV manda.
 * "Pagos totales" manda siempre (P5: una reestructura de 8 a 10). La base nueva cuenta desde ahora.
 */
export function rebaseProgress(input: ProgressRebaseInput): ProgressRebase {
  const { state, progress, now } = input;
  const current = state ? paymentProgressOf({ state }) : null;
  if (current && progress.paymentsMade < current.paymentsMade) {
    const base = { totalPayments: progress.totalPayments, paymentsMade: current.paymentsMade, balance: current.balance, loadedAt: now };
    return { base, kept: true };
  }
  return { base: { ...progress, loadedAt: now }, kept: false };
}

/**
 * Tras el CSV, un crédito al que ya no le faltan pagos queda liquidado (P6): no tiene pago por cobrar, así que sale de
 * vence hoy / atrasados / al corriente y solo queda en Renovaciones. Si ya estaba liquidado o le faltan pagos, igual.
 */
export function settleIfPaidOff(input: CreditPaymentStateInput): CreditPaymentState {
  const { state, now } = input;
  if (state.settledAt || paymentProgressOf({ state })?.remainingPayments !== 0) return state;
  return { ...state, settledAt: now };
}
