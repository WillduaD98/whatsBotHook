// La pantalla Cartera (spec-18 B1): leer la pestaña con sus conteos (una sola consulta) y sus comprobantes por revisar
// (spec-37, en proofLink.service), el renglón de un crédito tras una acción, si un teléfono tiene pagos atrasados
// (detección de morosos, spec-35; y de varios a la vez, para el gancho, spec-55 E2), y las acciones "Pago físico",
// "Actualizar monto" y "Recordatorio" (este con el núcleo de dueReminder.service, spec-50 E2, y reclamado en la
// bitácora antes de mandar, E3 R1). Sin req/res: lo llaman portfolio.controller y el gancho de renovación.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { manualReminderActionOf, manualReminderKey } from "../mappers/paymentReminderTurn.mapper.js";
import { portfolioLookupOf, toPortfolioPage } from "../mappers/portfolio.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import type { AmountDueChangeInput, PhysicalPaymentInput } from "../types/creditPayment.types.js";
import type { DueReminderPrepareInput } from "../types/dueReminder.types.js";
import { PORTFOLIO_LATE_TAB } from "../shared/creditPayment.constants.js";
import type {
  CreditPaymentOutcomeInput,
  LatePaymentLookupInput,
  LateRowsReadInput,
  LateWaIdsInput,
  PortfolioFacetLean,
  PortfolioPageLean,
  PortfolioReadInput,
  PortfolioReminderRowLean,
  PortfolioRowLean,
  PortfolioRowReadInput,
  PortfolioRowWithProofs
} from "../types/portfolio.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { normalizeTo, waIdListVariants, waIdVariants } from "../utils/normalize.js";
import { changeAmountDue, registerPhysicalPayment } from "./creditPayment.service.js";
import { requireClientTemplate } from "./clientTemplateLimit.service.js";
import { prepareDueReminder, sendPreparedToMeta } from "./dueReminder.service.js";
import { claimManualReminder, readReminderStatus, sendClaimedReminder } from "./paymentReminderLog.service.js";
import { buildLastReminderStages, buildPilotoProfileStages, buildPortfolioPipeline, buildPortfolioRowStages } from "./portfolioPipeline.js";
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
 * El renglón de un crédito (con su crédito activo, su último recordatorio, spec-40, su racha, spec-42, y su nivel,
 * spec-55 E3a) y sus comprobantes por revisar (spec-37); si no tiene cartera o no está activo → 404.
 */
export async function readPortfolioRow(input: PortfolioRowReadInput): Promise<PortfolioRowWithProofs> {
  const [[row], proofCounts] = await Promise.all([
    CreditPayment.aggregate<PortfolioReminderRowLean>([
      { $match: { numeroCredito: input.numeroCredito } },
      ...buildPortfolioRowStages(input),
      ...buildLastReminderStages(),
      ...buildPilotoProfileStages()
    ]),
    readPendingProofCounts()
  ]);
  if (!row) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  return { row, pendingProofs: proofCounts.byCredit.get(row.numeroCredito) ?? 0 };
}

/**
 * Tiene algún pago en la pestaña "Atrasados" de la Cartera (spec-35, detección de morosos): con la misma regla de la
 * pestaña (`buildPortfolioRowStages`, sin copiarla; en días hábiles, spec-50 E4: arranca el primer día hábil de
 * atraso), solo sobre los créditos activos ligados a ese teléfono (en cualquier formato). Sin crédito activo → `false`
 * sin leer la cartera.
 */
export async function hasLatePayment(input: LatePaymentLookupInput): Promise<boolean> {
  const late = await readLateRows({ waIds: waIdVariants({ waId: input.waId }), now: input.now, limit: 1 });
  return late.length > 0;
}

/**
 * Los pagos en la pestaña "Atrasados" de los créditos activos de esos teléfonos (ya en todas sus variantes), con la
 * regla de la pestaña (`buildPortfolioRowStages`, sin copiarla), hasta `limit` si se pide. Sin crédito activo, nada.
 */
async function readLateRows(input: LateRowsReadInput): Promise<PortfolioRowLean[]> {
  const creditNumbers = await Credit.distinct("numeroCredito", { waId: { $in: [...input.waIds] }, activo: true });
  if (creditNumbers.length === 0) return [];
  return CreditPayment.aggregate<PortfolioRowLean>([
    { $match: { numeroCredito: { $in: creditNumbers } } },
    ...buildPortfolioRowStages(portfolioLookupOf({ now: input.now })),
    { $match: { tab: PORTFOLIO_LATE_TAB } },
    ...(input.limit === undefined ? [] : [{ $limit: input.limit }])
  ]);
}

/**
 * De esos teléfonos, los que tienen algún pago en "Atrasados" (spec-55 E2: el gancho no sale a un teléfono con atraso
 * en cualquiera de sus créditos), en el formato interno. La misma regla que `hasLatePayment`, de una vez para todos.
 */
export async function readLateWaIds(input: LateWaIdsInput): Promise<Set<WaId>> {
  if (input.waIds.length === 0) return new Set();
  const late = await readLateRows({ waIds: waIdListVariants({ waIds: input.waIds }), now: input.now });
  return new Set(late.flatMap((row) => (row.waId ? [normalizeTo({ waId: row.waId })] : [])));
}

/**
 * El desenlace de una escritura de la Cartera como error de dominio si no se guardó (404 sin cartera, 409 cambió, 409
 * ya liquidado, spec-42).
 */
function requireSaved(input: CreditPaymentOutcomeInput): void {
  const { outcome } = input;
  if (outcome.kind === "NOT_FOUND") throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  if (outcome.kind === "DUE_DAY_CHANGED") throw new PortfolioError({ portfolioCode: "PAGO_YA_CAMBIO" });
  if (outcome.kind === "SETTLED") throw new PortfolioError({ portfolioCode: "CREDITO_LIQUIDADO" });
}

/** "Pago físico" sobre el pago que vio el panel (404 sin cartera, 409 si el pago ya cambió o ya está liquidado). */
export async function recordPhysicalPayment(input: PhysicalPaymentInput): Promise<void> {
  requireSaved({ outcome: await registerPhysicalPayment(input) });
}

/** "Actualizar monto" sobre el pago que vio el panel (404 sin cartera, 409 si cambió o ya está liquidado). */
export async function recordAmountChange(input: AmountDueChangeInput): Promise<void> {
  requireSaved({ outcome: await changeAmountDue(input) });
}

/**
 * "Recordatorio" (spec-18, spec-27, spec-50): prepara y manda seguido con el núcleo de dueReminder.service, con el
 * pago que vio el panel. La plantilla sale de los días hábiles respecto del pago y el beneficio de la de 2 días antes,
 * de las preferencias del crédito. Antes de llamar a Meta (spec-50 E3 R1, F1 y "Reenvío manual" de WD): lee la fila
 * del turno de hoy que usa esa plantilla y, si no se puede mandar (`manualReminderActionOf`), 409 sin gastar el tope;
 * luego el tope de 3 plantillas por hora (429) y el reclamo atómico (si pierde la carrera, el mismo 409). El día del
 * pago ya enviado se reenvía sin fila. Ya en Meta valen las reglas del barrido (enviado, rechazado o incierto) y el
 * error sale igual que antes. Los demás errores son los de `prepareDueReminder`.
 */
export async function sendPortfolioReminder(input: DueReminderPrepareInput): Promise<void> {
  const { numeroCredito, dueDay, now } = input;
  const prepared = await prepareDueReminder(input);
  const key = manualReminderKey({ numeroCredito, prepared, dueDay, now });
  const action = key ? manualReminderActionOf({ turn: key.turn, status: await readReminderStatus({ key }) }) : null;
  if (action?.kind === "BLOCKED") throw new PortfolioError({ portfolioCode: action.code });
  requireClientTemplate({ waId: prepared.message.waId });
  if (!key || action?.kind === "RESEND") return sendPreparedToMeta({ prepared, sentBy: "TEAM" });
  if (!(await claimManualReminder({ key, now }))) {
    const lost = manualReminderActionOf({ turn: key.turn, status: "ENVIANDO" });
    if (lost.kind === "BLOCKED") throw new PortfolioError({ portfolioCode: lost.code });
  }
  const sent = await sendClaimedReminder({ key, prepared, sentBy: "TEAM" });
  if (sent.kind === "FAILED") throw sent.error;
}
