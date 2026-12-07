// Huella de un archivo con `crypto` de Node (spec-12): identifica la misma imagen aunque llegue dos veces o en otra
// solicitud. Función pura, sin dependencias externas.
import { createHash } from "crypto";
import type { FileBufferInput } from "../types/upload.types.js";

/** Huella sha256 del contenido, en hexadecimal (64 caracteres). */
export function sha256Hex(input: FileBufferInput): string {
  return createHash("sha256").update(input.buffer).digest("hex");
}
