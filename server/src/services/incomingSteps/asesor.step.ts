// Grupo 2 de la escalera (spec-02 inventario E7): conversación con un asesor humano. El bot no responde solo;
// handleAsesorFlow decide los escapes (menú, FAQ). Si no atiende, la escalera sigue.
import { handleAsesorFlow } from "../../flows/asesor.flow.js";
import { sendFaqMenu } from "../../flows/faq.flow.js";
import { ASESOR_STAGE } from "../../shared/asesor.constants.js";
import type { IncomingMessageContext, StepOutcome } from "../../types/incomingMessage.types.js";
import { HANDLED, NEXT, handledIf, mainMenuHandled, sendOpts } from "./stepHelpers.js";

/** Grupo 2 (E7): solo aplica con la conversación en ASESOR_STAGE. */
export async function asesorStep(context: IncomingMessageContext): Promise<StepOutcome> {
  if (context.conversation.stage !== ASESOR_STAGE) return NEXT;
  const { text, interactiveBtnId } = context.content;
  const result = await handleAsesorFlow({ text, interactiveBtnId, exitCandidate: context.signals.exitCandidate });
  // Mismo orden que antes: menú principal → FAQ → atendido.
  if (result.goToMainMenu) return mainMenuHandled(context);
  if (result.goToFaqMenu) {
    await sendFaqMenu({ waId: context.waId, page: 1, opts: sendOpts(context) });
    return HANDLED;
  }
  return handledIf({ acted: result.handled });
}
