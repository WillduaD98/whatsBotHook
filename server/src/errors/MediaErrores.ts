// Errores de media de clientes: acceso desde el panel (GET /api/media/:filename) y descarga desde Meta (downloadMedia).
import type { DomainErrorStatus } from "../shared/domainError.types.js";
import type { MediaErrorCode, MediaErrorInput } from "../types/media.types.js";
import { DomainError } from "./DomainError.js";

/** Texto de cada error: el 404 no dice por qué (inválido, no registrado o ausente se ven igual). */
const MEDIA_ERROR_MESSAGES: Readonly<Record<MediaErrorCode, string>> = {
  MEDIA_NOT_FOUND: "Archivo no encontrado",
  MEDIA_REDIRECT_REJECTED: "Redirección de media fuera de la allowlist"
};

/** Código HTTP de cada error: archivo que no se sirve → 404, redirect fuera de la allowlist → 403. */
const MEDIA_ERROR_STATUS: Readonly<Record<MediaErrorCode, DomainErrorStatus>> = {
  MEDIA_NOT_FOUND: 404,
  MEDIA_REDIRECT_REJECTED: 403
};

/** Falla de dominio al pedir media: el errorHandler la traduce a su status con mensaje seguro. */
export class MediaError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly mediaCode: MediaErrorCode;

  constructor(input: MediaErrorInput) {
    const { mediaCode } = input;
    super({ message: MEDIA_ERROR_MESSAGES[mediaCode], status: MEDIA_ERROR_STATUS[mediaCode], code: mediaCode });
    this.mediaCode = mediaCode;
  }
}
