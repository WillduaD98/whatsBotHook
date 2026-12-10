// Schema Zod de las columnas de avance de una fila del CSV de créditos (spec-42, §17): "Pagos totales" (entero ≥ 1),
// "Pagos realizados" (entero ≥ 0, no mayor que los totales; van juntos) y "Saldo" (opcional; un monto ≥ 0 con el
// formato del Monto). Cada error lleva su motivo del reporte (`CREDIT_PROGRESS_REASONS`); el primero es el que se
// reporta. Las celdas llegan ya recortadas; una fila sin el par ("Saldo" solo o nada) no pasa por aquí.
import { z } from "zod";
import { CREDIT_PROGRESS_REASONS } from "../shared/credit.constants.js";
import { CREDIT_TOTAL_PAYMENTS_MIN } from "../shared/limits.constants.js";
import { parseMonto } from "../utils/money.js";
import { isUnsignedInteger } from "../utils/textPatterns.js";

/** "Pagos totales": obligatoria si viene "Pagos realizados"; un entero ≥ `CREDIT_TOTAL_PAYMENTS_MIN`. */
const totalPaymentsCellSchema = z
  .string()
  .min(1, { error: CREDIT_PROGRESS_REASONS.pairMissing })
  .refine((text) => isUnsignedInteger({ text }) && Number(text) >= CREDIT_TOTAL_PAYMENTS_MIN, { error: CREDIT_PROGRESS_REASONS.totalInvalid })
  .transform(Number);

/** "Pagos realizados": obligatoria si viene "Pagos totales"; un entero ≥ 0. */
const paymentsMadeCellSchema = z
  .string()
  .min(1, { error: CREDIT_PROGRESS_REASONS.pairMissing })
  .refine((text) => isUnsignedInteger({ text }), { error: CREDIT_PROGRESS_REASONS.madeInvalid })
  .transform(Number);

/** "Saldo": vacío = sin saldo (`null`); si trae, un monto ≥ 0 con el formato del Monto (`parseMonto`). */
const balanceCellSchema = z
  .string()
  .refine((text) => text === "" || parseMonto(text) !== null, { error: CREDIT_PROGRESS_REASONS.balanceInvalid })
  .transform((text) => (text === "" ? null : parseMonto(text)));

/** Las tres celdas de avance de una fila → el avance (`CsvPaymentProgress`), con realizados ≤ totales. */
export const creditProgressCsvSchema = z
  .object({
    pagosTotales: totalPaymentsCellSchema,
    pagosRealizados: paymentsMadeCellSchema,
    saldo: balanceCellSchema
  })
  .refine((cells) => cells.pagosRealizados <= cells.pagosTotales, { error: CREDIT_PROGRESS_REASONS.madeOverTotal })
  .transform((cells) => ({ totalPayments: cells.pagosTotales, paymentsMade: cells.pagosRealizados, balance: cells.saldo }));
