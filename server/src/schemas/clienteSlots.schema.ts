// Schema de Zod de `Conversation.slots.cliente` (§17): es un objeto libre en BD, así que se lee sin confiar en su
// forma. Las llaves son las que ya están guardadas y no cambian. Los intentos y el nombre que guardaban las
// conversaciones viejas ya no se leen (spec-48: los intentos viven en Mongo y el nombre ya no se muestra).
import { z } from "zod";
import { CLIENTE_PURPOSES } from "../shared/cliente.constants.js";

/**
 * Estado del flujo de cliente, revisado campo por campo: lo que falte o venga con otro tipo (conversaciones viejas o
 * datos dañados) se descarta sin perder los demás campos; una llave que ya no se usa se descarta. La marca de
 * "Reenviar comprobante" solo cuenta si es `true`.
 */
export const clienteSlotsSchema = z.object({
  numeroCredito: z.string().optional().catch(undefined),
  purpose: z.enum(CLIENTE_PURPOSES).optional().catch(undefined),
  replacesPending: z.literal(true).optional().catch(undefined)
});
