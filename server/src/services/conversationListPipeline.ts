// Pipeline de la lista de chats del panel (§15): constructor puro, sin BD. Ordena por la última actividad y le pega a
// cada conversación los datos de su último mensaje. La pieza del último mensaje (`buildLastMessageLookup`) la reusa
// el tablero del embudo (spec-30).
import type { PipelineStage } from "mongoose";

/** Campo donde el `$lookup` deja el último mensaje (un arreglo de 0 o 1 elementos); se quita antes de responder. */
export const LAST_MESSAGE_LOOKUP_FIELD = "_lastMsg";

/**
 * `$lookup` del último mensaje de la conversación por su `waId` (texto, tipo, dirección y fecha), en
 * `LAST_MESSAGE_LOOKUP_FIELD`. Una conversación sin mensajes queda con el arreglo vacío. Lo usan la lista de chats y
 * el tablero del embudo (spec-30).
 */
export function buildLastMessageLookup(): PipelineStage.Lookup {
  return {
    $lookup: {
      from: "messages",
      let: { wa: "$waId" },
      pipeline: [
        { $match: { $expr: { $eq: ["$waId", "$$wa"] } } },
        { $sort: { createdAt: -1 } },
        { $limit: 1 },
        { $project: { _id: 0, text: 1, type: 1, direction: 1, createdAt: 1 } }
      ],
      as: LAST_MESSAGE_LOOKUP_FIELD
    }
  };
}

/**
 * Stages del aggregate sobre `Conversation`: orden por `lastMessageAt` (o `updatedAt` si falta), de la más reciente
 * a la más vieja, y por cada una el texto, tipo y dirección de su último mensaje (ver `ConversationListRow`).
 */
export function buildConversationListPipeline(): PipelineStage[] {
  return [
    { $addFields: { _sortAt: { $ifNull: ["$lastMessageAt", "$updatedAt"] } } },
    { $sort: { _sortAt: -1 } },
    buildLastMessageLookup(),
    {
      $addFields: {
        lastMessageText: { $ifNull: [{ $arrayElemAt: [`$${LAST_MESSAGE_LOOKUP_FIELD}.text`, 0] }, ""] },
        lastMessageType: { $ifNull: [{ $arrayElemAt: [`$${LAST_MESSAGE_LOOKUP_FIELD}.type`, 0] }, "text"] },
        lastMessageDirection: { $ifNull: [{ $arrayElemAt: [`$${LAST_MESSAGE_LOOKUP_FIELD}.direction`, 0] }, ""] }
      }
    },
    { $project: { [LAST_MESSAGE_LOOKUP_FIELD]: 0 } }
  ];
}
