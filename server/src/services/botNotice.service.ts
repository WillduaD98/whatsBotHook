// Avisos automáticos del bot que no pueden tumbar el procesamiento del mensaje (§9): el del tope diario de archivos
// (spec-48), el del tope de mensajes por minuto (spec-49) y los recordatorios a prospectos atorados (spec-53). Solo se
// atrapa el envío a Meta; un fallo de la BD sube.
import type { BotNoticeInput, BotNoticeSend } from "../types/incomingMessage.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { saveOutgoingMessage } from "./context.service.js";
import { sendText } from "./whatsappMessage.service.js";

const log = createLogger("bot-notice");

/**
 * Manda el texto desde el número del negocio al que escribió el cliente; si Meta falla, lo deja en el log (sin teléfono
 * ni texto) y dice que no salió.
 */
async function sendNoticeText(input: BotNoticeInput): Promise<BotNoticeSend> {
  const { waId, senderPhoneNumberId, text } = input;
  try {
    return { sent: true, messageId: await sendText({ to: waId, senderPhoneNumberId, text }) };
  } catch (error: unknown) {
    log.error(input.failureLog, { error: toSafeErrorFields(error) });
    return { sent: false };
  }
}

/**
 * Manda el aviso y, si salió, lo deja en el chat del panel con el id de Meta. Si Meta falla, no pasa nada más.
 * Devuelve si salió (los recordatorios lo cuentan; los avisos de tope lo ignoran).
 */
export async function sendBotNoticeSafely(input: BotNoticeInput): Promise<boolean> {
  const send = await sendNoticeText(input);
  if (!send.sent) return false;
  await saveOutgoingMessage({ waId: input.waId, text: input.text, ...(send.messageId && { messageId: send.messageId }) });
  return true;
}
