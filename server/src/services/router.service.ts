// Respuesta de texto del bot a una intención del texto libre (spec-14 A4a): busca el texto en
// shared/intentReplies.constants.ts. La detección de la intención vive en mappers/intent.mapper.ts.
// normalizeText (acentos, signos, letras repetidas, espacios) vive en utils/normalize.ts (spec-01 0e); se re-exporta
// para no cambiar a quien lo importa de aquí.
import { INTENT_REPLIES } from "../shared/intentReplies.constants.js";
import type { BuildReplyInput } from "../types/intent.types.js";

export { normalizeText } from "../utils/normalize.js";

/** El texto con que el bot responde a la intención (el genérico "Te entendí a medias" si no tiene uno propio). */
export function buildReply(input: BuildReplyInput): string {
  return INTENT_REPLIES[input.intent];
}
