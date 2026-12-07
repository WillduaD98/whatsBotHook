// Errores del disco que se tratan como resultado esperado (spec-12): "el archivo no existe". Cualquier otra falla del
// disco (permisos, demasiados archivos abiertos…) es nuestra y se relanza (§9). Sin `instanceof` ni `as`.
import type { UnknownValueInput } from "../shared/unknownReaders.types.js";
import { readField } from "./unknownReaders.js";

/**
 * Códigos de Node que significan "el archivo no está": `ENOENT` (no existe el archivo o la carpeta) y `ENOTDIR` (una
 * parte de la ruta no es carpeta, así que el archivo tampoco puede estar ahí). WD 2026-12-05: una sola función, la más
 * completa.
 */
const FILE_NOT_FOUND_CODES = ["ENOENT", "ENOTDIR"] as const;

/** El error que lanzó `fs` es "el archivo no está" (`code` `ENOENT` o `ENOTDIR`). */
export function isFileNotFoundError(input: UnknownValueInput): boolean {
  const code = readField({ source: input.value, key: "code" });
  return FILE_NOT_FOUND_CODES.some((notFoundCode) => notFoundCode === code);
}
