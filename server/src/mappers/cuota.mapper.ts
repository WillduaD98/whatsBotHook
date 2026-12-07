// Cálculo puro de la cuota semanal estimada que el bot le muestra al cliente (renovación y prospectos; sin BD).
import type { WeeklyPaymentInput } from "../types/renovacion.types.js";
import { round2 } from "../utils/money.js";

/**
 * Cuota semanal estimada con el método flat/add-on: el interés se cobra sobre el monto original todas las semanas (no
 * sobre saldo decreciente). Ej. $5,000 a 8 semanas al 2.5%: (5,000 + 5,000·0.025·8) / 8 = $750. Es estimada: un
 * asesor confirma.
 */
export function calculateWeeklyPayment(input: WeeklyPaymentInput): number {
  const { amount, termWeeks, weeklyRate } = input;
  const interest = amount * weeklyRate * termWeeks;
  return round2((amount + interest) / termWeeks);
}
