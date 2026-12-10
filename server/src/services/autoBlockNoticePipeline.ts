// Pipeline del aviso del tablero de los morosos detectados (spec-35, §15): constructor puro, sin BD. Junta en una sola
// consulta sobre `ContactBlock` los que la detección bloqueó (siguen activos) y los desbloqueados a mano que solo marcó
// para atención (WD 2026-12-10), desde el inicio de la ventana; los ordena por la fecha de lo que pasó (bloqueo o
// marca), los más recientes primero, y da el total y los primeros hasta el tope. Lo que se lee de cada bloqueo es lo
// mismo que leen las tarjetas.
import type { PipelineStage } from "mongoose";
import { CONTACT_BLOCK_AUTO_SOURCE } from "../shared/contactBlock.constants.js";
import { MAX_AUTO_BLOCK_NOTICE_LISTED } from "../shared/limits.constants.js";
import type { RecentAutoBlocksInput } from "../types/contactBlock.types.js";

/** Lo que se lee de un bloqueo para la tarjeta, la ficha, el chat y el aviso (ver `ContactBlockSummaryLean`). */
export const CONTACT_BLOCK_SUMMARY_PROJECTION = {
  waId: 1,
  active: 1,
  reason: 1,
  source: 1,
  blockedAt: 1,
  lastAttentionAt: 1,
  _id: 0
} as const;

/** Campo calculado con la fecha de lo que pasó: el bloqueo si está activo, la marca de atención si no. */
const NOTICE_AT_FIELD = "noticeAt";

/**
 * Stages del aviso: una sola fila (ver `AutoBlockNoticeRow`) con el total y hasta `MAX_AUTO_BLOCK_NOTICE_LISTED`
 * bloqueos, los más recientes primero. Sin morosos en la ventana, el total sale vacío y la lista también.
 */
export function buildAutoBlockNoticePipeline(input: RecentAutoBlocksInput): PipelineStage[] {
  const { since } = input;
  return [
    {
      $match: {
        $or: [
          { active: true, source: CONTACT_BLOCK_AUTO_SOURCE, blockedAt: { $gte: since } },
          { active: false, lastAttentionAt: { $gte: since } }
        ]
      }
    },
    { $addFields: { [NOTICE_AT_FIELD]: { $cond: ["$active", "$blockedAt", "$lastAttentionAt"] } } },
    { $sort: { [NOTICE_AT_FIELD]: -1, waId: 1 } },
    {
      $facet: {
        total: [{ $count: "count" }],
        blocks: [{ $limit: MAX_AUTO_BLOCK_NOTICE_LISTED }, { $project: CONTACT_BLOCK_SUMMARY_PROJECTION }]
      }
    }
  ];
}
