// Schema de Zod de lo que manda el panel al confirmar la visita de una solicitud (spec-12). `z.object` descarta
// cualquier otra clave (lista blanca, §23 API3); que el día no haya pasado es regla nuestra y vive en el service.
import { z } from "zod";

/** Body de "Cita confirmada": el día de la visita en formato ISO, solo fecha (`YYYY-MM-DD`). */
export const prospectConfirmBodySchema = z.object({ visitDate: z.iso.date() });
