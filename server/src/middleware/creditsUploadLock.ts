// El 409 de "carga de créditos en curso" (spec-56 E1b-1): un solo middleware para todos los escritores que trabajan por
// número de crédito (Cartera, comprobantes, citas, recordatorio y plantilla del chat, otra carga del CSV). Con la marca
// vencida deja pasar: un proceso muerto no deja el panel bloqueado.
import type { RequestHandler } from "express";
import { CreditsError } from "../errors/CreditsErrores.js";
import { isCreditsUploadLockActive } from "../services/creditsUploadLock.service.js";

/**
 * Con la marca vigente responde 409 `CARGA_EN_CURSO` (por el errorHandler); si no, sigue. Va después de `requireAuth`.
 * Si no se puede leer la marca, el error sigue al errorHandler (500).
 */
export const rejectDuringCreditsUpload: RequestHandler = (_req, _res, next) => {
  void isCreditsUploadLockActive({ now: new Date() })
    .then((active) => next(active ? new CreditsError({ creditsCode: "CARGA_EN_CURSO" }) : undefined))
    .catch(next);
};
