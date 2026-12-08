// Lectura pura de las columnas de pago de una fila del CSV de créditos (spec-18 B1): "Fecha de pago" (día primero,
// dd/mm/aaaa o dd/mm/aa) y "Monto" (con o sin `$`, comas y espacios, mayor que 0). Una fila sin las dos se carga como
// antes, sin cartera; con solo una o con una inválida, se rechaza con su motivo.
import { CREDIT_PAYMENT_REASONS } from "../shared/credit.constants.js";
import type { CreditPaymentCsvRow, CsvPaymentOutcome } from "../types/creditPayment.types.js";
import { parseMexicanDay } from "../utils/fecha.js";
import { parseMonto } from "../utils/money.js";

/**
 * El pago de la fila: `null` si no trae ni fecha ni monto (no es error); el día y el monto si los dos son válidos; si
 * no, el motivo de la primera columna que falla (la fecha antes que el monto).
 */
export function readRowPayment(input: CreditPaymentCsvRow): CsvPaymentOutcome {
  const dateText = (input.fechaPago ?? "").trim();
  const amountText = (input.monto ?? "").trim();
  if (dateText === "" && amountText === "") return { ok: true, payment: null };
  const dueDay = parseMexicanDay({ text: dateText });
  if (!dueDay) return { ok: false, reason: CREDIT_PAYMENT_REASONS.invalidDate };
  const amount = parseMonto(amountText);
  if (amount === null || amount <= 0) return { ok: false, reason: CREDIT_PAYMENT_REASONS.invalidAmount };
  return { ok: true, payment: { dueDay, amount } };
}
