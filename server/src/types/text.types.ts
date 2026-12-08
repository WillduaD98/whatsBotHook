// Types de entrada de las normalizaciones de texto de `utils/normalize.ts` (spec-03b), que usan varios dominios
// (bot, cobertura, piloto). Solo types (§2).

/** Entrada de una normalización de texto: el texto a transformar (puede venir vacío). */
export type TextInput = {
  text: string;
};

/** Entrada de `truncateText`: el texto y cuántos caracteres (code points) puede tener como máximo. */
export type TruncateTextInput = TextInput & {
  maxLength: number;
};
