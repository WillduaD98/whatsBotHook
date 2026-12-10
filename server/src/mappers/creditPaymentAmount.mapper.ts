// Montos de un pago de la cartera (spec-18 B1), sin BD: lo que toca pagar y lo que falta para cubrirlo. Viven aparte de
// las transiciones (creditPayment.mapper) para que el avance del crédito (creditProgress.mapper, spec-42) los use sin
// un ciclo de imports.
import type { CreditAmountDueInput, CreditPendingInput } from "../types/creditPayment.types.js";
import { round2 } from "../utils/money.js";

/** Lo que toca pagar: el monto actualizado si alguien lo cambió, si no el original. */
export function amountDueOf(input: CreditAmountDueInput): number {
  return input.cycle.currentAmount ?? input.cycle.originalAmount;
}

/** Lo que falta para cubrir el pago (nunca negativo). */
export function pendingOf(input: CreditPendingInput): number {
  return Math.max(0, round2(amountDueOf(input) - input.cycle.appliedTotal));
}
