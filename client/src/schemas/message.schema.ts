// Schema de Zod de los mensajes que manda el servidor al panel (MessageDto, spec-08 D10): la respuesta se revisa
// antes de usarla (§17); sus types salen con `z.output` en types/message.types.ts.
import { z } from 'zod';
import { geoPointSchema } from './coverage.schema';

/**
 * Por qué Meta no entregó un mensaje (spec-40): su code y su título, sin el detalle. Lo usan el chat (spec-44) y el
 * último recordatorio de la Cartera.
 */
export const deliveryErrorSchema = z.object({ code: z.number(), title: z.string() });

/**
 * Un mensaje como lo manda el servidor: `id` en texto y `createdAt` ISO; los opcionales pueden no venir. `location`
 * siempre viene: las coordenadas de una ubicación que mandó el cliente, o `null` (spec-28). `deliveryError` también:
 * por qué Meta no lo entregó, o `null` (spec-44).
 */
export const messageDtoSchema = z.object({
  id: z.string(),
  waId: z.string(),
  direction: z.string(),
  text: z.string(),
  type: z.string().optional(),
  mediaUrl: z.string().optional(),
  mimeType: z.string().optional(),
  caption: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  status: z.string().optional(),
  deliveryError: deliveryErrorSchema.nullable(),
  location: geoPointSchema.nullable(),
  createdAt: z.string()
});

/** Respuesta de `GET /api/messages/:waId`: el historial del chat (sin tope: el servidor manda todo, WD spec-08). */
export const messageListSchema = z.array(messageDtoSchema);
