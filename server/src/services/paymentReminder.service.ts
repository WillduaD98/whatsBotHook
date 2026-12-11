// Recordatorio de pago que el equipo manda desde el panel (el chat o la Cartera) o el barrido automático (spec-50 E3):
// la plantilla de Meta de cada tipo (nombre y variables en su orden), el envío y el registro en el historial del chat,
// también cuando Meta lo rechaza (spec-40). Sin req/res: lo llaman messages.controller y dueReminder.service (§5, §7).
import { MetaSendError } from "../errors/MetaErrores.js";
import { pickReminderVariables, reminderBodyParams } from "../mappers/paymentReminder.mapper.js";
import {
  previewBeforeDueDate,
  previewDueToday,
  previewLate,
  previewLongLate,
  previewTwoDaysLate
} from "../mappers/paymentReminderPreview.mapper.js";
import { PAYMENT_REMINDER_TEMPLATE_NAMES } from "../shared/paymentReminder.constants.js";
import type { RecordedTemplateSendInput } from "../types/metaSendError.types.js";
import type { OutgoingMessageRecordInput } from "../types/panelMessage.types.js";
import type { PaymentReminderInput, PaymentReminderKind, PaymentReminderPreview } from "../types/paymentReminder.types.js";
import type { WhatsAppMessageId } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { saveOutgoingMessage } from "./context.service.js";
import { sendRecordingRejection } from "./metaSendRejection.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { sendTemplate } from "./whatsappTemplates.service.js";

const log = createLogger("paymentReminder");

/** El texto de cada tipo que se guarda en el historial del panel. */
const PAYMENT_REMINDER_PREVIEWS: Record<PaymentReminderKind, PaymentReminderPreview> = {
  antes: previewBeforeDueDate,
  hoy: previewDueToday,
  atraso: previewLate,
  atraso2: previewTwoDaysLate,
  atrasolargo: previewLongLate
};

/**
 * Manda la plantilla con la pieza compartida del rechazo (spec-40). Si Meta la rechaza, el mensaje "failed" ya quedó
 * en el chat y aquí se lanza `MetaSendError` (502 con el code y el título de Meta). Sin respuesta de Meta (timeout,
 * red, DNS) o con un body que no se reconoce, no guarda nada y el error sube tal cual (500, §9). En el log, solo el
 * code y el subcódigo.
 */
async function sendTemplateOrReject(input: RecordedTemplateSendInput): Promise<WhatsAppMessageId | undefined> {
  const { template, record } = input;
  const sent = await sendRecordingRejection({ send: () => sendTemplate({ to: record.waId, template }), record });
  if (sent.kind === "SENT") return sent.messageId;
  if (sent.kind === "UNANSWERED") throw sent.error;
  const { code, title } = sent.rejection.deliveryError;
  log.warn("Meta rechazó el recordatorio de pago", { template: template.name, metaCode: code, metaSubcode: sent.rejection.subcode });
  throw new MetaSendError({ metaCode: code, metaTitle: title });
}

/**
 * Manda la plantilla del tipo (sus variables recortadas y en su orden) y guarda en el historial su texto como
 * `template`, con { template, tipo, variables }, el id que dio Meta (si no lo dio, `saveOutgoingMessage` genera uno) y,
 * si se mandó desde la Cartera, su crédito (spec-40); y, si lo mandó una persona, la hora del último mensaje del equipo
 * (spec-34; el barrido automático no la deja, spec-50 Q2). Si Meta la rechaza, queda "failed" con su error y sale 502
 * (`sendTemplateOrReject`). Otra falla de Meta o de la BD sube (§9).
 */
export async function sendPaymentReminder(input: PaymentReminderInput) {
  const { waId, kind, fields, numeroCredito, sentBy } = input;
  const template = PAYMENT_REMINDER_TEMPLATE_NAMES[kind];
  const record = {
    waId,
    text: PAYMENT_REMINDER_PREVIEWS[kind]({ fields }),
    type: "template",
    metadata: { template, tipo: kind, variables: pickReminderVariables({ kind, fields }) },
    numeroCredito
  } satisfies OutgoingMessageRecordInput;
  const messageId = await sendTemplateOrReject({ template: { name: template, bodyParams: reminderBodyParams({ kind, fields }) }, record });
  const [saved] = await Promise.all([
    saveOutgoingMessage({ ...record, ...(messageId ? { messageId } : {}) }),
    sentBy === "SWEEP" ? Promise.resolve() : markTeamMessage({ waId, now: new Date() })
  ]);
  return saved;
}
