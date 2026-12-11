// Traducción central de errores de la API: un DomainError sale con su status y mensaje seguro (el rechazo de Meta,
// además con su code y título, spec-40); cualquier otro error es falla nuestra → se loguean aquí solo campos seguros
// (sin token, headers ni waId completo) y al cliente solo le llega un 500 genérico.
import type { ErrorRequestHandler } from "express";
import { DomainError } from "../errors/DomainError.js";
import { MetaSendError } from "../errors/MetaErrores.js";
import { TooManyAttemptsError } from "../errors/RateLimitErrores.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("api");

/**
 * Último middleware de la app: `MetaSendError` → 502 con `{ message, code, metaCode, metaTitle }` (spec-40);
 * `TooManyAttemptsError` → 429 con `{ message, code, retryAfterSeconds }` y el header Retry-After (spec-48); otro
 * `DomainError` → su status con `{ message, code }`; cualquier otro error → 500 genérico. El 500 se loguea solo con
 * campos seguros; el `path` pasa por la redacción del logger (el `waId` de `/api/media/<waId>-…` sale enmascarado).
 * Nunca el error crudo (trae token/headers de Meta).
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof MetaSendError) {
    return res.status(err.status).json({ message: err.message, code: err.code, metaCode: err.metaCode, metaTitle: err.metaTitle });
  }
  if (err instanceof TooManyAttemptsError) {
    res.setHeader("Retry-After", String(err.retryAfterSeconds));
    return res.status(err.status).json({ message: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds });
  }
  if (err instanceof DomainError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }
  // El error va anidado en `error`: su `message` no puede ir al nivel raíz porque ahí está el `message` del log.
  log.error("error no controlado", { method: req.method, path: req.path, error: toSafeErrorFields(err) });
  return res.status(500).json({ message: "Error interno del servidor" });
};
