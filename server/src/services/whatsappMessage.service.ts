// Envíos a la Graph API de WhatsApp con el armado de la petición en un solo lugar (spec-11, opción C aprobada por WD):
// url, token, destino normalizado y tiempo de espera. Hoy lo usa el mensaje de "pedir ubicación"; los envíos de
// whatsapp.service.ts se pasan aquí y ese archivo se borra en su tarea propia (deuda registrada en spec-11).
import axios from "axios";
import { env } from "../config/env.js";
import { WHATSAPP_SEND_TIMEOUT_MS } from "../shared/limits.constants.js";
import type { PostWhatsAppMessageInput, SendLocationRequestInput, WhatsAppMessageId } from "../shared/whatsapp.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { sentMessageIdOrWarn } from "./whatsappSendResult.service.js";

/**
 * Manda un mensaje por el número del negocio que recibió el del cliente (o el de siempre) y devuelve el id que le dio
 * Meta. La respuesta se lee con su schema (§17); si no trae el id, queda un `warn` sin valores y devuelve `undefined`.
 * Un error de Meta o de red sube tal cual (falla nuestra, §9).
 */
export async function postWhatsAppMessage(input: PostWhatsAppMessageInput): Promise<WhatsAppMessageId | undefined> {
  const senderId = input.senderPhoneNumberId ?? env.PHONE_NUMBER_ID;
  const url = `https://graph.facebook.com/${env.GRAPH_VERSION}/${senderId}/messages`;
  const response = await axios.post<unknown>(
    url,
    { messaging_product: "whatsapp", to: normalizeTo(input.to), ...input.message },
    {
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      timeout: WHATSAPP_SEND_TIMEOUT_MS
    }
  );
  return sentMessageIdOrWarn({ value: response.data });
}

/** Mensaje de "pedir ubicación": el texto y el botón "Enviar ubicación" que pone WhatsApp (spec-11, T7/T7b). */
export async function sendLocationRequest(input: SendLocationRequestInput): Promise<WhatsAppMessageId | undefined> {
  const { to, senderPhoneNumberId, body } = input;
  return postWhatsAppMessage({
    to,
    senderPhoneNumberId,
    message: {
      type: "interactive",
      interactive: { type: "location_request_message", body: { text: body }, action: { name: "send_location" } }
    }
  });
}
