// Grupo 8 de la escalera (spec-02 inventario E29–E35): la intención del texto decide. Siempre termina: si nada más
// aplica, responde con buildReply (E35). E33 (intent FAQ_MENU) se quitó: detectIntent nunca devuelve FAQ_MENU (código
// muerto). E30 ahora es la intención SOLICITUD, que lleva al flujo de prospectos (spec-12; reemplaza a la
// pre-solicitud vieja).
import { sendButtonsAndLog, sendTextAndLog } from "../../flows/_shared.js";
import { enterAsesor } from "../../flows/asesor.flow.js";
import { sendMainMenu } from "../../flows/mainMenu.flow.js";
import { enterProspectFlow } from "../../flows/prospect.flow.js";
import { isInBotFlow } from "../../mappers/incomingMessage.mapper.js";
import { ASESOR_INTENT } from "../../shared/asesor.constants.js";
import { INTENT_NEXT_STEP_BUTTONS, NEXT_STEP_QUESTION_TEXT, UNKNOWN_INTENT_TEXT } from "../../shared/navigation.constants.js";
import type { IncomingMessageContext, IntentReplyInput, StepOutcome } from "../../types/incomingMessage.types.js";
import { findClienteCreditoByWaId } from "../clienteCredito.service.js";
import { updateConversationState } from "../context.service.js";
import { buildReply, detectIntent } from "../router.service.js";
import { HANDLED, mainMenuHandled, sendOpts } from "./stepHelpers.js";

/** E35: respuesta informativa de la intención; fuera del flujo de prospectos, además los botones de siguiente paso. */
async function replyWithIntent(input: IntentReplyInput): Promise<StepOutcome> {
  const { context, intent } = input;
  const opts = sendOpts(context);
  await sendTextAndLog({ waId: context.waId, text: buildReply(intent), opts });
  await updateConversationState(context.waId, { lastIntent: intent });
  if (!isInBotFlow({ stage: context.conversation.stage })) {
    await sendButtonsAndLog({ waId: context.waId, body: NEXT_STEP_QUESTION_TEXT, buttons: INTENT_NEXT_STEP_BUTTONS, opts });
  }
  return HANDLED;
}

/** E31, E32, E34 y E35: lo que decide la intención una vez descartados el paso con una persona y solicitar. */
async function answerIntent(input: IntentReplyInput): Promise<StepOutcome> {
  const { context, intent } = input;
  if (intent === "SALUDO") return mainMenuHandled(context);
  if (intent === "UNKNOWN" && !isInBotFlow({ stage: context.conversation.stage })) {
    await sendTextAndLog({ waId: context.waId, text: UNKNOWN_INTENT_TEXT, opts: sendOpts(context) });
    await sendMainMenu({ waId: context.waId, phoneNumberId: context.phoneNumberId });
    return HANDLED;
  }
  return replyWithIntent({ context, intent });
}

/** El que escribe es un cliente registrado (tiene crédito ligado a su teléfono). */
async function isRegisteredClient(context: IncomingMessageContext): Promise<boolean> {
  return (await findClienteCreditoByWaId({ waId: context.waId })) !== null;
}

/**
 * E29: pide hablar con una persona. Solo un cliente registrado pasa con la persona; un no cliente entra a la
 * bienvenida del flujo de prospectos (WD, 2026-12-04, spec-11).
 */
async function askedForPerson(context: IncomingMessageContext): Promise<StepOutcome> {
  if (await isRegisteredClient(context)) await enterAsesor({ waId: context.waId, sendOptions: sendOpts(context) });
  else await enterProspectFlow({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
}

/**
 * E30: pide solicitar ("solicitud", "aplicar", "verificación"…). Un no cliente entra a la bienvenida del flujo de
 * prospectos; un cliente va al menú principal (WD, 2026-12-04, spec-12).
 */
async function askedToApply(context: IncomingMessageContext): Promise<StepOutcome> {
  if (await isRegisteredClient(context)) return mainMenuHandled(context);
  await enterProspectFlow({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
}

/** Grupo 8 (E29–E32, E34, E35), en el orden del inventario. */
export async function intentsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  const intent = detectIntent(context.content.text);
  if (intent === ASESOR_INTENT) return askedForPerson(context);
  if (intent === "SOLICITUD") return askedToApply(context);
  return answerIntent({ context, intent });
}
