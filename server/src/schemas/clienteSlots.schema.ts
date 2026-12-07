// Schema de Zod de `Conversation.slots.cliente` (§17): es un objeto libre en BD, así que se lee sin confiar en su
// forma. Las llaves son las que ya están guardadas y no cambian.
import { z } from "zod";
import { CLIENTE_PURPOSES } from "../shared/cliente.constants.js";

/**
 * Estado del flujo de cliente, revisado campo por campo: lo que falte o venga con otro tipo (conversaciones viejas o
 * datos dañados) se descarta sin perder los demás campos. La marca de "Reenviar comprobante" solo cuenta si es `true`.
 */
export const clienteSlotsSchema = z.object({
  attempts: z.number().optional().catch(undefined),
  numeroCredito: z.string().optional().catch(undefined),
  nombre: z.string().optional().catch(undefined),
  purpose: z.enum(CLIENTE_PURPOSES).optional().catch(undefined),
  replacesPending: z.literal(true).optional().catch(undefined)
});
