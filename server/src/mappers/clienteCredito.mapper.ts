// Reglas puras del perfil de crédito del cliente (piloto de renovación): si un número es un plazo permitido. Vive aquí y
// no en shared/clienteCredito.constants.ts para que ese archivo no importe sus types (spec-15: el ciclo constantes ↔
// types lo prohíbe dependency-cruiser). El nivel se revisa con `isLoyaltyLevelNumber` (utils/, spec-55 E1). Sin `as`.
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import type { PlazoSemanas } from "../types/clienteCredito.types.js";

/** Si un número es uno de los plazos permitidos (`PLAZOS_SEMANAS`); lo usan la carga del CSV, la renovación y el bot de prospectos. */
export function isPlazoSemanas(value: number): value is PlazoSemanas {
  return PLAZOS_SEMANAS.some((plazo) => plazo === value);
}
