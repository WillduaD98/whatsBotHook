// Flujo de FAQ (preguntas frecuentes): menú de dos páginas y respuesta a cada tema, seguida de los botones para
// volver al menú de dudas o al menú inicial. Los envíos se guardan en el historial con el messageId de Meta.
import { faqMenuStage, faqTopicIntent } from "../mappers/faq.mapper.js";
import { updateConversationState } from "../services/context.service.js";
import { buildReply } from "../services/router.service.js";
import {
  FAQ_AFTER_TOPIC_BUTTONS,
  FAQ_BACK_BUTTON_ID,
  FAQ_MENU_BODY_TEXT,
  FAQ_MENU_FIRST_PAGE_BUTTONS,
  FAQ_MENU_INTENT,
  FAQ_MENU_SECOND_PAGE_BUTTONS,
  FAQ_MORE_BUTTON_ID
} from "../shared/faq.constants.js";
import { NEXT_STEP_QUESTION_TEXT } from "../shared/navigation.constants.js";
import type { FaqFlowInput, FaqTopicReplyInput, SendFaqMenuInput } from "../types/faq.types.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type { SendOptions } from "../types/whatsapp.types.js";
import { sendButtonsAndLog, sendTextAndLog } from "./_shared.js";

/** Manda la página del menú de preguntas frecuentes y guarda la conversación en su stage (`FAQ_MENU:1` o `:2`). */
export async function sendFaqMenu(input: SendFaqMenuInput): Promise<void> {
  const { waId, page, opts } = input;
  const buttons = page === 1 ? FAQ_MENU_FIRST_PAGE_BUTTONS : FAQ_MENU_SECOND_PAGE_BUTTONS;
  await sendButtonsAndLog({ waId, body: FAQ_MENU_BODY_TEXT, buttons, opts });
  await updateConversationState({ waId, patch: { stage: faqMenuStage({ page }), lastIntent: FAQ_MENU_INTENT } });
}

/** Respuesta a un tema: guarda la intención, manda su texto y luego los botones de siguiente paso. */
async function answerFaqTopic(input: FaqTopicReplyInput): Promise<void> {
  const { waId, intent, opts } = input;
  await updateConversationState({ waId, patch: { lastIntent: intent } });
  await sendTextAndLog({ waId, text: buildReply({ intent }), opts });
  await sendButtonsAndLog({ waId, body: NEXT_STEP_QUESTION_TEXT, buttons: FAQ_AFTER_TOPIC_BUTTONS, opts });
}

/**
 * Máquina de estados de FAQ_MENU:*. "Más ➜" y "⬅ Atrás" cambian de página; un tema responde; un texto (no botón)
 * repite la página en la que va. Devuelve `{ handled: false }` si nada aplica (la escalera sigue bajando).
 */
export async function handleFaqFlow(input: FaqFlowInput): Promise<FlowStepResult> {
  const { waId, stage, type, interactiveBtnId } = input;
  const opts: SendOptions = { senderPhoneNumberId: input.senderPhoneNumberId };

  if (interactiveBtnId === FAQ_MORE_BUTTON_ID) {
    await sendFaqMenu({ waId, page: 2, opts });
    return { handled: true };
  }
  if (interactiveBtnId === FAQ_BACK_BUTTON_ID) {
    await sendFaqMenu({ waId, page: 1, opts });
    return { handled: true };
  }
  const intent = faqTopicIntent({ interactiveBtnId });
  if (intent) {
    await answerFaqTopic({ waId, intent, opts });
    return { handled: true };
  }
  if (type !== "interactive") {
    await sendFaqMenu({ waId, page: stage === faqMenuStage({ page: 2 }) ? 2 : 1, opts });
    return { handled: true };
  }
  return { handled: false };
}
