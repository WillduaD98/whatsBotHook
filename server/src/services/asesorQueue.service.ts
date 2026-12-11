// Salidas de la cola de atención (spec-14 A4a): la liberación de las vencidas (al llegar el mensaje de esa persona,
// en el barrido periódico y en `migrate:asesor`) y "Atendido" desde el panel. Todas son una sola escritura atómica con
// los constructores de asesorQueuePipeline.ts. Sin mensaje al cliente y sin datos personales en logs.
import { FunnelError } from "../errors/FunnelErrores.js";
import { Conversation } from "../models/Conversation.js";
import type {
  AsesorQueueScopeInput,
  AttentionLookupInput,
  ConversationIdInput,
  ConversationIdLean
} from "../types/attention.types.js";
import { normalizeTo } from "../utils/normalize.js";
import {
  ATTENTION_TAB_FILTER,
  buildAsesorExpiredFilter,
  buildAsesorReleaseUpdate,
  buildAttendedUpdate
} from "./asesorQueuePipeline.js";

/**
 * Opciones de las escrituras de la cola: sin tocar `updatedAt`, para que liberar o marcar "Atendido" no mueva el orden
 * de la lista de chats (spec-14 A5a). Va `timestamps: false` completo: en updates de pipeline Mongoose ignora
 * `{ updatedAt: false }`.
 */
const QUEUE_WRITE_OPTIONS = { timestamps: false } as const;

/**
 * Si la solicitud de esta persona ya venció en la cola, la saca (atómico) para que su mensaje siga la escalera
 * normal. `true` si la sacó. La cola vieja, sin solicitud, no sale aquí: solo con `migrate:asesor`, "Atendido" o sus
 * escapes.
 */
export async function releaseExpiredAttention(input: AttentionLookupInput): Promise<boolean> {
  const now = new Date();
  const result = await Conversation.updateOne(
    { waId: normalizeTo({ waId: input.waId }), ...buildAsesorExpiredFilter({ now, onlyRequests: true }) },
    buildAsesorReleaseUpdate({ now }),
    { ...QUEUE_WRITE_OPTIONS, updatePipeline: true }
  );
  return result.modifiedCount > 0;
}

/** Saca de la cola todas las conversaciones vencidas (idempotente: lo que ya salió no vuelve a cumplir el filtro). Devuelve cuántas. */
export async function releaseExpiredQueue(input: AsesorQueueScopeInput): Promise<number> {
  const now = new Date();
  const result = await Conversation.updateMany(
    buildAsesorExpiredFilter({ now, onlyRequests: input.onlyRequests }),
    buildAsesorReleaseUpdate({ now }),
    { ...QUEUE_WRITE_OPTIONS, updatePipeline: true }
  );
  return result.modifiedCount;
}

/** Cuántas conversaciones vencidas hay en la cola (para `migrate:asesor` en seco). */
export async function countExpiredQueue(input: AsesorQueueScopeInput): Promise<number> {
  return Conversation.countDocuments(buildAsesorExpiredFilter({ now: new Date(), onlyRequests: input.onlyRequests }));
}

/**
 * "Atendido" del panel, en una sola escritura: si sigue en la cola la saca; si estaba "Sin contestar" quita la marca.
 * Si ya no está en ninguna de las dos (otro la atendió, o venció y ya se quitó), 409.
 */
export async function markAttended(input: ConversationIdInput): Promise<void> {
  const updated = await Conversation.findOneAndUpdate(
    { _id: input.conversationId, ...ATTENTION_TAB_FILTER },
    buildAttendedUpdate(),
    { ...QUEUE_WRITE_OPTIONS, updatePipeline: true, returnDocument: "after", projection: { _id: 1 } }
  ).lean<ConversationIdLean>();
  if (!updated) throw new FunnelError({ funnelCode: "ATENCION_YA_CERRADA" });
}
