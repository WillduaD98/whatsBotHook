// Envoltorio de handlers para Express 4 (spec-06 E1b): Express 4 no atrapa el rechazo de un handler `async`, y la
// petición se queda colgada sin respuesta. Con esto cualquier error (síncrono o asíncrono) llega a `next(err)` y lo
// responde `errorHandler` (500 con mensaje seguro, sin PII en el log).
import type { RequestHandler } from "express";
import type { AsyncHandlerInput } from "../shared/asyncHandler.types.js";

/**
 * Middleware que ejecuta el handler y manda a `next(err)` cualquier error que lance o cualquier promesa que
 * rechace, para que la petición siempre reciba respuesta.
 */
export function asyncHandler(input: AsyncHandlerInput): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve()
      .then(() => input.handler(req, res))
      .catch(next);
  };
}
