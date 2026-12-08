// Reglas puras del perfil de crédito del cliente (piloto de renovación): si un número es un plazo o un nivel de
// confianza permitido. Viven aquí y no en shared/clienteCredito.constants.ts para que ese archivo no importe sus types
// (spec-15: el ciclo constantes ↔ types lo prohíbe dependency-cruiser). Sin `as` (§1).
import { NIVELES_CONFIANZA, PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import type { NivelConfianza, PlazoSemanas } from "../types/clienteCredito.types.js";

/** Si un número es uno de los plazos permitidos (`PLAZOS_SEMANAS`); lo usan la carga del CSV, la renovación y el bot de prospectos. */
export function isPlazoSemanas(value: number): value is PlazoSemanas {
  return PLAZOS_SEMANAS.some((plazo) => plazo === value);
}

/** Si un número es uno de los niveles de confianza (`NIVELES_CONFIANZA`); lo usa la carga del CSV. */
export function isNivelConfianza(value: number): value is NivelConfianza {
  return NIVELES_CONFIANZA.some((nivel) => nivel === value);
}
