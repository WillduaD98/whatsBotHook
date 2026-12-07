// Types de entrada de las normalizaciones de texto de `utils/normalize.ts` (spec-03b). Las usan varios dominios
// (bot, cobertura, piloto), por eso viven en `shared/` (§2). Solo types.

/** Entrada de una normalización de texto: el texto a transformar (puede venir vacío). */
export type TextInput = {
  text: string;
};
