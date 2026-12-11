// Errores del login del panel (spec-48): el controlador recibió la petición sin el body ya validado por `loginGuard`
// (ruta montada sin él). Las respuestas 400 normales del body las da `loginGuard` con los textos de spec-09.
import { INVALID_DATA_CODE, INVALID_DATA_STATUS, DomainError } from "./DomainError.js";

/** El login llegó sin `req.loginBody` (no pasó por `loginGuard`): 400 sin leer el body crudo. */
export class LoginInvalidError extends DomainError {
  constructor() {
    super({ message: "invalid credentials", status: INVALID_DATA_STATUS, code: INVALID_DATA_CODE });
  }
}
