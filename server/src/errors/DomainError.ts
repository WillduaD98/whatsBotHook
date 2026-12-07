// Base de los errores de dominio: un desenlace que se le explica a quien llama con un mensaje seguro. Casi siempre es
// culpa de quien llama (4xx); el único 5xx es el 502 de un proveedor que falló cuando ya se dejó todo como estaba.
// El middleware errorHandler los convierte en la respuesta HTTP; todo lo demás sale como 500 genérico.
import type { DomainErrorInput, DomainErrorStatus, InvalidDataCode } from "../shared/domainError.types.js";

/**
 * Código de "datos inválidos": el body o la petición no tienen la forma esperada. Lo comparten los errores de cobertura,
 * del panel de prospectos y del piloto.
 */
export const INVALID_DATA_CODE = "DATOS_INVALIDOS" satisfies InvalidDataCode;

/** Texto de "datos inválidos" (aprobado por WD en cobertura, spec-10; mismo texto en prospectos y piloto, spec-12). */
export const INVALID_DATA_MESSAGE = "Revisa los datos e intenta de nuevo.";

/** Código HTTP de "datos inválidos": culpa de quien llama. */
export const INVALID_DATA_STATUS: DomainErrorStatus = 400;

/**
 * Error de dominio con mensaje seguro (sin internals ni datos personales), su código HTTP y un código de dominio que
 * el panel puede reconocer. Cada dominio lo extiende en `errors/<Dominio>Errores.ts` (§9).
 */
export class DomainError extends Error {
  /** Código HTTP con que sale la respuesta (ver `DomainErrorStatus`). */
  readonly status: DomainErrorStatus;

  /** Código de dominio que viaja al cliente junto con el mensaje. */
  readonly code: string;

  constructor(input: DomainErrorInput) {
    super(input.message);
    this.name = new.target.name;
    this.status = input.status;
    this.code = input.code;
  }
}
