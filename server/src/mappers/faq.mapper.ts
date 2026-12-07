// Piezas puras del menú de preguntas frecuentes: el stage de cada página y qué intención responde cada botón de tema.
import {
  FAQ_ABOUT_US_BUTTON_ID,
  FAQ_AMOUNTS_BUTTON_ID,
  FAQ_HOW_IT_WORKS_BUTTON_ID,
  FAQ_REQUIREMENTS_BUTTON_ID
} from "../shared/faq.constants.js";
import type { ConversationStage } from "../shared/conversation.types.js";
import { FAQ_MENU_STAGE_PREFIX } from "../shared/navigation.constants.js";
import type { FaqMenuPageInput, FaqTopicButtonInput, FaqTopicIntentMap, FaqTopicReplyInput } from "../types/faq.types.js";

/** Intención que responde cada botón de tema del menú (los de página y "Atrás" no son tema). */
const FAQ_TOPIC_INTENTS: FaqTopicIntentMap = new Map([
  [FAQ_REQUIREMENTS_BUTTON_ID, "REQUISITOS"],
  [FAQ_AMOUNTS_BUTTON_ID, "MONTOS_PLAZOS"],
  [FAQ_HOW_IT_WORKS_BUTTON_ID, "EXPLICACION"],
  [FAQ_ABOUT_US_BUTTON_ID, "CONFIANZA"]
] as const);

/** Stage con que se guarda la conversación al mostrar esa página del menú (`FAQ_MENU:1` o `FAQ_MENU:2`). */
export function faqMenuStage(input: FaqMenuPageInput): ConversationStage {
  return `${FAQ_MENU_STAGE_PREFIX}:${input.page}`;
}

/** Intención del tema que eligió el cliente, o `null` si el botón no es un tema del menú (o no tocó botón). */
export function faqTopicIntent(input: FaqTopicButtonInput): FaqTopicReplyInput["intent"] | null {
  const { interactiveBtnId } = input;
  if (interactiveBtnId === undefined) return null;
  return FAQ_TOPIC_INTENTS.get(interactiveBtnId) ?? null;
}
