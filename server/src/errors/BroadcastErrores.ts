// Errores de los broadcasts del panel (POST /api/broadcast/send y /weekly-tip): reglas de negocio que rechazan el envío (400).
// Los mensajes son los mismos que el endpoint respondía antes del refactor (contrato de spec-00-F1 T8).
import { DomainError } from "./DomainError.js";
import type { BroadcastErrorCode } from "../types/broadcast.types.js";

const BROADCAST_ERROR_MESSAGES: Record<BroadcastErrorCode, string> = {
    CONFIRM_REQUIRED: "confirm must be true",
    INVALID_AUDIENCE: "audience must be SUSCRITO or NO_SUSCRITO",
    CONTENT_REQUIRED: "text or images are required",
    TEXT_TOO_LONG: "text is too long",
    TOO_MANY_IMAGES: "too many images",
    INVALID_IMAGE_TYPE: "only images are allowed",
    INVALID_IMAGE_PAYLOAD: "invalid image payload",
    IMAGE_TOO_LARGE: "image too large",
    TOO_MANY_RECIPIENTS: "too many recipients",
    HEADER_IMAGE_REQUIRED: "headerImage is required"
};

/** Broadcast rechazado por una regla de negocio: el errorHandler lo responde como 400 `{ message, code }`. */
export class BroadcastError extends DomainError {
    constructor(readonly broadcastCode: BroadcastErrorCode) {
        super(BROADCAST_ERROR_MESSAGES[broadcastCode], 400, broadcastCode);
    }
}
