// Respuesta a un prospecto cerrado que vuelve a escribir (spec-43 y spec-44): el texto de su cierre, como mucho una
// vez cada 24 h (el tope se aparta antes, de forma atómica). La usan E11b de la escalera y la entrada al flujo de
// prospectos (el botón "Quiero un crédito" de un "No cumplió condiciones" no lo reinicia). Sin PII en logs (§22).
import { closedReplyTextOf } from "../mappers/closedProspect.mapper.js";
import { claimClosedReply } from "../services/prospect.service.js";
import type { ClosedProspectReplyInput } from "../types/closedProspect.types.js";
import { sendTextAndLog } from "./_shared.js";

/**
 * Si el desenlace es un cierre, le contesta su texto solo si no lo recibió en las últimas 24 h (dentro de ese plazo,
 * nada) y devuelve `true`: quien llama lo da por atendido. `false` si no es un cierre (no manda nada).
 */
export async function replyAsClosedProspect(input: ClosedProspectReplyInput): Promise<boolean> {
  const { waId, opts, outcome, sentMedia } = input;
  const text = closedReplyTextOf({ outcome, sentMedia });
  if (text === null) return false;
  if (await claimClosedReply({ waId, now: new Date() })) await sendTextAndLog({ waId, text, opts });
  return true;
}
