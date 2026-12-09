// Pipelines del tablero del embudo (spec-14 tareas A y A2a, §15): constructores puros, sin BD. Agrupan a las personas
// de `FunnelLead` en columnas (por etapa o por motivo de perdido), con su conteo total y las primeras tarjetas (las que
// llevan más tiempo en su etapa primero), leen los clientes cargados que no están ya en Crédito colocado (para que
// la pestaña Clientes no muestre ni cuente dos veces a la misma persona) y el último mensaje de las tarjetas que lo
// muestran (spec-30), reusando el `$lookup` de la lista de chats.
import type { PipelineStage } from "mongoose";
import { FUNNEL_PLACED_STAGE } from "../shared/funnel.constants.js";
import { MAX_FUNNEL_ITEMS_PER_STAGE } from "../shared/limits.constants.js";
import type { FunnelColumnsPipelineInput } from "../types/funnel.types.js";
import type { FunnelLoadedClientsPipelineInput, FunnelWaIdsInput } from "../types/funnelBoard.types.js";
import { buildLastMessageLookup, LAST_MESSAGE_LOOKUP_FIELD } from "./conversationListPipeline.js";

/**
 * Stages del aggregate sobre `FunnelLead`: solo las etapas pedidas, de la más vieja a la más nueva, y una fila por
 * columna (`{ _id: etapa o motivo, count, leads }`, ver `FunnelColumnRow`) con hasta `MAX_FUNNEL_ITEMS_PER_STAGE`
 * tarjetas. Una columna vacía no aparece.
 */
export function buildFunnelColumnsPipeline(input: FunnelColumnsPipelineInput): PipelineStage[] {
  return [
    { $match: { stage: { $in: [...input.stages] } } },
    { $sort: { stageEnteredAt: 1, _id: 1 } },
    { $group: { _id: `$${input.groupBy}`, count: { $sum: 1 }, leads: { $push: "$$ROOT" } } },
    { $project: { count: 1, leads: { $slice: ["$leads", MAX_FUNNEL_ITEMS_PER_STAGE] } } }
  ];
}

/**
 * Stages sobre `ClienteCredito` que dejan fuera a quien ya está en Crédito colocado del embudo. Se compara el `waId`
 * tal como está guardado: los dos lados ya vienen normalizados con `normalizeTo` (al cargar el reporte y al llegar el
 * webhook), así que no se vuelve a normalizar aquí.
 */
function notPlacedInFunnelStages(input: FunnelLoadedClientsPipelineInput): PipelineStage[] {
  return [
    {
      $lookup: {
        from: input.funnelLeadsCollection,
        let: { waId: "$waId" },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$waId", "$$waId"] }, { $eq: ["$stage", FUNNEL_PLACED_STAGE] }] } } },
          { $project: { _id: 1 } }
        ],
        as: "placedLead"
      }
    },
    { $match: { placedLead: { $size: 0 } } }
  ];
}

/**
 * Columna de clientes cargados sin los que ya están en Crédito colocado: una sola fila con su total
 * (`total: [{ count }]`, vacío si no hay) y los primeros que se cargaron (hasta `MAX_FUNNEL_ITEMS_PER_STAGE`), solo
 * su `waId` (ver `LoadedClientsColumnRow`).
 */
export function buildLoadedClientsColumnPipeline(input: FunnelLoadedClientsPipelineInput): PipelineStage[] {
  return [
    ...notPlacedInFunnelStages(input),
    {
      $facet: {
        total: [{ $count: "count" }],
        clientes: [{ $sort: { createdAt: 1, _id: 1 } }, { $limit: MAX_FUNNEL_ITEMS_PER_STAGE }, { $project: { waId: 1, _id: 0 } }]
      }
    }
  ];
}

/** Cuántos clientes cargados no están ya en Crédito colocado: `[{ count }]`, o vacío si no hay ninguno. */
export function buildLoadedClientsCountPipeline(input: FunnelLoadedClientsPipelineInput): PipelineStage[] {
  return [...notPlacedInFunnelStages(input), { $count: "count" }];
}

/**
 * Stages sobre `Conversation` (spec-30): de esos teléfonos, la dirección y la fecha de su último mensaje (una fila por
 * teléfono, `{ waId, direction, at }`, ver `FunnelLastMessageRow`). Sin mensajes no aparece. Ni texto ni tipo salen
 * (minimización, §18).
 */
export function buildFunnelLastMessagePipeline(input: FunnelWaIdsInput): PipelineStage[] {
  return [
    { $match: { waId: { $in: [...input.waIds] } } },
    buildLastMessageLookup(),
    {
      $project: {
        _id: 0,
        waId: 1,
        direction: { $arrayElemAt: [`$${LAST_MESSAGE_LOOKUP_FIELD}.direction`, 0] },
        at: { $arrayElemAt: [`$${LAST_MESSAGE_LOOKUP_FIELD}.createdAt`, 0] }
      }
    },
    { $match: { at: { $ne: null } } }
  ];
}
