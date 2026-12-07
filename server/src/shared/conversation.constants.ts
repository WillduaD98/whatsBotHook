// Valores de la conversación del bot que comparten varios flujos: cómo queda una conversación cuando sale de un flujo
// y vuelve a la atención libre del bot. Son valores guardados en `Conversation` y no cambian.

/** Stage de la conversación libre (fuera de cualquier flujo): con él la escalera atiende como bot normal. */
export const CONVERSATION_START_STAGE = "start";

/** Última intención con que se guarda una conversación que vuelve a la atención libre (saludo / menú inicial). */
export const CONVERSATION_START_INTENT = "SALUDO";
