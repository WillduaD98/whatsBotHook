// Resultado de un envío por WhatsApp desde el panel: el id del mensaje que dio Meta, dejando rastro en el log si Meta
// respondió con otra forma (§17, regla 11: el schema falla ruidosamente, nunca en silencio).
import { readSentMessageId } from "../mappers/whatsappSendResponse.mapper.js";
import type { UnknownValueInput } from "../shared/unknownReaders.types.js";
import type { WhatsAppMessageId } from "../shared/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("whatsapp-send");

/**
 * Id del mensaje enviado, o `undefined` si la respuesta de Graph no lo trae: en ese caso se registra un `warn` con
 * solo el código y la ruta de cada problema (sin valores ni mensajes) y el envío sigue; `saveOutgoingMessage` le pone
 * un id propio `out-…`.
 */
export function sentMessageIdOrWarn(input: UnknownValueInput): WhatsAppMessageId | undefined {
  const outcome = readSentMessageId(input);
  if (outcome.ok) return outcome.messageId;
  log.warn("La respuesta de Meta al envío no trae el id del mensaje; se guarda con id propio", { issues: outcome.issues });
  return undefined;
}
