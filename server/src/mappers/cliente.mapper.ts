// Lecturas puras del flujo de cliente (sin BD ni envío): `slots.cliente` tal como viene de la conversación y la
// respuesta del cliente a "¿Tu nombre es …?".
import { clienteSlotsSchema } from "../schemas/clienteSlots.schema.js";
import { CLIENTE_BUTTON_IDS, CLIENTE_NO_WORDS, CLIENTE_SLOT_KEY, CLIENTE_YES_WORDS } from "../shared/cliente.constants.js";
import type { ConversationSlots } from "../shared/slots.types.js";
import type {
  ClienteNameAnswer,
  ClienteNameAnswerInput,
  ClienteSlots,
  ClienteSlotsMergeInput,
  ClienteSlotsReadInput
} from "../types/cliente.types.js";
import { normalizeText } from "../utils/normalize.js";

/**
 * `slots.cliente` con solo los campos que el flujo conoce y del tipo correcto (`clienteSlotsSchema`); lo que falte o
 * venga con otro tipo se descarta, campo por campo. Si no es un objeto, no hay nada guardado.
 */
export function readClienteSlots(input: ClienteSlotsReadInput): ClienteSlots {
  const parsed = clienteSlotsSchema.safeParse(input.slots[CLIENTE_SLOT_KEY]);
  if (!parsed.success) return {};
  const { attempts, numeroCredito, nombre, purpose, replacesPending } = parsed.data;
  return {
    ...(attempts !== undefined && { attempts }),
    ...(numeroCredito !== undefined && { numeroCredito }),
    ...(nombre !== undefined && { nombre }),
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

/** Respuesta a "¿Tu nombre es …?": los botones Sí/No o, por texto, "sí"/"no" escrito (rareza #7). `null` si no es ninguna. */
export function toNameAnswer(input: ClienteNameAnswerInput): ClienteNameAnswer | null {
  if (input.interactiveBtnId === CLIENTE_BUTTON_IDS.NAME_YES) return "SI";
  if (input.interactiveBtnId === CLIENTE_BUTTON_IDS.NAME_NO) return "NO";
  if (input.type === "interactive") return null;

  const written = normalizeText(input.text);
  if (CLIENTE_YES_WORDS.includes(written)) return "SI";
  return CLIENTE_NO_WORDS.includes(written) ? "NO" : null;
}
