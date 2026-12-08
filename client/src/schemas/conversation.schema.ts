// Schema de Zod de las conversaciones que manda el servidor al panel (ConversationDto, spec-08 D10): la respuesta se
// revisa antes de usarla (§17); sus types salen con `z.output` en types/conversation.types.ts.
import { z } from 'zod';

/**
 * Una conversación como la manda el servidor: `id` en texto, fechas ISO; los opcionales pueden no venir. `creditName`
 * y `creditNumber`: el crédito ligado a su teléfono (spec-16), `null` si no tiene.
 */
export const conversationDtoSchema = z.object({
  id: z.string(),
  waId: z.string(),
  stage: z.string(),
  verificationStatus: z.string().optional(),
  clienteVerificado: z.boolean().optional(),
  lastMessageText: z.string().optional(),
  lastMessageType: z.string().optional(),
  lastMessageDirection: z.string().optional(),
  lastMessageAt: z.string().optional(),
  updatedAt: z.string(),
  creditName: z.string().nullable(),
  creditNumber: z.string().nullable()
});

/** Respuesta de `GET /api/conversations`: la lista de chats (sin tope: el servidor manda todas, WD spec-08). */
export const conversationListSchema = z.array(conversationDtoSchema);
