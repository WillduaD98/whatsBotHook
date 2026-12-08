// La pantalla Cartera (spec-18 B1): leer la pestaña con sus conteos (una sola consulta), el renglón de un crédito tras
// una acción, y las acciones "Pago físico", "Actualizar monto" y "Recordatorio" (este con la plantilla que elige el
// servidor por los días de atraso, mandada con `sendPaymentReminder`). Sin req/res: lo llama portfolio.controller.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { reminderKindFor, toPortfolioPage, toReminderFields } from "../mappers/portfolio.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import type { CreditLean } from "../types/credit.types.js";
import type { AmountDueChangeInput, CreditPaymentLean, PhysicalPaymentInput } from "../types/creditPayment.types.js";
import type {
  CreditPaymentOutcomeInput,
  PortfolioFacetLean,
  PortfolioPageLean,
  PortfolioReadInput,
  PortfolioReminderInput,
  PortfolioRowLean,
  PortfolioRowReadInput
} from "../types/portfolio.types.js";
import { daysBetween, todayInMexico } from "../utils/fecha.js";
import { changeAmountDue, registerPhysicalPayment } from "./creditPayment.service.js";
import { sendPaymentReminder } from "./paymentReminder.service.js";
import { buildPortfolioPipeline, buildPortfolioRowStages } from "./portfolioPipeline.js";

/** La pestaña pedida (página y total con la búsqueda), los conteos de las 3 y lo pendiente de los atrasados. */
export async function readPortfolioPage(input: PortfolioReadInput): Promise<PortfolioPageLean> {
  const [facet] = await CreditPayment.aggregate<PortfolioFacetLean>(buildPortfolioPipeline(input));
  return toPortfolioPage({ facet });
}

/** El renglón de un crédito (con su crédito activo); si no tiene cartera o no está activo → 404. */
export async function readPortfolioRow(input: PortfolioRowReadInput): Promise<PortfolioRowLean> {
  const [row] = await CreditPayment.aggregate<PortfolioRowLean>([
    { $match: { numeroCredito: input.numeroCredito } },
    ...buildPortfolioRowStages(input)
  ]);
  if (!row) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  return row;
}

/** El desenlace de una escritura de la Cartera como error de dominio si no se guardó (404 sin cartera, 409 cambió). */
function requireSaved(input: CreditPaymentOutcomeInput): void {
  const { outcome } = input;
  if (outcome.kind === "NOT_FOUND") throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  if (outcome.kind === "DUE_DAY_CHANGED") throw new PortfolioError({ portfolioCode: "PAGO_YA_CAMBIO" });
}

/** "Pago físico" sobre el pago que vio el panel (404 sin cartera, 409 si el pago ya cambió). */
export async function recordPhysicalPayment(input: PhysicalPaymentInput): Promise<void> {
  requireSaved({ outcome: await registerPhysicalPayment(input) });
}

/** "Actualizar monto" sobre el pago que vio el panel (404 sin cartera, 409 si el pago ya cambió). */
export async function recordAmountChange(input: AmountDueChangeInput): Promise<void> {
  requireSaved({ outcome: await changeAmountDue(input) });
}

/**
 * "Recordatorio" (spec-18): con el pago que vio el panel (409 si ya cambió) y su crédito activo (404 si no hay; 409 si
 * no tiene teléfono), elige la plantilla por los días de atraso y la manda con sus datos (nombre, fecha, monto que
 * toca, CLABE, referencia), guardándola en el historial del chat. Un pago al corriente lleva la plantilla `antes`. Una
 * falla de Meta sube (§9).
 */
export async function sendPortfolioReminder(input: PortfolioReminderInput): Promise<void> {
  const [payment, credit] = await Promise.all([
    CreditPayment.findOne({ numeroCredito: input.numeroCredito }).lean<CreditPaymentLean>(),
    Credit.findOne({ numeroCredito: input.numeroCredito, activo: true }).lean<CreditLean>()
  ]);
  if (!payment || !credit) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  if (payment.dueDay !== input.dueDay) throw new PortfolioError({ portfolioCode: "PAGO_YA_CAMBIO" });
  if (!credit.waId) throw new PortfolioError({ portfolioCode: "SIN_TELEFONO" });
  const kind = reminderKindFor({ lateDays: daysBetween({ from: payment.dueDay, to: todayInMexico({ now: new Date() }) }) });
  await sendPaymentReminder({ waId: credit.waId, kind, fields: toReminderFields({ credit, payment }) });
}
