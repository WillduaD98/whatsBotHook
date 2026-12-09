// Recordatorio de pago que el equipo manda desde el panel: la plantilla de Meta de cada tipo (nombre y variables en
// su orden), el envío y el registro en el historial del chat. Sin req/res: lo llama messages.controller (§5, §7).
import { pickReminderVariables, reminderBodyParams } from "../mappers/paymentReminder.mapper.js";
import {
  previewBeforeDueDate,
  previewDueToday,
  previewLate,
  previewLongLate,
  previewTwoDaysLate
} from "../mappers/paymentReminderPreview.mapper.js";
import { PAYMENT_REMINDER_TEMPLATE_NAMES } from "../shared/paymentReminder.constants.js";
import type { PaymentReminderInput, PaymentReminderKind, PaymentReminderPreview } from "../types/paymentReminder.types.js";
import { saveOutgoingMessage } from "./context.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { sendTemplate } from "./whatsappTemplates.service.js";

/** El texto de cada tipo que se guarda en el historial del panel. */
const PAYMENT_REMINDER_PREVIEWS: Record<PaymentReminderKind, PaymentReminderPreview> = {
  antes: previewBeforeDueDate,
  hoy: previewDueToday,
  atraso: previewLate,
  atraso2: previewTwoDaysLate,
  atrasolargo: previewLongLate
};

/**
 * Manda la plantilla del tipo (sus variables recortadas y en su orden) y guarda en el historial su texto como
 * `template`, con { template, tipo, variables } y el id que dio Meta (si no lo dio, `saveOutgoingMessage` genera uno),
 * y la hora del último mensaje del equipo (spec-34). Una falla de Meta o de la BD sube (§9).
 */
export async function sendPaymentReminder(input: PaymentReminderInput) {
  const { waId, kind, fields } = input;
  const template = PAYMENT_REMINDER_TEMPLATE_NAMES[kind];
  const messageId = await sendTemplate({ to: waId, template: { name: template, bodyParams: reminderBodyParams({ kind, fields }) } });
  const [saved] = await Promise.all([
    saveOutgoingMessage({
      waId,
      text: PAYMENT_REMINDER_PREVIEWS[kind]({ fields }),
      ...(messageId ? { messageId } : {}),
      type: "template",
      metadata: { template, tipo: kind, variables: pickReminderVariables({ kind, fields }) }
    }),
    markTeamMessage({ waId, now: new Date() })
  ]);
  return saved;
}
