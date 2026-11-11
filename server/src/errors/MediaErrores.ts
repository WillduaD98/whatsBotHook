// Errores de media de clientes: acceso desde el panel (GET /api/media/:filename) y descarga desde Meta (downloadMedia).
import { DomainError, type DomainErrorStatus } from "./DomainError.js";
import type { MediaErrorCode } from "../types/media.types.js";

const MEDIA_ERROR_MESSAGES: Record<MediaErrorCode, string> = {
  MEDIA_NOT_FOUND: "Archivo no encontrado",
  MEDIA_REDIRECT_REJECTED: "Redirección de media fuera de la allowlist"
};

const MEDIA_ERROR_STATUS: Record<MediaErrorCode, DomainErrorStatus> = {
  MEDIA_NOT_FOUND: 404,
  MEDIA_REDIRECT_REJECTED: 403
};

/** Falla de dominio al pedir media: el errorHandler la traduce a su status con mensaje seguro. */
export class MediaError extends DomainError {
  constructor(readonly mediaCode: MediaErrorCode) {
    super(MEDIA_ERROR_MESSAGES[mediaCode], MEDIA_ERROR_STATUS[mediaCode], mediaCode);
  }
}
