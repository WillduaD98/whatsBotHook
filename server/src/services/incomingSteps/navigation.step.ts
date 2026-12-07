// Grupo 3 de la escalera (spec-02 inventario E8–E11): botones de navegación del bot y el texto "renovar".
// Va después de ASESOR: con asesor, escribir "renovar" lo ve el asesor.
import { enterClienteMenu } from "../../flows/cliente.flow.js";
import { sendFaqMenu } from "../../flows/faq.flow.js";
import { enterRenewal } from "../../flows/renovacion.flow.js";
import { renewalEntryFromMessage } from "../../mappers/pilotoBoton.mapper.js";
import { NAV_FAQ_BUTTON_ID, NAV_MENU_BUTTON_ID } from "../../shared/navigation.constants.js";
import type { IncomingMessageContext, IncomingRule, StepOutcome } from "../../types/incomingMessage.types.js";
import { CLIENTE_SOY_BUTTON } from "../whatsapp.service.js";
import { HANDLED, NEXT, mainMenuHandled, runRules, sendOpts, tappedButtonText } from "./stepHelpers.js";

/** E8: botón "Menú" (NAV_MENU) → menú principal. */
const navMenu: IncomingRule = async (context) =>
  context.content.interactiveBtnId === NAV_MENU_BUTTON_ID ? mainMenuHandled(context) : NEXT;

/** E9: botón NAV_FAQ → menú de preguntas frecuentes (página 1). */
const navFaq: IncomingRule = async (context) => {
  if (context.content.interactiveBtnId !== NAV_FAQ_BUTTON_ID) return NEXT;
  await sendFaqMenu({ waId: context.waId, page: 1, opts: sendOpts(context) });
  return HANDLED;
};

/** E10: botón "Soy cliente" (CLIENTE_SOY) → menú de cliente. */
const iAmClientButton: IncomingRule = async (context) => {
  if (context.content.interactiveBtnId !== CLIENTE_SOY_BUTTON.id) return NEXT;
  await enterClienteMenu({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
};

/** E11: texto "renovar" → flujo de renovación. */
const renewalText: IncomingRule = async (context) => {
  const { type, text } = context.content;
  if (renewalEntryFromMessage({ type, buttonText: tappedButtonText(context), text }) !== "TEXT") return NEXT;
  await enterRenewal({
    waId: context.waId,
    entry: "TEXT",
    slots: context.conversation.slots,
    senderPhoneNumberId: context.phoneNumberId
  });
  return HANDLED;
};

/** Reglas del grupo 3, en el orden del inventario (E8–E11). */
const NAVIGATION_RULES: readonly IncomingRule[] = [navMenu, navFaq, iAmClientButton, renewalText];

/** Grupo 3 (E8–E11), en el orden del inventario. */
export async function navigationStep(context: IncomingMessageContext): Promise<StepOutcome> {
  return runRules({ context, rules: NAVIGATION_RULES });
}
