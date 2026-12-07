// Helpers puros sobre los slots de la conversación (`Conversation.slots`), compartidos por los flujos que guardan su
// estado en una llave propia (`cliente`, `renovacion`…).
import type { SlotRemovalInput } from "../shared/slots.types.js";

/** Los slots sin la llave de un flujo (al salir de él), conservando los de los demás flujos. */
export function withoutSlot(input: SlotRemovalInput): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input.slots).filter(([key]) => key !== input.key));
}
