// Lectura del crédito de varios teléfonos a la vez (spec-16), como pipeline puro (§15): de cada teléfono, el crédito
// activo más reciente; si no tiene activo, el más reciente. En empate de fecha gana el número de crédito mayor como
// número: tienen de 4 a 10 dígitos (spec-21), así que se ordena por largo y luego por texto ("1000" gana a "999").
// Sin BD: lo ejecuta credit.service.
import type { PipelineStage } from "mongoose";
import type { CreditContactsInput } from "../types/credit.types.js";
import { CREDIT_NUMBER_LENGTH_FIELD, creditNumberLengthStage } from "./creditNumberSortPipeline.js";

/**
 * Un crédito por teléfono (`_id`), con su nombre, su número y su número de cliente (`null` si no tiene, spec-56 E1c);
 * los teléfonos ya vienen normalizados. El campo del largo no sale: el `$group` solo toma esos tres.
 */
export function buildCreditNamePipeline(input: CreditContactsInput): PipelineStage[] {
  return [
    { $match: { waId: { $in: [...input.waIds] } } },
    creditNumberLengthStage(),
    { $sort: { activo: -1, createdAt: -1, [CREDIT_NUMBER_LENGTH_FIELD]: -1, numeroCredito: -1 } },
    {
      $group: {
        _id: "$waId",
        creditName: { $first: "$nombre" },
        creditNumber: { $first: "$numeroCredito" },
        clientNumber: { $first: { $ifNull: ["$numeroCliente", null] } }
      }
    }
  ];
}
