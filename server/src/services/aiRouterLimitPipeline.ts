// Actualización atómica del tope de consultas a la IA por número (spec-23), como pipeline puro (§15): una ventana
// fija que abre la 1.ª consulta y dura `windowMs`. Sin ventana o vencida → abre una nueva con 1. Si no, suma 1 solo
// mientras no pase de `maxCalls + 1`: el valor `maxCalls + 1` significa "tope alcanzado", así una sola escritura dice
// si la consulta se permitió (`aiRouterCalls <= maxCalls`). Sin BD: lo ejecuta aiRouter.service.
import type { PipelineStage } from "mongoose";
import type { AiRouterCallUpdateInput } from "../types/aiRouter.types.js";

/** Sin ventana abierta o con la ventana vencida a `now`. */
function windowExpiredExpression(input: AiRouterCallUpdateInput) {
  return {
    $or: [
      { $eq: [{ $ifNull: ["$aiRouterWindowStartedAt", null] }, null] },
      { $gte: [{ $subtract: [input.now, "$aiRouterWindowStartedAt"] }, input.windowMs] }
    ]
  };
}

/** Toma (o niega) un lugar del tope en una sola escritura; las dos expresiones leen el documento de antes. */
export function buildAiRouterCallUpdate(input: AiRouterCallUpdateInput): PipelineStage.Set[] {
  const expired = windowExpiredExpression(input);
  const nextCalls = { $min: [{ $add: [{ $ifNull: ["$aiRouterCalls", 0] }, 1] }, input.maxCalls + 1] };
  return [
    {
      $set: {
        aiRouterWindowStartedAt: { $cond: [expired, input.now, "$aiRouterWindowStartedAt"] },
        aiRouterCalls: { $cond: [expired, 1, nextCalls] }
      }
    }
  ];
}
