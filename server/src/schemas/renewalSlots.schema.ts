// Schema de Zod de `Conversation.slots.renovacion` (§17): es un objeto libre en BD, así que se lee sin confiar en su
// forma. Las llaves (`monto`, `plazoSemanas`) son las que ya están guardadas y no cambian.
import { z } from "zod";
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";

/**
 * Monto y plazo guardados a medio flujo, revisados campo por campo: uno que no es válido se descarta sin perder el
 * otro (si el plazo viene mal, se conserva el monto). El monto debe ser un número finito mayor que 0; el plazo, uno de
 * `PLAZOS_SEMANAS`.
 */
export const renewalSlotsLeanSchema = z.object({
  monto: z.number().positive().finite().optional().catch(undefined),
  plazoSemanas: z.literal([...PLAZOS_SEMANAS]).optional().catch(undefined)
});
