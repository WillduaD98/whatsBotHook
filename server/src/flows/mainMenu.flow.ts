// Menú principal del bot (spec-02 Fase 2). Lo usan muchos grupos de la escalera de services/incomingSteps: reinicia la
// conversación a la atención libre y manda los botones de inicio.
import { updateConversationState } from "../services/context.service.js";
import { CLIENTE_SOY_BUTTON } from "../services/whatsapp.service.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { MAIN_MENU_BODY_TEXT, MAIN_MENU_FAQ_BUTTON } from "../shared/navigation.constants.js";
import { APPLY_MENU_BUTTON } from "../shared/prospectMessages.constants.js";
import type { MainMenuInput } from "../types/incomingMessage.types.js";
import type { MenuButton } from "../types/whatsapp.types.js";
import { sendButtonsAndLog } from "./_shared.js";

/** Botones del menú principal: preguntas frecuentes, "Soy cliente" y "Quiero un crédito" (spec-12). */
const MAIN_MENU_BUTTONS: readonly MenuButton[] = [MAIN_MENU_FAQ_BUTTON, CLIENTE_SOY_BUTTON, APPLY_MENU_BUTTON];

/**
 * Menú principal: reinicia la conversación (stage y última intención de inicio, sin slots ni oferta de suscripción
 * pendiente) y manda los botones "Tengo dudas", "Soy cliente" y "Quiero un crédito" por el número que recibió el mensaje.
 */
export async function sendMainMenu(input: MainMenuInput): Promise<void> {
  const { waId, phoneNumberId } = input;
  await updateConversationState(waId, {
    stage: CONVERSATION_START_STAGE,
    lastIntent: CONVERSATION_START_INTENT,
    slots: {},
    subscriptionOfferPending: false
  });
  await sendButtonsAndLog({
    waId,
    body: MAIN_MENU_BODY_TEXT,
    buttons: MAIN_MENU_BUTTONS,
    opts: { senderPhoneNumberId: phoneNumberId }
  });
}
