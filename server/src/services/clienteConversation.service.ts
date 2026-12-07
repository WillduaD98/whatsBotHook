// Cambios a la conversación de un cliente que se disparan desde fuera del flujo de cliente (p. ej. cuando un asesor
// revisa su comprobante en el panel).
import { Conversation } from "../models/Conversation.js";
import { CLIENTE_SLOT_KEY, CLIENTE_STAGES } from "../shared/cliente.constants.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import type { ClienteConversationInput } from "../types/cliente.types.js";

/**
 * Saca la conversación de "comprobante en revisión" (vuelve a la atención libre y sin `slots.cliente`) para que el
 * cliente no quede atorado. Es una sola operación atómica que solo cambia la conversación si sigue en ese stage.
 * `true` si la cambió.
 */
export async function releasePendingReceipt(input: ClienteConversationInput): Promise<boolean> {
  const result = await Conversation.updateOne(
    { waId: input.waId, stage: CLIENTE_STAGES.RECEIPT_PENDING },
    {
      $set: { stage: CONVERSATION_START_STAGE, lastIntent: CONVERSATION_START_INTENT },
      $unset: { [`slots.${CLIENTE_SLOT_KEY}`]: "" }
    }
  );
  return result.modifiedCount > 0;
}
