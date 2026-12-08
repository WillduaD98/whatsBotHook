// Types de los slots de la conversación (`Conversation.slots`) que comparten los flujos. Solo types (§2).

/**
 * Slots de la conversación (`Conversation.slots`): lo que cada flujo guarda a medio camino, bajo su propia llave
 * (`cliente`, `renovacion`…). Valor libre por flujo: cada uno lee el suyo con su mapper.
 */
export type ConversationSlots = Record<string, unknown>;

/** Entrada de `withoutSlot`: los slots de la conversación y la llave del flujo que se limpia. */
export type SlotRemovalInput = {
  slots: ConversationSlots;
  key: string;
};
