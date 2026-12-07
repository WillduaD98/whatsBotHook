// Recordatorio de pago que el equipo manda desde el panel: tabla de plantillas de Meta por tipo, envío y registro en
// el historial del chat. Sin req/res: lo llama messages.controller (§5, §7).
import { pickReminderVariables } from "../mappers/paymentReminder.mapper.js";
import {
  previewBeforeDueDate,
  previewDueToday,
  previewLate,
  previewLongLate,
  previewTwoDaysLate
} from "../mappers/paymentReminderPreview.mapper.js";
import type { PaymentReminderInput, PaymentReminderKind, PaymentReminderTemplate } from "../types/paymentReminder.types.js";
import { saveOutgoingMessage } from "./context.service.js";
import { sentMessageIdOrWarn } from "./whatsappSendResult.service.js";
import {
  sendTemplatePagoAtrasado,
  sendTemplatePagoAtrasadoCobranza,
  sendTemplateRecordatorioPago,
  sendTemplateRecordatorioPagoHoy,
  sendTemplateRegularizaTuPago
} from "./whatsapp.service.js";

/** Plantilla de Meta de cada tipo: su nombre, cómo se manda (solo con sus variables) y su texto para el historial. */
const PAYMENT_REMINDER_TEMPLATES: Record<PaymentReminderKind, PaymentReminderTemplate> = {
  antes: {
    template: "recordatorio_de_pago1",
    send: ({ waId, fields: { nombre, fecha, monto, clabe, referencia } }) =>
      sendTemplateRecordatorioPago(waId, { nombre, fecha, monto, clabe, referencia }),
    preview: previewBeforeDueDate
  },
  hoy: {
    template: "recordatorio_hoy_es_tu_pago",
    send: ({ waId, fields: { monto, clabe, referencia } }) => sendTemplateRecordatorioPagoHoy(waId, { monto, clabe, referencia }),
    preview: previewDueToday
  },
  atraso: {
    template: "pago_atrasado",
    send: ({ waId, fields: { clabe, referencia } }) => sendTemplatePagoAtrasado(waId, { clabe, referencia }),
    preview: previewLate
  },
  atraso2: {
    template: "regulariza_tu_pago",
    send: ({ waId, fields: { nombre, clabe, referencia } }) => sendTemplateRegularizaTuPago(waId, { nombre, clabe, referencia }),
    preview: previewTwoDaysLate
  },
  atrasolargo: {
    template: "pago_atrasado_cobranza",
    send: ({ waId, fields: { nombre, clabe, referencia } }) => sendTemplatePagoAtrasadoCobranza(waId, { nombre, clabe, referencia }),
    preview: previewLongLate
  }
};

/**
 * Manda la plantilla del tipo y guarda en el historial su texto como `template`, con { template, tipo, variables } y
 * el id que dio Meta (si no lo dio, `saveOutgoingMessage` genera uno). Una falla de Meta o de la BD sube (§9).
 */
export async function sendPaymentReminder(input: PaymentReminderInput) {
  const { waId, kind, fields } = input;
  const definition = PAYMENT_REMINDER_TEMPLATES[kind];
  const messageId = sentMessageIdOrWarn({ value: await definition.send({ waId, fields }) });
  return saveOutgoingMessage({
    waId,
    text: definition.preview({ fields }),
    ...(messageId ? { messageId } : {}),
    type: "template",
    metadata: { template: definition.template, tipo: kind, variables: pickReminderVariables({ kind, fields }) }
  });
}
