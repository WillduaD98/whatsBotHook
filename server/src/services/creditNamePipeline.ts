// Lectura del crédito de varios teléfonos a la vez (spec-16), como pipeline puro (§15): de cada teléfono, el crédito
// activo más reciente; si no tiene activo, el más reciente. En empate de fecha gana el número de crédito mayor (todos
// son de 6 dígitos, así que el orden de texto es el numérico). Sin BD: lo ejecuta credit.service.
import type { PipelineStage } from "mongoose";
import type { CreditContactsInput } from "../types/credit.types.js";

/** Un crédito por teléfono (`_id`), con su nombre y su número; los teléfonos ya vienen normalizados. */
export function buildCreditNamePipeline(input: CreditContactsInput): PipelineStage[] {
  return [
    { $match: { waId: { $in: [...input.waIds] } } },
    { $sort: { activo: -1, createdAt: -1, numeroCredito: -1 } },
    { $group: { _id: "$waId", creditName: { $first: "$nombre" }, creditNumber: { $first: "$numeroCredito" } } }
  ];
}
