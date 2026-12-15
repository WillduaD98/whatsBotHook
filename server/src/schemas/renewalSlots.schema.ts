// Schema de Zod de `Conversation.slots.renovacion` (§17): es un objeto libre en BD, así que se lee sin confiar en su
// forma. Las llaves (`monto`, `plazoSemanas`) son las que ya están guardadas y no cambian; `citaId` es la cita a la
// que el cliente le cambia la fecha (spec-55 E3c).
import { z } from "zod";
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import { objectIdStringSchema } from "./common.schema.js";

/**
 * Monto y plazo guardados a medio flujo, revisados campo por campo: uno que no es válido se descarta sin perder el
 * otro (si el plazo viene mal, se conserva el monto). El monto debe ser un número finito mayor que 0; el plazo, uno de
 * `PLAZOS_SEMANAS`; la cita, un id de Mongo (el flujo la vuelve a buscar antes de usarla).
 */
export const renewalSlotsLeanSchema = z.object({
  monto: z.number().positive().finite().optional().catch(undefined),
  plazoSemanas: z.literal([...PLAZOS_SEMANAS]).optional().catch(undefined),
  citaId: objectIdStringSchema.optional().catch(undefined)
});
