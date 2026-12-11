// Schema de Zod de lo que manda el panel al confirmar la visita de una solicitud (spec-12) o al reagendarla (spec-45).
// `z.object` descarta cualquier otra clave (lista blanca, §23 API3); el de reagendar la rechaza (`.strict()`). Que el
// día no haya pasado es regla nuestra y vive en el service.
import { z } from "zod";

/** Body de "Cita confirmada": el día de la visita en formato ISO, solo fecha (`YYYY-MM-DD`). */
export const prospectConfirmBodySchema = z.object({ visitDate: z.iso.date() });

/**
 * Body de "Reagendar" (spec-45): el mismo día que al confirmar, pero estricto (una clave de más → 400). `/confirm`
 * no cambia.
 */
export const prospectRescheduleBodySchema = prospectConfirmBodySchema.strict();
