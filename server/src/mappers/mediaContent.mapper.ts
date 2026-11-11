// Decide con qué Content-Type y Content-Disposition se sirve un archivo de media de cliente,
// a partir del mimeType guardado en BD (nunca del nombre del archivo).
// Solo los tipos de la allowlist se muestran `inline`; cualquier otro se fuerza a descarga como binario,
// para que un mimeType raro (text/html, image/svg+xml) no ejecute nada en el origen del panel.
import type { MediaContentHeaders } from "../types/media.types.js";

/** Tipos que el panel puede mostrar inline sin riesgo de ejecutar script (sin SVG ni HTML). */
const INLINE_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/amr",
  "video/mp4",
  "video/3gpp"
] as const;

/** Content-Type de respaldo cuando el mimeType guardado falta o no es de la allowlist. */
const FALLBACK_MEDIA_MIME_TYPE = "application/octet-stream";

/** Quita parámetros (`audio/ogg; codecs=opus` → `audio/ogg`), espacios y mayúsculas. */
function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

function isInlineMediaMimeType(mimeType: string): boolean {
  return INLINE_MEDIA_MIME_TYPES.some((allowed) => allowed === mimeType);
}

/**
 * Traduce el mimeType guardado a los headers de respuesta. Un tipo de la allowlist se sirve `inline`
 * con ese tipo; uno ausente o desconocido sale como `application/octet-stream` + `attachment`.
 */
export function toMediaContentHeaders(storedMimeType: string | null | undefined): MediaContentHeaders {
  const normalized = normalizeMimeType(storedMimeType ?? "");
  if (isInlineMediaMimeType(normalized)) {
    return { contentType: normalized, contentDisposition: "inline" };
  }
  return { contentType: FALLBACK_MEDIA_MIME_TYPE, contentDisposition: "attachment" };
}
