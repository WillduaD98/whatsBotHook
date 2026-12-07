// Errores de la cobertura configurable del panel (spec-10): culpa de quien llama, con el texto exacto aprobado por WD
// y su código HTTP. El errorHandler central los convierte en la respuesta.
import type { DomainErrorStatus } from "../shared/domainError.types.js";
import type { CoverageErrorCode, CoverageErrorInput } from "../types/coverage.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/** Texto literal de cada error (WD, spec-10 "Decisiones de WD sobre bordes y textos"). */
const COVERAGE_ERROR_MESSAGES: Readonly<Record<CoverageErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  RADIO_FUERA_DE_RANGO: "El radio debe estar entre 100 metros y 30 km.",
  ESTADO_NO_ENCONTRADO: "No encontramos ese estado.",
  CIUDAD_NO_ENCONTRADA: "No encontramos esa ciudad.",
  ZONA_NO_ENCONTRADA: "No encontramos esa zona.",
  ESTADO_REPETIDO: "Ya existe un estado con ese nombre.",
  CIUDAD_REPETIDA: "Ya existe una ciudad con ese nombre.",
  ZONA_REPETIDA: "Ya existe una zona con ese nombre.",
  TOPE_ESTADOS_ACTIVOS: "Ya hay 9 estados activos; desactiva uno antes.",
  TOPE_CIUDADES_ACTIVAS: "Ya hay 9 ciudades activas en este estado; desactiva una antes."
};

/** Código HTTP de cada error (spec-10 "Contrato técnico"): forma → 400, inexistente → 404, repetido o tope → 409. */
const COVERAGE_ERROR_STATUS: Readonly<Record<CoverageErrorCode, DomainErrorStatus>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_STATUS,
  RADIO_FUERA_DE_RANGO: 400,
  ESTADO_NO_ENCONTRADO: 404,
  CIUDAD_NO_ENCONTRADA: 404,
  ZONA_NO_ENCONTRADA: 404,
  ESTADO_REPETIDO: 409,
  CIUDAD_REPETIDA: 409,
  ZONA_REPETIDA: 409,
  TOPE_ESTADOS_ACTIVOS: 409,
  TOPE_CIUDADES_ACTIVAS: 409
};

/** Error de la cobertura: mensaje seguro (sin datos de quien llama) y su código de dominio. */
export class CoverageError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly coverageCode: CoverageErrorCode;

  constructor(input: CoverageErrorInput) {
    const { coverageCode } = input;
    super({
      message: COVERAGE_ERROR_MESSAGES[coverageCode],
      status: COVERAGE_ERROR_STATUS[coverageCode],
      code: coverageCode
    });
    this.coverageCode = coverageCode;
  }
}
