// Envío de plantillas de Meta (es_MX) sobre `postWhatsAppMessage`: la genérica (encabezado opcional + variables del
// body; la usan el piloto y los recordatorios de pago) y el ejemplo de comprobante con su video. Un error de Meta sube
// tal cual (falla nuestra, §9).
import { toTemplateComponents } from "../mappers/whatsappTemplate.mapper.js";
import { PAYMENT_PROOF_EXAMPLE_TEMPLATE } from "../shared/whatsappTemplates.constants.js";
import type { PaymentProofExampleTemplateInput, SendTemplateInput, WhatsAppMessageId } from "../types/whatsapp.types.js";
import { postWhatsAppMessage } from "./whatsappMessage.service.js";

/** Idioma de todas las plantillas del negocio. */
const TEMPLATE_LANGUAGE_CODE = "es_MX";


/**
 * Manda una plantilla con sus parámetros tal como vienen (encabezado de imagen o texto solo si lo trae; body solo si
 * lleva variables). Devuelve el id que le dio Meta (o `undefined`).
 */
export async function sendTemplate(input: SendTemplateInput): Promise<WhatsAppMessageId | undefined> {
  const { senderPhoneNumberId, template } = input;
  return postWhatsAppMessage({
    to: input.to.trim(),
    senderPhoneNumberId,
    message: {
      type: "template",
      template: { name: template.name, language: { code: TEMPLATE_LANGUAGE_CODE }, components: toTemplateComponents(template) }
    }
  });
}

/**
 * Manda `ejemplo_comprobante_pago`: encabezado con el VIDEO que explica cómo hacer válido el comprobante. No tiene
 * variables: mandarle un body con parámetros hace que Meta la rechace (#132000). El video de muestra de la aprobación
 * NO se reutiliza: cada envío trae su propio mediaId (`uploadImageMedia`). Devuelve el id que le dio Meta.
 */
export async function sendTemplateEjemploComprobantePago(
  input: PaymentProofExampleTemplateInput
): Promise<WhatsAppMessageId | undefined> {
  const { senderPhoneNumberId, mediaId } = input;
  return postWhatsAppMessage({
    to: input.to.trim(),
    senderPhoneNumberId,
    message: {
      type: "template",
      template: {
        name: PAYMENT_PROOF_EXAMPLE_TEMPLATE,
        language: { code: TEMPLATE_LANGUAGE_CODE },
        components: [{ type: "header", parameters: [{ type: "video", video: { id: mediaId.trim() } }] }]
      }
    }
  });
}
