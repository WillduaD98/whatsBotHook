// Types del flujo de preguntas frecuentes (FAQ): la página del menú, la entrada para mandarlo, la de la máquina de
// estados FAQ_MENU:* y la de la respuesta a un tema. Solo types (§2).
import type { Intent } from "../services/router.service.js";
import type { ConversationStage } from "../shared/conversation.types.js";
import type { BusinessPhoneNumberId, SendOptions, WaId } from "../shared/whatsapp.types.js";
import type { ButtonId, IncomingContent } from "./incomingMessage.types.js";

/** Página del menú de preguntas frecuentes: 1 (Requisitos, Montos, Más) o 2 (¿Cómo funciona?, ¿Quiénes somos?, Atrás). */
export type FaqMenuPage = 1 | 2;

/** Entrada de `faqMenuStage`: la página del menú. */
export type FaqMenuPageInput = {
  page: FaqMenuPage;
};

/** Entrada de `sendFaqMenu`: a quién, qué página y desde qué número del negocio. */
export type SendFaqMenuInput = FaqMenuPageInput & {
  waId: WaId;
  opts?: SendOptions | undefined;
};

/** Entrada de `handleFaqFlow`: el mensaje con la conversación en un stage `FAQ_MENU:*`. */
export type FaqFlowInput = {
  waId: WaId;
  stage: ConversationStage;
  type: IncomingContent["type"];
  interactiveBtnId?: ButtonId | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/** Entrada de `faqTopicIntent`: el botón que tocó el cliente, si tocó uno. */
export type FaqTopicButtonInput = Pick<IncomingContent, "interactiveBtnId">;

/** Intención que responde cada botón de tema del menú, por id de botón. */
export type FaqTopicIntentMap = ReadonlyMap<ButtonId, Intent>;

/** Entrada de `answerFaqTopic`: a quién, la intención del tema elegido y desde qué número del negocio. */
export type FaqTopicReplyInput = {
  waId: WaId;
  intent: Intent;
  opts: SendOptions;
};
