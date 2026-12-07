// "Pedir ubicación" del flujo de prospectos (spec-11, T7/T7b): manda el mensaje con el botón "Enviar ubicación" y lo
// guarda en el historial del chat, igual que los demás envíos del flujo (flows/_shared.ts).
import { saveOutgoingMessage } from "../services/context.service.js";
import { sendLocationRequest } from "../services/whatsappMessage.service.js";
import type { LocationRequestInput } from "../types/prospect.types.js";

/** Manda el botón "Enviar ubicación" con su texto y lo guarda en el historial como mensaje interactivo. */
export async function sendLocationRequestAndLog(input: LocationRequestInput): Promise<void> {
  const { waId, body, opts } = input;
  const messageId = await sendLocationRequest({ to: waId, senderPhoneNumberId: opts.senderPhoneNumberId, body });
  await saveOutgoingMessage({ waId, text: body, type: "interactive", ...(messageId && { messageId }) });
}
