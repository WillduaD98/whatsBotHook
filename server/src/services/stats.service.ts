// Datos de la pantalla de Estadísticas (spec-12; con tope en spec-49): los conteos de TODAS las conversaciones del
// rango los hace Mongo (`$facet` + `$group`, sin traerlas) y el detalle trae solo las `MAX_STATS_ITEMS` más recientes.
import type { QueryFilter } from "mongoose";
import { Conversation } from "../models/Conversation.js";
import { CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { MAX_STATS_ITEMS } from "../shared/limits.constants.js";
import type { ConversationLean } from "../types/conversation.types.js";
import type { ProspectStats, ProspectStatsItemLean, StatsGroups, StatsRange } from "../types/stats.types.js";

/** Campos del detalle que se leen de cada conversación. */
const ITEM_FIELDS = { waId: 1, verificationStatus: 1, stage: 1, lastIntent: 1, lastUserInteractionAt: 1, createdAt: 1, updatedAt: 1 };

/** Conversaciones con su última interacción dentro del rango (un lado que falta no filtra). Usa su índice. */
function rangeFilter(input: StatsRange): QueryFilter<ConversationLean> {
  const lastUserInteractionAt = {
    ...(input.from ? { $gte: input.from } : {}),
    ...(input.to ? { $lte: input.to } : {})
  };
  return input.from || input.to ? { lastUserInteractionAt } : {};
}

/**
 * Cuántas hay por etapa, por última intención y por estado, con el valor guardado tal cual (el mapper lo normaliza).
 * Sin `stage` cuenta como "start" (`$ifNull`, el default del modelo que la agregación no pone), como antes.
 */
async function countGroups(input: StatsRange): Promise<StatsGroups> {
  const [groups] = await Conversation.aggregate<StatsGroups>([
    { $match: rangeFilter(input) },
    {
      $facet: {
        byStage: [{ $group: { _id: { $ifNull: ["$stage", CONVERSATION_START_STAGE] }, count: { $sum: 1 } } }],
        byIntent: [{ $group: { _id: "$lastIntent", count: { $sum: 1 } } }],
        byStatus: [{ $group: { _id: "$verificationStatus", count: { $sum: 1 } } }]
      }
    }
  ]);
  return groups ?? { byStage: [], byIntent: [], byStatus: [] };
}

/**
 * Lo que muestra Estadísticas: los conteos del rango y las conversaciones más recientes (por última interacción) hasta
 * `MAX_STATS_ITEMS`; se pide una de más para saber si se recortó.
 */
export async function getProspectStats(input: StatsRange): Promise<ProspectStats> {
  const [groups, newest] = await Promise.all([
    countGroups(input),
    Conversation.find(rangeFilter(input))
      .select(ITEM_FIELDS)
      .sort({ lastUserInteractionAt: -1 })
      .limit(MAX_STATS_ITEMS + 1)
      .lean<ProspectStatsItemLean[]>()
  ]);
  return { range: input, groups, items: newest.slice(0, MAX_STATS_ITEMS), itemsTruncated: newest.length > MAX_STATS_ITEMS };
}
