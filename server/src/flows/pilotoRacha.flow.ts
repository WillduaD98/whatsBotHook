// Respuesta al botón "¿Para qué sirve mi racha?" de la plantilla del día −2: 3 mensajes con una pausa entre cada uno.
// La racha sale del perfil del piloto ligado por waId; no cambia el stage de la conversación.
import { buildStreakExplanation } from "../mappers/rachaMensajes.mapper.js";
import { findClienteCreditoByWaId } from "../services/clienteCredito.service.js";
import { PILOTO_PAUSE_BETWEEN_STREAK_MESSAGES_MS } from "../shared/limits.constants.js";
import type { ClienteReplyInput } from "../types/cliente.types.js";
import { sleep } from "../utils/sleep.js";
import { sendTextAndLog } from "./_shared.js";

/** Manda la explicación completa (con la racha del cliente si está en el piloto); el webhook termina ahí. */
export async function explainStreak(input: ClienteReplyInput): Promise<void> {
  const clientProfile = await findClienteCreditoByWaId({ waId: input.waId });
  const messages = buildStreakExplanation({ streak: clientProfile ? clientProfile.racha : null });

  for (const [index, message] of messages.entries()) {
    if (index > 0) await sleep(PILOTO_PAUSE_BETWEEN_STREAK_MESSAGES_MS);
    await sendTextAndLog({ waId: input.waId, text: message, opts: input.opts });
  }
}
