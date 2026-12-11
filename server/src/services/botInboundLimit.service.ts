// Tope de mensajes por número en el bot (spec-49, WD: 20 por minuto). Pasado el tope, el mensaje ya quedó guardado y
// se ve en el panel, pero el bot no lo procesa; al cliente se le avisa una sola vez por ventana. El contador vive en
// memoria (utils/rateLimiter.ts, se reinicia en el deploy). Sin teléfono en logs (§22).
import { BOT_INBOUND_LIMIT_TEXT } from "../shared/botInboundMessages.constants.js";
import type { InboundLimitReachedInput } from "../types/incomingMessage.types.js";
import { createLogger } from "../utils/logger.js";
import { sendBotNoticeSafely } from "./botNotice.service.js";

const log = createLogger("bot-inbound-limit");

/**
 * Lo que pasa con un mensaje de más: en el primero de la ventana, el evento de seguridad en el log (sin el número) y
 * el aviso al cliente; en los siguientes, nada. Si Meta falla al mandar el aviso se atrapa (§9) y no se reintenta.
 */
export async function handleInboundLimitReached(input: InboundLimitReachedInput): Promise<void> {
  if (!input.firstDenied) return;
  log.warn("Un número pasó el tope de mensajes por minuto; el bot no procesa los de más");
  await sendBotNoticeSafely({
    waId: input.waId,
    senderPhoneNumberId: input.senderPhoneNumberId,
    text: BOT_INBOUND_LIMIT_TEXT,
    failureLog: "No salió el aviso del tope de mensajes"
  });
}
