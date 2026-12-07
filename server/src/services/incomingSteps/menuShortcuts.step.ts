// Grupo 7 de la escalera (spec-02 inventario E23–E28): botones del menú principal, textos que piden usar los
// botones, la entrada al flujo de prospectos (incluye el botón "Quiero un crédito" del menú) y el flujo de prospectos
// en curso (spec-11 y spec-12). E24 se eliminó con el onboarding viejo (spec-12).
import { sendTextAndLog } from "../../flows/_shared.js";
import { sendFaqMenu } from "../../flows/faq.flow.js";
import { sendMainMenu } from "../../flows/mainMenu.flow.js";
import { enterProspectFlow, handleProspectFlow } from "../../flows/prospect.flow.js";
import { asksForInformation, isInBotFlow } from "../../mappers/incomingMessage.mapper.js";
import { SOLO_TEXT_IGNORED_MAX_LENGTH } from "../../shared/limits.constants.js";
import { MENU_FAQ_BUTTON_ID, USE_MENU_BUTTONS_TEXT } from "../../shared/navigation.constants.js";
import { PROSPECT_STAGE } from "../../shared/prospect.constants.js";
import { APPLY_MENU_BUTTON } from "../../shared/prospectMessages.constants.js";
import type { IncomingMessageContext, IncomingRule, StepOutcome } from "../../types/incomingMessage.types.js";
import { isUnsignedInteger, startsWithSoloWord } from "../../utils/textPatterns.js";
import { HANDLED, NEXT, resolveFlowResult, runRules, sendOpts } from "./stepHelpers.js";

/** E25–E26: pide usar los botones y manda el menú principal. */
async function askToUseButtons(context: IncomingMessageContext): Promise<StepOutcome> {
  await sendTextAndLog({ waId: context.waId, text: USE_MENU_BUTTONS_TEXT, opts: sendOpts(context) });
  await sendMainMenu({ waId: context.waId, phoneNumberId: context.phoneNumberId });
  return HANDLED;
}

/** E25: fuera del flujo de prospectos, texto (no botón) de solo dígitos ("1", "8000"). */
const digitsOnly: IncomingRule = async (context) => {
  const { stage } = context.conversation;
  const onlyDigits = isUnsignedInteger({ text: context.signals.menuCandidateCompact });
  if (isInBotFlow({ stage }) || context.content.type === "interactive" || !onlyDigits) return NEXT;
  return askToUseButtons(context);
};

/** E26: fuera del flujo de prospectos, texto que empieza con la palabra "solo" y es más largo que "solo" sola. */
const soloPrefix: IncomingRule = async (context) => {
  const { menuCandidate } = context.signals;
  const startsWithSolo = startsWithSoloWord({ text: menuCandidate });
  if (isInBotFlow({ stage: context.conversation.stage }) || !startsWithSolo || menuCandidate.length <= SOLO_TEXT_IGNORED_MAX_LENGTH) {
    return NEXT;
  }
  return askToUseButtons(context);
};

/**
 * E27: palabra de campaña (spec-06, ASESOR incluida para todos: WD 2026-12-04), un texto con "información" o el botón
 * "Quiero un crédito" del menú (spec-12) → flujo de prospectos (spec-11): a media conversación repite la pregunta en
 * la que va; si no, empieza con la bienvenida.
 */
const prospectTrigger: IncomingRule = async (context) => {
  const asksToApply =
    context.signals.campaignKeyword !== null ||
    asksForInformation({ text: context.signals.menuCandidate }) ||
    context.content.interactiveBtnId === APPLY_MENU_BUTTON.id;
  if (!asksToApply) return NEXT;
  await enterProspectFlow({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
};

/** E28: la conversación va en el flujo de prospectos → handleProspectFlow. */
const prospectFlow: IncomingRule = async (context) => {
  if (context.conversation.stage !== PROSPECT_STAGE) return NEXT;
  const { type, text, interactiveBtnId } = context.content;
  const result = await handleProspectFlow({
    waId: context.waId,
    opts: sendOpts(context),
    reply: { type, text, buttonId: interactiveBtnId, mediaUrl: context.mediaUrl }
  });
  return resolveFlowResult({ context, result });
};

/** Reglas del grupo 7 después de E23, en el orden del inventario (E25–E28). */
const MENU_SHORTCUT_RULES: readonly IncomingRule[] = [digitsOnly, soloPrefix, prospectTrigger, prospectFlow];

/** Grupo 7 (E23, E25–E28), en el orden del inventario. */
export async function menuShortcutsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  // E23: botón "Tengo dudas" → menú de preguntas frecuentes.
  if (context.content.interactiveBtnId === MENU_FAQ_BUTTON_ID) {
    await sendFaqMenu({ waId: context.waId, page: 1, opts: sendOpts(context) });
    return HANDLED;
  }
  return runRules({ context, rules: MENU_SHORTCUT_RULES });
}
