// Envíos a la Graph API de WhatsApp con el armado de la petición en un solo lugar (spec-11, opción C aprobada por WD):
// url, token, destino normalizado y tiempo de espera. Aquí viven los textos, los botones, las listas y "pedir
// ubicación"; las plantillas, en whatsappTemplates.service.ts (spec-34: se pagó la deuda de whatsapp.service.ts).
import axios from "axios";
import { env } from "../config/env.js";
import { toListInteractive } from "../mappers/whatsappList.mapper.js";
import { WHATSAPP_MAX_BUTTONS, WHATSAPP_MIN_BUTTONS, WHATSAPP_SEND_TIMEOUT_MS } from "../shared/limits.constants.js";
import type {
  PostWhatsAppMessageInput,
  SendButtonsInput,
  SendListInput,
  SendLocationRequestInput,
  SendTextInput,
  WhatsAppMessageId
} from "../types/whatsapp.types.js";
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
    { messaging_product: "whatsapp", to: normalizeTo({ waId: input.to }), ...input.message },
    {
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      timeout: WHATSAPP_SEND_TIMEOUT_MS
    }
  );
  return sentMessageIdOrWarn({ value: response.data });
}

/** Manda un texto; devuelve el id que le dio Meta (o `undefined`). */
export async function sendText(input: SendTextInput): Promise<WhatsAppMessageId | undefined> {
  const { to, senderPhoneNumberId, text } = input;
  return postWhatsAppMessage({ to, senderPhoneNumberId, message: { type: "text", text: { body: text } } });
}

/**
 * Manda un mensaje con 1 a 3 botones de respuesta (límite de Meta; para más, `sendList`); devuelve el id que le dio
 * Meta (o `undefined`). Con otra cantidad de botones no manda nada y lanza.
 */
export async function sendButtons(input: SendButtonsInput): Promise<WhatsAppMessageId | undefined> {
  const { to, senderPhoneNumberId, bodyText, buttons } = input;
  if (buttons.length < WHATSAPP_MIN_BUTTONS || buttons.length > WHATSAPP_MAX_BUTTONS) {
    throw new Error("sendButtons requires 1..3 buttons");
  }
  return postWhatsAppMessage({
    to,
    senderPhoneNumberId,
    message: {
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: bodyText },
        action: { buttons: buttons.map((button) => ({ type: "reply", reply: { id: button.id, title: button.title } })) }
      }
    }
  });
}

/**
 * Manda una lista interactiva (botón que despliega opciones; para más de 3, como los plazos). Solo funciona dentro de
 * la ventana de 24 h; si Meta rechaza un límite (p. ej. title > 24), el error de axios sube tal cual.
 */
export async function sendList(input: SendListInput): Promise<WhatsAppMessageId | undefined> {
  const { to, senderPhoneNumberId, list } = input;
  return postWhatsAppMessage({ to, senderPhoneNumberId, message: { type: "interactive", interactive: toListInteractive(list) } });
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
