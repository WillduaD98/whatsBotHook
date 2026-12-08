// Mensajes sin responder de la pestaña "Atención personalizada" (spec-14 A6b): una sola agregación sobre `Message` para
// todas las conversaciones pedidas, y la pestaña leída hasta su tope de lectura (primero las que tienen pendientes).
// La usan el tablero (columna y contador de la pestaña) y la ficha.
import { pendingReference, sortAttentionConversations, toPendingByWaId } from "../mappers/attentionCardDto.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import type { AttentionPending, AttentionPendingRow } from "../types/attention.types.js";
import { MAX_ATTENTION_TAB_READ } from "../shared/limits.constants.js";
import type { NowInput } from "../types/date.types.js";
import type { AsesorConversationLean, AttentionTab, ReadPendingInput } from "../types/funnelBoard.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { buildAttentionPendingPipeline } from "./attentionPendingPipeline.js";
import { ATTENTION_CONVERSATION_PROJECTION, ATTENTION_TAB_FILTER } from "./asesorQueuePipeline.js";

/** Los pendientes de cada conversación, por teléfono; las que no tienen no aparecen. Sin conversaciones no lee nada. */
export async function readPendingByWaId(input: ReadPendingInput): Promise<ReadonlyMap<WaId, AttentionPending>> {
  const { conversations, now } = input;
  if (conversations.length === 0) return new Map();
  const references = conversations.map((conversation) => ({ waId: conversation.waId, after: pendingReference({ conversation }) }));
  const rows = await Message.aggregate<AttentionPendingRow>(buildAttentionPendingPipeline({ references, now }));
  return toPendingByWaId({ rows });
}

/**
 * La pestaña de atención, hasta `MAX_ATTENTION_TAB_READ` (las de actividad más reciente), reordenada: primero las que
 * tienen pendientes, de la espera más vieja a la más nueva. El tablero corta a su tope de tarjetas después.
 */
export async function readAttentionTab(input: NowInput): Promise<AttentionTab> {
  const recentFirst = await Conversation.find(ATTENTION_TAB_FILTER, ATTENTION_CONVERSATION_PROJECTION)
    .sort({ lastUserInteractionAt: -1 })
    .limit(MAX_ATTENTION_TAB_READ)
    .lean<AsesorConversationLean[]>();
  const pendingByWaId = await readPendingByWaId({ conversations: recentFirst, now: input.now });
  return { conversations: sortAttentionConversations({ conversations: recentFirst, pendingByWaId }), pendingByWaId };
}
