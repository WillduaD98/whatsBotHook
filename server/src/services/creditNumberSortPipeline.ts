// Pieza de pipeline (§15) para ordenar números de crédito como números (spec-21): tienen de 4 a 10 dígitos, así que
// el orden de texto ya no es el numérico ("999" > "1000"). Como son solo dígitos y no empiezan en 0 (WD), ordenar
// primero por largo y luego por texto da el orden numérico, sin collation (que dejaría sin índices las búsquedas).
import type { PipelineStage } from "mongoose";

/** Campo calculado con el largo del número de crédito; solo para ordenar, se quita antes de salir. */
export const CREDIT_NUMBER_LENGTH_FIELD = "numeroCreditoLength";

/** Agrega a cada documento el largo de su `numeroCredito`, para ordenar por largo y luego por texto. */
export function creditNumberLengthStage(): PipelineStage.AddFields {
  return { $addFields: { [CREDIT_NUMBER_LENGTH_FIELD]: { $strLenCP: "$numeroCredito" } } };
}

/** Quita el campo calculado del largo, para que no llegue a ninguna salida. */
export function withoutCreditNumberLengthStage(): PipelineStage.Project {
  return { $project: { [CREDIT_NUMBER_LENGTH_FIELD]: 0 } };
}
