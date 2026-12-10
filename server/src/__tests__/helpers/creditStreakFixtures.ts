// Datos de los tests de la racha automática (spec-33): un pago abierto en un día dado y un pago físico capturado.
// Datos ficticios; solo arma datos, sin código de la app.
import type { CreditPaymentApplication, CreditPaymentState } from '../../types/creditPayment.types.js';
import type { OpenOnInput, PaidPhysicallyInput } from './creditPaymentTest.types.js';

/** El pago que toca ese día: $750, sin nada aplicado ni efectos en la racha (como lo abre la app). */
export function openOn(input: OpenOnInput): CreditPaymentState {
  return {
    scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 750, currentAmount: null, amountUpdatedDay: null,
    appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [],
    // spec-42: sin avance cargado ni liquidado (como lo abre la app).
    progressBase: null, settledAt: null
  };
}

/** Un pago físico capturado por "ana": el día que pagó el cliente decide si va tarde. */
export function paidPhysically(input: PaidPhysicallyInput): CreditPaymentApplication {
  return { kind: 'PHYSICAL', proofId: null, amount: input.amount, paidOn: input.paidOn, onTime: input.onTime, by: 'ana', at: input.at };
}
