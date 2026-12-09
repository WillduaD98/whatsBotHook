// Grupo 8 de la escalera (spec-02 inventario E30–E35; E29, pedir una persona, pasó al grupo de atención E7 en spec-14
// A4a): la intención del texto decide. Siempre termina: si nada más
// aplica, responde con buildReply (E35). E33 (intent FAQ_MENU) se quitó: detectIntent nunca devuelve FAQ_MENU (código
// muerto). E30 ahora es la intención SOLICITUD, que lleva al flujo de prospectos (spec-12; reemplaza a la
// pre-solicitud vieja). El "no te entendí" cuenta los seguidos: al 3.º ofrece el teléfono y la atención (spec-14 A4a).
// Antes del "no te entendí" a un texto, la IA elige un destino de una lista cerrada y se reutiliza su acción (spec-23).
import { sendButtonsAndLog, sendTextAndLog } from "../../flows/_shared.js";
import { enterAttention, sendUnknownEscalation } from "../../flows/attention.flow.js";
import { sendMainMenu } from "../../flows/mainMenu.flow.js";
import { handlePilotoPaymentButton } from "../../flows/pilotoPago.flow.js";
import { enterProspectFlow } from "../../flows/prospect.flow.js";
import { isInBotFlow } from "../../mappers/incomingMessage.mapper.js";
import { detectIntent } from "../../mappers/intent.mapper.js";
import { AI_ROUTE_INTENTS } from "../../shared/aiRouter.constants.js";
import { MAX_CONSECUTIVE_UNKNOWN } from "../../shared/limits.constants.js";
import { INTENT_NEXT_STEP_BUTTONS, NEXT_STEP_QUESTION_TEXT, UNKNOWN_INTENT_TEXT } from "../../shared/navigation.constants.js";
import type { AiRoute, AiRouteAction, InfoRouteActionInput, PaymentRouteActionInput } from "../../types/aiRouter.types.js";
import type { IncomingMessageContext, IntentReplyInput, StepOutcome } from "../../types/incomingMessage.types.js";
import { routeUnknownText } from "../aiRouter.service.js";
import { registerUnknownMessage } from "../attention.service.js";
import { findClienteCreditoByWaId } from "../clienteCredito.service.js";
import { updateConversationState } from "../context.service.js";
import { buildReply } from "../router.service.js";
import { HANDLED, HANDLED_UNKNOWN, mainMenuHandled, sendOpts } from "./stepHelpers.js";

/** E35: respuesta informativa de la intención; fuera del flujo de prospectos, además los botones de siguiente paso. */
async function replyWithIntent(input: IntentReplyInput): Promise<StepOutcome> {
  const { context, intent } = input;
  const opts = sendOpts(context);
  await sendTextAndLog({ waId: context.waId, text: buildReply({ intent }), opts });
  await updateConversationState({ waId: context.waId, patch: { lastIntent: intent } });
  if (!isInBotFlow({ stage: context.conversation.stage })) {
    await sendButtonsAndLog({ waId: context.waId, body: NEXT_STEP_QUESTION_TEXT, buttons: INTENT_NEXT_STEP_BUTTONS, opts });
  }
  return HANDLED;
}

/**
 * "No te entendí" fuera de un flujo: suma uno a los seguidos. Al 1.º y al 2.º, como siempre (aviso y menú principal,
 * sin reiniciar el contador). Al 3.º ofrece el teléfono y la atención personalizada y termina como atendido, lo que
 * reinicia el contador: el 6.º vuelve a ofrecerla (WD 2026-12-07).
 */
async function answerUnknown(context: IncomingMessageContext): Promise<StepOutcome> {
  const opts = sendOpts(context);
  const unknownCount = await registerUnknownMessage({ waId: context.waId });
  if (unknownCount >= MAX_CONSECUTIVE_UNKNOWN) {
    await sendUnknownEscalation({ waId: context.waId, opts });
    return HANDLED;
  }
  await sendTextAndLog({ waId: context.waId, text: UNKNOWN_INTENT_TEXT, opts });
  await sendMainMenu({ waId: context.waId, phoneNumberId: context.phoneNumberId });
  return HANDLED_UNKNOWN;
}

/** El que escribe es un cliente registrado (tiene crédito ligado a su teléfono). */
async function isRegisteredClient(context: IncomingMessageContext): Promise<boolean> {
  return (await findClienteCreditoByWaId({ waId: context.waId })) !== null;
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

/** Destino de pago de la IA: lo mismo que el botón de pago de las plantillas (spec-23, decisión 2). */
function paymentRouteAction(input: PaymentRouteActionInput): AiRouteAction {
  const { button } = input;
  return async (context) => {
    const { waId, phoneNumberId: senderPhoneNumberId } = context;
    const { stage, slots } = context.conversation;
    await handlePilotoPaymentButton({ waId, button, stage, slots, senderPhoneNumberId });
    return HANDLED;
  };
}

/** Destino informativo de la IA: la misma respuesta que si la regla hubiera entendido la intención. */
function infoRouteAction(input: InfoRouteActionInput): AiRouteAction {
  return (context) => replyWithIntent({ context, intent: AI_ROUTE_INTENTS[input.route] });
}

/**
 * Lo que hace el bot con cada destino de la IA (spec-23), siempre con funciones que ya existen (§6). Todo destino
 * menos NO_SE termina en HANDLED, que reinicia el contador de "no te entendí" (incomingMessage.service).
 */
const AI_ROUTE_ACTIONS: Readonly<Record<AiRoute, AiRouteAction>> = {
  QUIERO_CREDITO: askedToApply,
  REQUISITOS: infoRouteAction({ route: "REQUISITOS" }),
  MONTOS_PLAZOS: infoRouteAction({ route: "MONTOS_PLAZOS" }),
  COMO_FUNCIONA: infoRouteAction({ route: "COMO_FUNCIONA" }),
  CONFIANZA: infoRouteAction({ route: "CONFIANZA" }),
  HORARIOS: infoRouteAction({ route: "HORARIOS" }),
  SUCURSAL: infoRouteAction({ route: "SUCURSAL" }),
  DATOS_PAGO: paymentRouteAction({ button: "DATOS_PAGO" }),
  YA_PAGUE: paymentRouteAction({ button: "YA_PAGUE" }),
  ATENCION: async (context) => {
    await enterAttention({ waId: context.waId, sendOptions: sendOpts(context) });
    return HANDLED;
  },
  SALUDO: mainMenuHandled,
  NO_SE: answerUnknown
};

/**
 * Texto fuera de un flujo que las reglas no entendieron (spec-23): antes del "no te entendí", la IA elige un destino
 * de la lista cerrada. Lo que no es texto, o un NO_SE (apagada, tope, falla), es el "no te entendí" de siempre.
 */
async function answerUnknownText(context: IncomingMessageContext): Promise<StepOutcome> {
  if (context.content.type !== "text") return answerUnknown(context);
  const route = await routeUnknownText({ waId: context.waId, text: context.content.text });
  return AI_ROUTE_ACTIONS[route](context);
}

/** E31, E32, E34 y E35: lo que decide la intención una vez descartado solicitar. */
async function answerIntent(input: IntentReplyInput): Promise<StepOutcome> {
  const { context, intent } = input;
  if (intent === "SALUDO") return mainMenuHandled(context);
  if (intent === "UNKNOWN" && !isInBotFlow({ stage: context.conversation.stage })) return answerUnknownText(context);
  return replyWithIntent({ context, intent });
}

/** Grupo 8 (E30–E32, E34, E35), en el orden del inventario. */
export async function intentsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  const intent = detectIntent({ text: context.content.text });
  if (intent === "SOLICITUD") return askedToApply(context);
  return answerIntent({ context, intent });
}
