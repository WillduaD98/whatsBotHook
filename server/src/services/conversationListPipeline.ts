// Pipeline de la lista de chats del panel (§15): constructor puro, sin BD. Ordena por la última actividad y le pega a
// cada conversación los datos de su último mensaje.
import type { PipelineStage } from "mongoose";

/**
 * Stages del aggregate sobre `Conversation`: orden por `lastMessageAt` (o `updatedAt` si falta), de la más reciente
 * a la más vieja, y por cada una el texto, tipo y dirección de su último mensaje (ver `ConversationListRow`).
 */
export function buildConversationListPipeline(): PipelineStage[] {
  return [
    { $addFields: { _sortAt: { $ifNull: ["$lastMessageAt", "$updatedAt"] } } },
    { $sort: { _sortAt: -1 } },
    {
      $lookup: {
        from: "messages",
        let: { wa: "$waId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$waId", "$$wa"] } } },
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { _id: 0, text: 1, type: 1, direction: 1, createdAt: 1 } }
        ],
        as: "_lastMsg"
      }
    },
    {
      $addFields: {
        lastMessageText: { $ifNull: [{ $arrayElemAt: ["$_lastMsg.text", 0] }, ""] },
        lastMessageType: { $ifNull: [{ $arrayElemAt: ["$_lastMsg.type", 0] }, "text"] },
        lastMessageDirection: { $ifNull: [{ $arrayElemAt: ["$_lastMsg.direction", 0] }, ""] }
      }
    },
    { $project: { _lastMsg: 0 } }
  ];
}
