// Funciones puras de los broadcasts del panel (manual y consejo semanal): validan el body/archivos y arman el filtro de audiencia.
// Sin I/O: una regla rota lanza BroadcastError (400) ANTES de leer BD, subir imágenes o mandar nada.
import { BroadcastError } from "../errors/BroadcastErrores.js";
import {
    BROADCAST_AUDIENCES,
    type BroadcastAudience,
    type BroadcastAudienceFilter,
    type BroadcastRequestBody,
    type BroadcastRequestFiles,
    type BroadcastUploadFile,
    type SendBroadcastInput,
    type WeeklyTipBroadcastInput
} from "../types/broadcast.types.js";
import { MAX_BROADCAST_IMAGES, MAX_BROADCAST_IMAGE_SIZE_BYTES } from "../utils/upload.js";

/** Largo máximo del texto del broadcast. */
const MAX_BROADCAST_TEXT_LENGTH = 1500;

/** El operador confirmó el envío masivo. Solo `true`, `"true"` o `"1"` (más estricto que `parseBoolean`, a propósito). */
function isConfirmed(raw: unknown): boolean {
    return raw === true || raw === "true" || raw === "1";
}

/** Audiencia exacta (sin normalizar mayúsculas ni espacios, igual que antes); otra cosa → 400. */
function parseAudience(raw: unknown): BroadcastAudience {
    const value = String(raw || "");
    const audience = BROADCAST_AUDIENCES.find((candidate) => candidate === value);
    if (!audience) throw new BroadcastError("INVALID_AUDIENCE");
    return audience;
}

/** Una imagen subida es aceptable: MIME `image/*`, buffer real y dentro del tope de tamaño. */
function assertValidImage(file: BroadcastUploadFile): void {
    if (!String(file.mimetype || "").toLowerCase().startsWith("image/")) throw new BroadcastError("INVALID_IMAGE_TYPE");
    if (!Buffer.isBuffer(file.buffer)) throw new BroadcastError("INVALID_IMAGE_PAYLOAD");
    if (typeof file.size === "number" && file.size > MAX_BROADCAST_IMAGE_SIZE_BYTES) {
        throw new BroadcastError("IMAGE_TOO_LARGE");
    }
}

/** Valida el lote de imágenes: primero el tope de cantidad, luego cada una en orden. */
function parseImages(files: BroadcastUploadFile[]): BroadcastUploadFile[] {
    if (files.length > MAX_BROADCAST_IMAGES) throw new BroadcastError("TOO_MANY_IMAGES");
    files.forEach(assertValidImage);
    return files;
}

/**
 * Convierte el body multipart y `req.files` en un `SendBroadcastInput` válido, o lanza `BroadcastError`.
 * El orden de las reglas es el del contrato (define qué 400 sale primero): confirm → audiencia →
 * texto o imágenes → largo del texto → imágenes.
 */
export function parseBroadcastInput(body: BroadcastRequestBody | undefined, files: BroadcastRequestFiles): SendBroadcastInput {
    if (!isConfirmed(body?.confirm)) throw new BroadcastError("CONFIRM_REQUIRED");
    const audience = parseAudience(body?.audience);
    const text = String(body?.text || "").trim();
    const uploaded = Array.isArray(files) ? files : [];

    if (!text && uploaded.length === 0) throw new BroadcastError("CONTENT_REQUIRED");
    if (text.length > MAX_BROADCAST_TEXT_LENGTH) throw new BroadcastError("TEXT_TOO_LONG");

    return { audience, text, files: parseImages(uploaded) };
}

/**
 * Valida la entrada del consejo semanal por plantilla, o lanza `BroadcastError`. Mismo orden y mensajes que antes:
 * sin archivo/buffer → `HEADER_IMAGE_REQUIRED`; luego MIME y tamaño (como cualquier imagen de broadcast); luego
 * la audiencia, que aquí sí se normaliza (trim + mayúsculas) antes de la regla compartida.
 */
export function parseWeeklyTipBroadcastInput(
    body: BroadcastRequestBody | undefined,
    file: Express.Multer.File | undefined
): WeeklyTipBroadcastInput {
    if (!file || !Buffer.isBuffer(file.buffer)) throw new BroadcastError("HEADER_IMAGE_REQUIRED");
    assertValidImage(file);
    const audience = parseAudience(String(body?.audience || "").trim().toUpperCase());
    return { audience, file };
}

/** Filtro de destinatarios: `SUSCRITO` → solo suscritos; `NO_SUSCRITO` → todo el que no lo sea (incluye vacío). */
export function buildAudienceFilter(audience: BroadcastAudience): BroadcastAudienceFilter {
    return audience === "SUSCRITO"
        ? { subscriptionStatus: "SUSCRITO" }
        : { subscriptionStatus: { $ne: "SUSCRITO" } };
}
