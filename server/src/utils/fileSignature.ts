// Reconoce el tipo real de un archivo por sus primeros bytes, sin confiar en el mimetype que declara el navegador
// (spec-00 F4). Funciones puras, sin dependencias.
import type { FileKind } from "../types/upload.types.js";

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
/** "RIFF" en los bytes 0-3 y "WEBP" en los bytes 8-11. */
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50] as const;
/** "ftyp" en los bytes 4-7: contenedor ISO (MP4 y 3GP). */
const FTYP_SIGNATURE = [0x66, 0x74, 0x79, 0x70] as const;

/** Cuántos bytes se revisan para decidir si un archivo sin firma (CSV) es texto. */
const TEXT_SNIFF_BYTES = 8 * 1024;

/** `buffer` tiene exactamente `bytes` a partir de `offset` (un buffer corto nunca coincide). */
function matchesAt(buffer: Buffer, offset: number, bytes: readonly number[]): boolean {
    if (buffer.length < offset + bytes.length) return false;
    return bytes.every((byte, index) => buffer[offset + index] === byte);
}

/**
 * Tipo real del archivo según su firma: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `RIFF`…`WEBP`;
 * MP4/3GP `ftyp` en los bytes 4-7. Firma desconocida o buffer corto → `null`.
 */
export function detectFileKind(buffer: Buffer): FileKind | null {
    if (matchesAt(buffer, 0, JPEG_SIGNATURE)) return "jpeg";
    if (matchesAt(buffer, 0, PNG_SIGNATURE)) return "png";
    if (matchesAt(buffer, 0, RIFF_SIGNATURE) && matchesAt(buffer, 8, WEBP_SIGNATURE)) return "webp";
    if (matchesAt(buffer, 4, FTYP_SIGNATURE)) return "mp4";
    return null;
}

/** El contenido real del archivo es uno de `kinds`. */
export function hasFileKind(buffer: Buffer, kinds: readonly FileKind[]): boolean {
    const kind = detectFileKind(buffer);
    return kind !== null && kinds.includes(kind);
}

/** Parece texto (p. ej. un CSV, que no tiene firma): sin bytes `0x00` en los primeros 8 KB. */
export function isLikelyText(buffer: Buffer): boolean {
    return !buffer.subarray(0, TEXT_SNIFF_BYTES).includes(0x00);
}
