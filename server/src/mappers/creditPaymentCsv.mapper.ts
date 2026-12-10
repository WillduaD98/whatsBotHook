// Lectura pura de las columnas de pago de una fila del CSV de créditos (spec-18 B1): "Fecha de pago" (día primero,
// dd/mm/aaaa o dd/mm/aa) y "Monto" (con o sin `$`, comas y espacios, mayor que 0). Una fila sin las dos se carga como
// antes, sin cartera; con solo una o con una inválida, se rechaza con su motivo. También las de avance (spec-42):
// "Pagos totales", "Pagos realizados" y "Saldo", con Zod (`creditProgressCsvSchema`).
import { creditProgressCsvSchema } from "../schemas/creditProgressCsv.schema.js";
import { CREDIT_PAYMENT_REASONS, CREDIT_PROGRESS_REASONS } from "../shared/credit.constants.js";
import type { CreditPaymentCsvRow, CsvPaymentOutcome, CsvScheduleOutcome } from "../types/creditPayment.types.js";
import type { CsvProgressOutcome } from "../types/creditProgress.types.js";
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

/**
 * El avance de la fila (spec-42): `null` si no trae ninguna de las tres columnas (no es error: el crédito no muestra
 * "Pago X de Y" ni entra a Renovaciones); "Saldo" sin el par se rechaza con su motivo; el avance si es válido; si no,
 * el motivo del primer error del schema.
 */
export function readRowProgress(input: CreditPaymentCsvRow): CsvProgressOutcome {
  const cells = {
    pagosTotales: (input.pagosTotales ?? "").trim(),
    pagosRealizados: (input.pagosRealizados ?? "").trim(),
    saldo: (input.saldo ?? "").trim()
  };
  if (cells.pagosTotales === "" && cells.pagosRealizados === "") {
    return cells.saldo === "" ? { ok: true, progress: null } : { ok: false, reason: CREDIT_PROGRESS_REASONS.balanceAlone };
  }
  const parsed = creditProgressCsvSchema.safeParse(cells);
  if (parsed.success) return { ok: true, progress: parsed.data };
  return { ok: false, reason: parsed.error.issues[0]?.message ?? CREDIT_PROGRESS_REASONS.pairMissing };
}

/**
 * El pago y el avance de la fila juntos: el avance sin fecha y monto no tiene dónde guardarse (spec-42, P1: se
 * rechaza). Primero el motivo del pago, luego el del avance.
 */
export function readRowSchedule(input: CreditPaymentCsvRow): CsvScheduleOutcome {
  const payment = readRowPayment(input);
  if (!payment.ok) return payment;
  const progress = readRowProgress(input);
  if (!progress.ok) return progress;
  if (progress.progress && !payment.payment) return { ok: false, reason: CREDIT_PROGRESS_REASONS.paymentMissing };
  return { ok: true, payment: payment.payment, progress: progress.progress };
}
