// Schema de Zod de la respuesta de Meta cuando acepta un evento (frontera, §17): `POST /{dataset}/events` responde
// `{ events_received, messages, fbtrace_id }`. Si la forma cambia, no pasa y el evento queda `FAILED` con aviso en el
// log: falla ruidosa, nunca en silencio. El error de Meta se lee con `metaErrorResponseSchema`.
import { z } from "zod";

/** Respuesta 2xx de la API de conversiones: cuántos eventos recibió; lo demás es opcional y no se usa. */
export const metaEventsResponseSchema = z.object({
  events_received: z.number().int().min(0),
  messages: z.array(z.string()).optional(),
  fbtrace_id: z.string().optional()
});
