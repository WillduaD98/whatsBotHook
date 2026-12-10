// Grupo E11b de la escalera (spec-43): el prospecto cerrado (por el bot: sin cobertura, sin negocio, pocos días o no
// aceptó el aviso; o por el panel: "No cumplió condiciones", spec-44) que vuelve a escribir texto libre o a mandar
// medios recibe el texto de su cierre, como máximo una vez cada 24 h, y no avanza nada. Va después de la atención
// personal y de los botones de navegación (siguen igual) y antes de los flujos activos, para que el menú de preguntas
// frecuentes no conteste cada foto. "menú"/"regresar" y los clientes siguen su camino de siempre; el reinicio
// (campaña, "información", "Solicitud") también, salvo "No cumplió condiciones", que solo reactiva el panel.
import { replyAsClosedProspect } from "../../flows/closedProspect.flow.js";
import { isClosedReplyCandidate, restartsClosedProspect } from "../../mappers/closedProspect.mapper.js";
import type { IncomingMessageContext, StepOutcome } from "../../types/incomingMessage.types.js";
import { isKnownClient } from "../clienteCredito.service.js";
import { findProspectClosure } from "../prospect.service.js";
import { HANDLED, NEXT, sendOpts } from "./stepHelpers.js";

/**
 * E11b: si es un prospecto cerrado (y no es cliente ni pide reiniciar uno que se puede reiniciar), le contesta su
 * cierre (el de no mandar medios si no aceptó el aviso y mandó uno) solo si no lo recibió en las últimas 24 h; dentro
 * de ese plazo, nada. En los dos casos lo da por atendido.
 */
export async function closedProspectStep(context: IncomingMessageContext): Promise<StepOutcome> {
  if (!isClosedReplyCandidate(context)) return NEXT;
  const { waId } = context;
  if (await isKnownClient({ waId, conversation: context.conversation })) return NEXT;
  const prospect = await findProspectClosure({ waId });
  if (!prospect || restartsClosedProspect({ context, outcome: prospect.outcome })) return NEXT;
  const sentMedia = context.content.type !== "text";
  const replied = await replyAsClosedProspect({ waId, opts: sendOpts(context), outcome: prospect.outcome, sentMedia });
  return replied ? HANDLED : NEXT;
}
