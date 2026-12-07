// Grupo 5 de la escalera (spec-02 inventario E15–E18): palabras clave de texto ("cliente", "retomar", "regresar",
// "menú"). No aplican a media conversación del flujo de prospectos.
import { sendButtonsAndLog, sendTextAndLog } from "../../flows/_shared.js";
import { enterClienteMenu } from "../../flows/cliente.flow.js";
import { isInBotFlow } from "../../mappers/incomingMessage.mapper.js";
import { isResumeCommand, isReturnToMenuCommand } from "../../mappers/incomingText.mapper.js";
import { MENU_KEYWORD, NAV_MENU_BUTTON, RESUME_BUTTONS_BODY_TEXT, RESUME_TEXT } from "../../shared/navigation.constants.js";
import type { IncomingMessageContext, IncomingRule, StepOutcome } from "../../types/incomingMessage.types.js";
import { isClienteText } from "../../utils/textPatterns.js";
import { HANDLED, NEXT, mainMenuHandled, runRules, sendOpts } from "./stepHelpers.js";

/** E15: texto (no botón) que dice ser cliente → menú de cliente. */
const clienteKeyword: IncomingRule = async (context) => {
  const { type, text } = context.content;
  if (type === "interactive" || !isClienteText({ text })) return NEXT;
  await enterClienteMenu({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
};

/** E16: "retomar" → texto de retomar + botón Menú. */
const resumeKeyword: IncomingRule = async (context) => {
  if (!isResumeCommand({ text: context.signals.exitCandidate })) return NEXT;
  const opts = sendOpts(context);
  await sendTextAndLog({ waId: context.waId, text: RESUME_TEXT, opts });
  await sendButtonsAndLog({ waId: context.waId, body: RESUME_BUTTONS_BODY_TEXT, buttons: [NAV_MENU_BUTTON], opts });
  return HANDLED;
};

/** E17: "0" o una orden de regresar ("regresar", "regresar al menú"…) → menú principal. */
const returnToMenu: IncomingRule = async (context) =>
  isReturnToMenuCommand({ text: context.signals.exitCandidate }) ? mainMenuHandled(context) : NEXT;

/** E18: "menú" → menú principal. */
const menuKeyword: IncomingRule = async (context) =>
  context.signals.menuCandidate === MENU_KEYWORD ? mainMenuHandled(context) : NEXT;

/** Reglas del grupo 5, en el orden del inventario (E15–E18). */
const KEYWORD_RULES: readonly IncomingRule[] = [clienteKeyword, resumeKeyword, returnToMenu, menuKeyword];

/** Grupo 5 (E15–E18), en el orden del inventario; fuera del flujo de prospectos. */
export async function keywordsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  if (isInBotFlow({ stage: context.conversation.stage })) return NEXT;
  return runRules({ context, rules: KEYWORD_RULES });
}
