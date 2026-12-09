// Envío + registro en el historial del chat, compartido por los flujos (para no repetir el par
// "sendX + saveOutgoingMessage" en cada paso). Cada envío guarda el messageId que devolvió Meta, si vino.
import { toInteractiveHistoryText } from "../mappers/interactiveText.mapper.js";
import { saveOutgoingMessage } from "../services/context.service.js";
import { sendButtons, sendList, sendText } from "../services/whatsappMessage.service.js";
import type { SendButtonsAndLogInput, SendListAndLogInput, SendTextAndLogInput } from "../types/whatsapp.types.js";

/** Manda un texto y lo guarda en el historial con su messageId. */
export async function sendTextAndLog(input: SendTextAndLogInput): Promise<void> {
  const { waId, text, opts } = input;
  const messageId = await sendText({ to: waId, text, senderPhoneNumberId: opts?.senderPhoneNumberId });
  await saveOutgoingMessage({ waId, text, ...(messageId && { messageId }) });
}

/** Manda un mensaje con botones y lo guarda como `interactive`: el cuerpo más "Opciones: a | b", como en el panel. */
export async function sendButtonsAndLog(input: SendButtonsAndLogInput): Promise<void> {
  const { waId, body, buttons, opts } = input;
  const messageId = await sendButtons({ to: waId, bodyText: body, buttons, senderPhoneNumberId: opts?.senderPhoneNumberId });
  const text = toInteractiveHistoryText({ body, buttons });
  await saveOutgoingMessage({ waId, text, type: "interactive", ...(messageId && { messageId }) });
}

/** Manda una lista y la guarda como `interactive`: el cuerpo más "Opciones: a | b" con el título de cada opción. */
export async function sendListAndLog(input: SendListAndLogInput): Promise<void> {
  const { waId, list, opts } = input;
  const messageId = await sendList({ to: waId, list, senderPhoneNumberId: opts?.senderPhoneNumberId });
  const text = toInteractiveHistoryText({ body: list.bodyText, buttons: list.rows });
  await saveOutgoingMessage({ waId, text, type: "interactive", ...(messageId && { messageId }) });
}
