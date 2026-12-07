// Nombre seguro en disco de los archivos subidos desde el panel (plantillas, video del comprobante). Vive en utils/
// para que lo usen controllers y services sin que un service importe de controllers (§5). Sus regex son constantes
// con nombre de este archivo (§4).
import type { UploadFilenameInput } from "../types/upload.types.js";
import { keepLowercaseAlphanumeric, splitWords } from "./normalize.js";

/** Largo máximo de la base del nombre en disco (sin timestamp, aleatorio ni extensión). */
const MAX_FILENAME_BASE_LENGTH = 80;

/** Todo lo que no es letra minúscula sin acento, dígito, punto, guion o guion bajo: no entra a un nombre en disco. */
const UNSAFE_FILENAME_CHARS = /[^a-z0-9.\-_]/g;

/** Extensión al final del nombre (`.jpg`, `.MP4`): se quita porque la extensión real sale del MIME. */
const FILE_EXTENSION_SUFFIX = /\.[a-z0-9]+$/i;

/** Base segura del nombre: minúsculas, espacios → `-`, sin caracteres raros, recortada y sin su extensión. */
function toSafeFilenameBase(input: UploadFilenameInput): string {
  const { originalName, fallbackBase } = input;
  const dashed = splitWords({ text: String(originalName || fallbackBase).toLowerCase() }).join("-");
  const safeBase = dashed.replace(UNSAFE_FILENAME_CHARS, "").slice(0, MAX_FILENAME_BASE_LENGTH);
  return safeBase.replace(FILE_EXTENSION_SUFFIX, "") || fallbackBase;
}

/** Extensión a partir del MIME declarado (`image/jpeg` → `jpeg`); sin MIME legible → `bin`. */
function toExtensionFromMime(input: UploadFilenameInput): string {
  const subtype = String(input.mimeType || "").split("/")[1] || "";
  return keepLowercaseAlphanumeric({ text: subtype.toLowerCase() }) || "bin";
}

/**
 * Nombre único y seguro para guardar en disco un archivo subido: `<timestamp>-<aleatorio>-<base>.<ext>`.
 * La base sale del nombre original saneado (o `fallbackBase`) y la extensión del MIME, no del nombre del cliente.
 */
export function makeUploadFilename(input: UploadFilenameInput): string {
  const randomPart = Math.random().toString(16).slice(2);
  return `${Date.now()}-${randomPart}-${toSafeFilenameBase(input)}.${toExtensionFromMime(input)}`;
}
