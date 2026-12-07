// Lectura de errores de MongoDB (puro): reconoce los que el negocio convierte en un desenlace esperado (§9), para
// atrapar solo esos y relanzar todo lo demás. Lo comparten la cola del webhook y el catálogo de palabras de campaña.
import type { DuplicateKeyErrorInput } from "../shared/mongoError.types.js";

/** Código de MongoDB de "clave duplicada": se violó un índice único. */
const MONGO_DUPLICATE_KEY_CODE = 11000;

/**
 * El error es de clave duplicada de MongoDB (código 11000), sin `any` ni `as`: basta con que traiga `code === 11000`
 * (así llega del driver, de Mongoose y del `upsert` que choca con el índice único).
 */
export function isDuplicateKeyError(input: DuplicateKeyErrorInput): boolean {
  const { error } = input;
  return typeof error === "object" && error !== null && "code" in error && error.code === MONGO_DUPLICATE_KEY_CODE;
}
