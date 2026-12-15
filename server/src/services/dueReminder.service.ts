// Núcleo del recordatorio de pago (spec-50, anexo aceptado): `readDueReminder` valida el crédito y su pago, elige la
// plantilla por días hábiles (paymentReminderPlan.mapper) y arma sus datos, o dice por qué no hay qué mandar (valor,
// §9a); `sendPreparedToMeta` manda lo preparado a Meta guardándolo en el chat. Todo lo que puede fallar antes de Meta
// pasa al preparar. El botón manual (`prepareDueReminder`) convierte el "no hay qué mandar" en su error; el botón y el
// barrido automático (E3) reclaman su fila de la bitácora entre los dos pasos (paymentReminderLog.service).
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { amountDueOf } from "../mappers/creditPaymentAmount.mapper.js";
import { reminderPlanForDay } from "../mappers/paymentReminderPlan.mapper.js";
import { toReminderFields } from "../mappers/portfolio.mapper.js";
import { toPilotoClientData } from "../mappers/pilotoTemplate.mapper.js";
import { reminderPrefsOf } from "../mappers/reminderPrefs.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { PILOTO_REMINDER_BENEFIT_TEMPLATE } from "../shared/portfolio.constants.js";
import type { CreditLean } from "../types/credit.types.js";
import type { CreditPaymentLean } from "../types/creditPayment.types.js";
import type {
  DueReminderOutcome,
  DueReminderPrepareInput,
  PilotoReminderPrepareInput,
  PreparedDueReminder,
  PreparedReminderSendInput
} from "../types/dueReminder.types.js";
import { formatSpanishDay, todayInMexico } from "../utils/fecha.js";
import { findClienteCreditoByWaId } from "./clienteCredito.service.js";
import { sendPaymentReminder } from "./paymentReminder.service.js";
import { sendPilotoTemplateWithClient } from "./pilotoTemplates.service.js";

/**
 * Plantilla del piloto (spec-27), con todo de la Cartera: el monto que toca, la fecha en español, el nombre del
 * crédito, la racha, el nivel y el límite del perfil del piloto y, en la de 2 días antes, el beneficio guardado en el
 * crédito (spec-50 E2). Sin monto por cobrar o sin perfil del piloto, no hay qué mandar.
 */
async function preparePilotoReminder(input: PilotoReminderPrepareInput): Promise<DueReminderOutcome> {
  const { credit, waId, payment, template } = input;
  const amountDue = amountDueOf({ cycle: payment });
  if (amountDue <= 0) return { kind: "BLOCKED", code: "SIN_MONTO_POR_COBRAR", waId };
  const cliente = await findClienteCreditoByWaId({ waId });
  if (!cliente) return { kind: "BLOCKED", code: "SIN_DATOS_PILOTO", waId };
  const benefit = template === PILOTO_REMINDER_BENEFIT_TEMPLATE ? reminderPrefsOf({ payment }).benefit : null;
  const message = {
    waId,
    numeroCredito: credit.numeroCredito,
    client: toPilotoClientData({ credit, cliente }),
    template: {
      name: template,
      amount: String(amountDue),
      dueDate: formatSpanishDay({ day: payment.dueDay }),
      ...(benefit && { benefit })
    }
  };
  return { kind: "READY", prepared: { kind: "PILOTO", message } };
}

/**
 * Prepara el recordatorio de un pago (spec-18, spec-27, spec-50), o dice por qué no hay qué mandar: sin cartera o sin
 * crédito activo; liquidado (spec-42); el pago ya cambió; sin teléfono; hoy no es día hábil (WD: "NADA APLICA si no es
 * dia habil oficial"); por los días hábiles respecto del pago, faltan más de 2 ("aún no toca"). De −2 al día de pago,
 * la plantilla del piloto; con atraso, el aviso genérico con nombre, fecha, monto, CLABE y referencia.
 */
export async function readDueReminder(input: DueReminderPrepareInput): Promise<DueReminderOutcome> {
  const [payment, credit] = await Promise.all([
    CreditPayment.findOne({ numeroCredito: input.numeroCredito }).lean<CreditPaymentLean>(),
    Credit.findOne({ numeroCredito: input.numeroCredito, activo: true }).lean<CreditLean>()
  ]);
  if (!payment || !credit) return { kind: "BLOCKED", code: "CARTERA_NO_ENCONTRADA", waId: null };
  const waId = credit.waId || null;
  if (payment.settledAt) return { kind: "BLOCKED", code: "CREDITO_LIQUIDADO", waId };
  if (payment.dueDay !== input.dueDay) return { kind: "BLOCKED", code: "PAGO_YA_CAMBIO", waId };
  if (!credit.waId) return { kind: "BLOCKED", code: "SIN_TELEFONO", waId: null };
  const plan = reminderPlanForDay({ dueDay: payment.dueDay, today: todayInMexico({ now: input.now }) });
  if (plan.kind === "DIA_INHABIL") return { kind: "BLOCKED", code: "DIA_INHABIL", waId };
  if (plan.kind === "NOT_YET") return { kind: "BLOCKED", code: "RECORDATORIO_AUN_NO", waId };
  if (plan.kind === "PILOTO") return preparePilotoReminder({ credit, waId: credit.waId, payment, template: plan.template });
  const fields = toReminderFields({ credit, payment });
  const message = { waId: credit.waId, kind: plan.reminderKind, fields, numeroCredito: credit.numeroCredito };
  return { kind: "READY", prepared: { kind: "GENERIC", message } };
}

/**
 * El recordatorio del botón manual: lo preparado, o el `PortfolioError` de por qué no hay qué mandar con el mismo
 * código (404 sin cartera; 409 liquidado, el pago cambió, sin teléfono, día inhábil, aún no toca, sin monto o sin
 * perfil del piloto).
 */
export async function prepareDueReminder(input: DueReminderPrepareInput): Promise<PreparedDueReminder> {
  const outcome = await readDueReminder(input);
  if (outcome.kind === "BLOCKED") throw new PortfolioError({ portfolioCode: outcome.code });
  return outcome.prepared;
}

/**
 * Manda lo preparado a Meta, guardado en el chat con su crédito (spec-40) y con quién lo manda (el barrido no deja la
 * hora del equipo, spec-50 Q2). Un rechazo de Meta deja el mensaje "failed" y sale con su error (`MetaSendError` en el
 * aviso genérico, el `PilotoError` de siempre en el piloto); otra falla de Meta o de la BD sube (§9).
 */
export async function sendPreparedToMeta(input: PreparedReminderSendInput): Promise<void> {
  const { prepared, sentBy } = input;
  if (prepared.kind === "PILOTO") await sendPilotoTemplateWithClient({ ...prepared.message, sentBy });
  else await sendPaymentReminder({ ...prepared.message, sentBy });
}
