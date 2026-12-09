// Caracterización de la lista de chats del panel (services/conversationListPipeline.ts), sin BD, ANTES de spec-30: el
// `$lookup` del último mensaje sale a `buildLastMessageLookup()` para reusarlo en el tablero del embudo, y la lista
// debe dar el mismo resultado ("Decisiones del inventario" (a), Arquitecto 2026-12-09). Se fija el pipeline actual tal
// cual: orden por la última actividad (`lastMessageAt`, o `updatedAt` si falta), de la más reciente a la más vieja, y
// por cada conversación el texto, tipo y dirección de su último mensaje ("" / "text" / "" si no tiene).
import { describe, expect, it } from 'vitest';
import { buildConversationListPipeline } from '../services/conversationListPipeline.js';

describe('buildConversationListPipeline · lista de chats (mismo resultado antes y después de spec-30)', () => {
  it('orden por última actividad y los datos del último mensaje, sin dejar el arreglo auxiliar', () => {
    expect(buildConversationListPipeline()).toStrictEqual([
      { $addFields: { _sortAt: { $ifNull: ['$lastMessageAt', '$updatedAt'] } } },
      { $sort: { _sortAt: -1 } },
      {
        $lookup: {
          from: 'messages',
          let: { wa: '$waId' },
          pipeline: [
            { $match: { $expr: { $eq: ['$waId', '$$wa'] } } },
            { $sort: { createdAt: -1 } },
            { $limit: 1 },
            { $project: { _id: 0, text: 1, type: 1, direction: 1, createdAt: 1 } }
          ],
          as: '_lastMsg'
        }
      },
      {
        $addFields: {
          lastMessageText: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.text', 0] }, ''] },
          lastMessageType: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.type', 0] }, 'text'] },
          lastMessageDirection: { $ifNull: [{ $arrayElemAt: ['$_lastMsg.direction', 0] }, ''] }
        }
      },
      { $project: { _lastMsg: 0 } }
    ]);
  });
});
