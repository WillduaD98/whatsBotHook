// La pantalla Cartera (spec-18 B1): leer la pestaña con sus conteos (una sola consulta) y sus comprobantes por revisar
// (spec-37, en proofLink.service), el renglón de un crédito tras una acción, si un teléfono tiene pagos atrasados
// (detección de morosos, spec-35), y las acciones "Pago físico", "Actualizar monto" y "Recordatorio" (este con la
// plantilla que elige el servidor por los días de atraso, mandada con `sendPaymentReminder`). Sin req/res: lo llama
// portfolio.controller.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { amountDueOf } from "../mappers/creditPayment.mapper.js";
import { portfolioReminderPlanFor, toPortfolioPage, toReminderFields } from "../mappers/portfolio.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import type { CreditLean } from "../types/credit.types.js";
import type { AmountDueChangeInput, CreditPaymentLean, PhysicalPaymentInput } from "../types/creditPayment.types.js";
import { PORTFOLIO_LATE_TAB } from "../shared/creditPayment.constants.js";
import { PILOTO_REMINDER_BENEFIT_TEMPLATE } from "../shared/portfolio.constants.js";
import type {
  CreditPaymentOutcomeInput,
  GenericReminderSendInput,
  LatePaymentLookupInput,
  PilotoReminderSendInput,
  PortfolioFacetLean,
  PortfolioPageLean,
  PortfolioReadInput,
  PortfolioReminderInput,
  PortfolioRowLean,
  PortfolioRowReadInput,
  PortfolioRowWithProofs
} from "../types/portfolio.types.js";
import { daysBetween, formatSpanishDay, todayInMexico } from "../utils/fecha.js";
import { waIdVariants } from "../utils/normalize.js";
import { findClienteCreditoByWaId } from "./clienteCredito.service.js";
import { changeAmountDue, registerPhysicalPayment } from "./creditPayment.service.js";
import { sendPaymentReminder } from "./paymentReminder.service.js";
import { sendPilotoTemplateWithClient } from "./pilotoTemplates.service.js";
import { buildPortfolioPipeline, buildPortfolioRowStages } from "./portfolioPipeline.js";
import { readPendingProofCounts } from "./proofLink.service.js";

/**
 * La pestaña pedida (página y total con la búsqueda), los conteos de las 3, lo pendiente de los atrasados y los
 * comprobantes por revisar (spec-37). Con `withProofs`, la página solo trae los créditos que tienen alguno.
 */
export async function readPortfolioPage(input: PortfolioReadInput): Promise<PortfolioPageLean> {
  const proofCounts = await readPendingProofCounts();
  const onlyCredits = input.withProofs ? [...proofCounts.byCredit.keys()] : null;
  const [facet] = await CreditPayment.aggregate<PortfolioFacetLean>(buildPortfolioPipeline({ ...input, onlyCredits }));
  return toPortfolioPage({ facet, proofCounts });
}

/**
 * El renglón de un crédito (con su crédito activo) y sus comprobantes por revisar (spec-37); si no tiene cartera o no
 * está activo → 404.
 */
export async function readPortfolioRow(input: PortfolioRowReadInput): Promise<PortfolioRowWithProofs> {
  const [[row], proofCounts] = await Promise.all([
    CreditPayment.aggregate<PortfolioRowLean>([{ $match: { numeroCredito: input.numeroCredito } }, ...buildPortfolioRowStages(input)]),
    readPendingProofCounts()
  ]);
  if (!row) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  return { row, pendingProofs: proofCounts.byCredit.get(row.numeroCredito) ?? 0 };
}

/**
 * Tiene algún pago en la pestaña "Atrasados" de la Cartera (spec-35, detección de morosos): con la misma regla de la
 * pestaña (`buildPortfolioRowStages`, sin copiarla), solo sobre los créditos activos ligados a ese teléfono (en
 * cualquier formato). Sin crédito activo → `false` sin leer la cartera.
 */
export async function hasLatePayment(input: LatePaymentLookupInput): Promise<boolean> {
  const creditNumbers = await Credit.distinct("numeroCredito", { waId: { $in: waIdVariants({ waId: input.waId }) }, activo: true });
  if (creditNumbers.length === 0) return false;
  const [late] = await CreditPayment.aggregate<PortfolioRowLean>([
    { $match: { numeroCredito: { $in: creditNumbers } } },
    ...buildPortfolioRowStages({ today: todayInMexico({ now: input.now }) }),
    { $match: { tab: PORTFOLIO_LATE_TAB } },
    { $limit: 1 }
  ]);
  return late !== undefined;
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
 * Plantilla del piloto (spec-27), con todo de la Cartera: el monto que toca, la fecha en español, el nombre del
 * crédito y la racha, el nivel y el límite del perfil del piloto. La de 2 días antes exige el beneficio elegido (400);
 * sin monto por cobrar o sin perfil del piloto → 409, antes de armar o enviar nada.
 */
async function sendPilotoReminder(input: PilotoReminderSendInput): Promise<void> {
  const { credit, waId, payment, template, benefit } = input;
  const needsBenefit = template === PILOTO_REMINDER_BENEFIT_TEMPLATE;
  if (needsBenefit && !benefit) throw new PortfolioError({ portfolioCode: "FALTA_BENEFICIO_RECORDATORIO" });
  const amountDue = amountDueOf({ cycle: payment });
  if (amountDue <= 0) throw new PortfolioError({ portfolioCode: "SIN_MONTO_POR_COBRAR" });
  const cliente = await findClienteCreditoByWaId({ waId });
  if (!cliente) throw new PortfolioError({ portfolioCode: "SIN_DATOS_PILOTO" });
  await sendPilotoTemplateWithClient({
    waId,
    client: { name: credit.nombre, streak: cliente.racha, level: cliente.nivel, limit: cliente.limite },
    template: {
      name: template,
      amount: String(amountDue),
      dueDate: formatSpanishDay({ day: payment.dueDay }),
      ...(needsBenefit && benefit && { benefit })
    }
  });
}

/** Aviso genérico de atraso (spec-18, sin cambio): nombre, fecha, monto que toca, CLABE y referencia. */
async function sendGenericReminder(input: GenericReminderSendInput): Promise<void> {
  const { credit, waId, payment, reminderKind } = input;
  await sendPaymentReminder({ waId, kind: reminderKind, fields: toReminderFields({ credit, payment }) });
}

/**
 * "Recordatorio" (spec-18, spec-27): con el pago que vio el panel (409 si ya cambió) y su crédito activo (404 si no
 * hay; 409 si no tiene teléfono), decide por los días respecto del pago: faltan más de 2 → 409 "aún no toca"; de −2 al
 * día de pago → la plantilla del piloto; con atraso → el aviso genérico. Se guarda en el historial del chat. Una falla
 * de Meta sube (§9).
 */
export async function sendPortfolioReminder(input: PortfolioReminderInput): Promise<void> {
  const [payment, credit] = await Promise.all([
    CreditPayment.findOne({ numeroCredito: input.numeroCredito }).lean<CreditPaymentLean>(),
    Credit.findOne({ numeroCredito: input.numeroCredito, activo: true }).lean<CreditLean>()
  ]);
  if (!payment || !credit) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  if (payment.dueDay !== input.dueDay) throw new PortfolioError({ portfolioCode: "PAGO_YA_CAMBIO" });
  if (!credit.waId) throw new PortfolioError({ portfolioCode: "SIN_TELEFONO" });
  const plan = portfolioReminderPlanFor({ lateDays: daysBetween({ from: payment.dueDay, to: todayInMexico({ now: new Date() }) }) });
  const sendInput = { credit, waId: credit.waId, payment, benefit: input.benefit };
  switch (plan.kind) {
    case "NOT_YET":
      throw new PortfolioError({ portfolioCode: "RECORDATORIO_AUN_NO" });
    case "PILOTO":
      return sendPilotoReminder({ ...sendInput, template: plan.template });
    case "GENERIC":
      return sendGenericReminder({ ...sendInput, reminderKind: plan.reminderKind });
  }
}
