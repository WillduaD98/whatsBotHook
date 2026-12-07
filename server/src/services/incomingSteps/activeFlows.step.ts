// Grupo 4 de la escalera (spec-02 inventario E12–E14): la conversación va a medio flujo de Renovación, Cliente
// o FAQ y ese flujo atiende el mensaje. Si el flujo no lo atiende, la escalera sigue bajando.
import { handleClienteFlow } from "../../flows/cliente.flow.js";
import { handleFaqFlow } from "../../flows/faq.flow.js";
import { handleRenewalFlow } from "../../flows/renovacion.flow.js";
import { CLIENTE_STAGE_PREFIX } from "../../shared/cliente.constants.js";
import { FAQ_MENU_STAGE_PREFIX } from "../../shared/navigation.constants.js";
import { RENEWAL_STAGE_PREFIX } from "../../shared/renovacion.constants.js";
import type { IncomingMessageContext, IncomingRule, StepOutcome } from "../../types/incomingMessage.types.js";
import { NEXT, handledIf, resolveFlowResult, runRules } from "./stepHelpers.js";

/** E12: stage `RENOVACION:*` → handleRenewalFlow. */
const renewalFlow: IncomingRule = async (context) => {
  const { stage, slots } = context.conversation;
  if (!stage.startsWith(RENEWAL_STAGE_PREFIX)) return NEXT;
  const { type, text, interactiveBtnId } = context.content;
  const result = await handleRenewalFlow({
    waId: context.waId, stage, type, text, interactiveBtnId, slots, senderPhoneNumberId: context.phoneNumberId
  });
  return resolveFlowResult({ context, result });
};

/** E13: stage `CLIENTE:*` → handleClienteFlow (con la media del mensaje). */
const clienteFlow: IncomingRule = async (context) => {
  const { stage, slots } = context.conversation;
  if (!stage.startsWith(CLIENTE_STAGE_PREFIX)) return NEXT;
  const { type, text, interactiveBtnId, mimeType } = context.content;
  const result = await handleClienteFlow({
    waId: context.waId,
    stage,
    type,
    text,
    interactiveBtnId,
    slots,
    senderPhoneNumberId: context.phoneNumberId,
    mediaUrl: context.mediaUrl,
    mimeType
  });
  return resolveFlowResult({ context, result });
};

/** E14: stage `FAQ_MENU*` → handleFaqFlow. */
const faqFlow: IncomingRule = async (context) => {
  const { stage } = context.conversation;
  if (!stage.startsWith(FAQ_MENU_STAGE_PREFIX)) return NEXT;
  const { type, interactiveBtnId } = context.content;
  const result = await handleFaqFlow({ waId: context.waId, stage, type, interactiveBtnId, senderPhoneNumberId: context.phoneNumberId });
  return handledIf({ acted: result.handled });
};

/** Reglas del grupo 4, en el orden del inventario (E12–E14). */
const ACTIVE_FLOW_RULES: readonly IncomingRule[] = [renewalFlow, clienteFlow, faqFlow];

/** Grupo 4 (E12–E14), en el orden del inventario. */
export async function activeFlowsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  return runRules({ context, rules: ACTIVE_FLOW_RULES });
}
