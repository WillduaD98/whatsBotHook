// Schemas Zod de la frontera de la Cartera (spec-18 B1, §17): la consulta de `GET /api/portfolio` (con el filtro de
// comprobantes por revisar, spec-37), el número de crédito de la ruta y los cuerpos de "Pago físico", "Actualizar
// monto", "Recordatorio" y la corrección del teléfono (spec-41). Solo pasan los campos listados (whitelist, §23); el
// actor nunca viene del cuerpo.
import { z } from "zod";
import { PORTFOLIO_TABS } from "../shared/creditPayment.constants.js";
import { CREDIT_PHONE_INPUT_MAX_LENGTH, PORTFOLIO_AMOUNT_MAX, PORTFOLIO_SEARCH_MAX_LENGTH } from "../shared/limits.constants.js";
import { PILOTO_REMINDER_BENEFITS } from "../shared/portfolio.constants.js";

/**
 * Consulta de la Cartera: la pestaña, la búsqueda (recortada, con tope), si se ven solo los clientes con comprobantes
 * por revisar (spec-37: `withProofs=true`; otro valor → 400) y la página cruda (la lee `readPageWindow`).
 */
export const portfolioQuerySchema = z.object({
  tab: z.enum(PORTFOLIO_TABS),
  q: z.string().trim().max(PORTFOLIO_SEARCH_MAX_LENGTH).optional().default(""),
  withProofs: z.literal("true").optional(),
  page: z.unknown().optional(),
  pageSize: z.unknown().optional()
});

/**
 * Parámetro de la ruta: el número de crédito tal como viene. Al leerlo se queda con sus dígitos y debe tener de 4 a 10
 * (`isValidCreditNumber`, la misma regla del bot, spec-21), en `toPortfolioCreditNumber`.
 */
export const portfolioParamsSchema = z.object({
  numeroCredito: z.string()
});

/** Monto de la Cartera: mayor que 0 y con tope. */
const portfolioAmountSchema = z.number().positive().max(PORTFOLIO_AMOUNT_MAX);

/** "Pago físico": el pago que vio el panel (si cambió, 409), el día en que pagó y cuánto. */
export const physicalPaymentBodySchema = z.object({
  dueDay: z.iso.date(),
  paidOn: z.iso.date(),
  amount: portfolioAmountSchema
});

/** "Actualizar monto": el pago que vio el panel y el monto nuevo. */
export const amountUpdateBodySchema = z.object({
  dueDay: z.iso.date(),
  amount: portfolioAmountSchema
});

/**
 * "Recordatorio": el pago que vio el panel (la plantilla la elige el servidor) y, para la del piloto de 2 días antes,
 * uno de los 2 beneficios fijos (spec-27); cualquier otro texto → 400.
 */
export const portfolioReminderBodySchema = z.object({
  dueDay: z.iso.date(),
  benefit: z.enum(PILOTO_REMINDER_BENEFITS).optional()
});

/**
 * Corregir el teléfono (spec-41): el número tal como se escribió, con tope. Se normaliza y se valida como teléfono
 * mexicano con la misma regla del CSV (`parseWaId`) en `toCreditPhoneBody`; cualquier otro campo → 400.
 */
export const creditPhoneBodySchema = z.strictObject({
  waId: z.string().trim().min(1).max(CREDIT_PHONE_INPUT_MAX_LENGTH)
});
