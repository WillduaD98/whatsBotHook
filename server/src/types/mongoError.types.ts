// Types de la lectura de errores de MongoDB que comparten varios dominios (cola del webhook, catálogo de palabras de
// campaña). Solo types (§2).

/** Entrada de `isDuplicateKeyError`: lo que se atrapó en un `catch` (frontera: puede ser cualquier valor). */
export type DuplicateKeyErrorInput = {
  error: unknown;
};
