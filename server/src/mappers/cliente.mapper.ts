// Lecturas puras del flujo de cliente (sin BD ni envío): `slots.cliente` tal como viene de la conversación.
import { clienteSlotsSchema } from "../schemas/clienteSlots.schema.js";
import { CLIENTE_SLOT_KEY } from "../shared/cliente.constants.js";
import type { ConversationSlots } from "../types/slots.types.js";
import type { ClienteSlots, ClienteSlotsMergeInput, ClienteSlotsReadInput } from "../types/cliente.types.js";

/**
 * `slots.cliente` con solo los campos que el flujo conoce y del tipo correcto (`clienteSlotsSchema`); lo que falte o
 * venga con otro tipo se descarta, campo por campo. Si no es un objeto, no hay nada guardado.
 */
export function readClienteSlots(input: ClienteSlotsReadInput): ClienteSlots {
  const parsed = clienteSlotsSchema.safeParse(input.slots[CLIENTE_SLOT_KEY]);
  if (!parsed.success) return {};
  const { numeroCredito, purpose, replacesPending } = parsed.data;
  return {
    ...(numeroCredito !== undefined && { numeroCredito }),
    ...(purpose !== undefined && { purpose }),
    ...(replacesPending !== undefined && { replacesPending })
  };
}

/**
 * `slots.cliente` sin la marca de "Reenviar comprobante" (se limpia al recibir el comprobante). Reusa la lectura de
 * `readClienteSlots`, que solo conserva la marca si es `true`.
 */
export function clearReplacesPending(input: ClienteSlots): ClienteSlots {
  return readClienteSlots({ slots: { [CLIENTE_SLOT_KEY]: { ...input, replacesPending: false } } });
}

/** Los slots de la conversación con el `slots.cliente` nuevo (los de otros flujos se conservan). */
export function mergeClienteSlots(input: ClienteSlotsMergeInput): ConversationSlots {
  return { ...input.baseSlots, [CLIENTE_SLOT_KEY]: input.cliente };
}
