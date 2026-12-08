// Reglas de texto del bot (spec-03b, CLAUDE.md §4: toda regex vive en utils/ como constante con nombre y se usa a
// través de una función). Funciones puras sobre texto normalizado con utils/normalize.ts.
import type { TextInput } from "../types/text.types.js";
import { normalizeText } from "./normalize.js";

/** Palabras que, escritas solas, sacan al cliente de un flujo y lo regresan al menú principal. */
const MENU_EXIT_WORDS: readonly string[] = ["menu", "0", "regresar"];

/** Caracteres con significado especial dentro de una regex (`.`, `*`, `(`, `[`…). */
const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g;

/**
 * Orden de volver al menú (E17), sobre el texto en forma `toExitCandidate`: "regresar al menú" → "regresaralmenu".
 * El conector acepta `al`, `l` y `a` porque la compactación junta letras repetidas ("regresa al menú" →
 * "regresalmenu") y el cliente a veces omite la "l" ("regresar a menú" → "regresaramenu").
 */
const RETURN_TO_MENU_PATTERN = /^(regresa|regresar|regreso|regresame)(al|l|a)?(menu|inicio)?$/;

/** waId mexicano en el formato interno: `52` + 10 dígitos, nada más. */
const MEXICAN_WAID_PATTERN = /^52\d{10}$/;
/** Entero sin signo escrito solo con dígitos ("0", "12"; no "1.5", "-3" ni "siete"). */
const UNSIGNED_INTEGER_PATTERN = /^\d+$/;

/** Texto que empieza con la palabra "solo" suelta ("solo saludar"; no "soloman"). */
const STARTS_WITH_SOLO_PATTERN = /^solo\b/;

/** Menciona ser cliente: "cliente", "soy cliente", "ya soy cliente"… (sobre texto en forma `normalizeText`). */
const CLIENTE_PATTERN = /\b(soy cliente|cliente)\b/;

/** Niega ser cliente: "no soy cliente", "aun no soy cliente", "todavia no soy cliente", "no cliente". */
const NOT_CLIENTE_PATTERN = /\bno (soy )?cliente\b/;

/** Dos o más espacios seguidos (solo el carácter espacio; tabs y saltos de línea no cuentan). */
const REPEATED_SPACES = / {2,}/g;

/** Un salto de línea (`\r` o `\n`) o un tab en cualquier parte del texto. */
const LINE_BREAK_OR_TAB = /[\r\n\t]/;

/**
 * Compacta los espacios repetidos a uno ("más     plazos" → "más plazos"). Solo espacios: tabs y saltos de línea
 * quedan igual (Meta no acepta más de 4 espacios seguidos en una variable de plantilla).
 */
export function collapseRepeatedSpaces(input: TextInput): string {
  return input.text.replace(REPEATED_SPACES, " ");
}

/** El texto trae un salto de línea o un tab (Meta no los acepta dentro de una variable de plantilla). */
export function hasLineBreakOrTab(input: TextInput): boolean {
  return LINE_BREAK_OR_TAB.test(input.text);
}

/** El texto (forma `stripAccents`) empieza con la palabra "solo" suelta (E26: pide usar los botones). */
export function startsWithSoloWord(input: TextInput): boolean {
  return STARTS_WITH_SOLO_PATTERN.test(input.text);
}

/** El texto es un waId mexicano en el formato interno (`52` + 10 dígitos, ya normalizado con `normalizeTo`). */
export function isMexicanWaId(input: TextInput): boolean {
  return MEXICAN_WAID_PATTERN.test(input.text);
}

/** El texto es un entero ≥ 0 escrito solo con dígitos. */
export function isUnsignedInteger(input: TextInput): boolean {
  return UNSIGNED_INTEGER_PATTERN.test(input.text);
}

/**
 * El texto (forma `toExitCandidate`) es "regresar (al) (menú|inicio)" o una variante tolerada. No incluye el atajo
 * `0`: esa regla de negocio vive en el mapper (`isReturnToMenuCommand`).
 */
export function matchesReturnToMenu(input: TextInput): boolean {
  return RETURN_TO_MENU_PATTERN.test(input.text);
}

/**
 * El texto crudo, ya normalizado con `normalizeText`, es exactamente "menu", "0" o "regresar": el cliente pide
 * salir del flujo en curso ("Menú", " REGRESAR ").
 */
export function isMenuExitWord(input: TextInput): boolean {
  return MENU_EXIT_WORDS.includes(normalizeText(input.text));
}

/**
 * El texto crudo dice que ES cliente ("cliente", "soy cliente", "ya soy cliente") para entrar al flujo de cliente
 * sin tocar botón (E15). Si la frase lo niega ("no soy cliente", "aun/todavia no soy cliente", "no cliente") → `false`
 * (spec-02 Fase 1c). Se evalúa sobre el texto en forma `normalizeText` (sin acentos, minúsculas).
 */
export function isClienteText(input: TextInput): boolean {
  const normalized = normalizeText(input.text);
  return CLIENTE_PATTERN.test(normalized) && !NOT_CLIENTE_PATTERN.test(normalized);
}

/**
 * Escapa los caracteres especiales para usar el texto como literal dentro de una regex (p. ej. un `$regex` de
 * Mongo armado con lo que escribió el usuario): "1.5" busca "1.5" y no "1 cualquier-carácter 5" (§24).
 */
export function escapeRegex(input: TextInput): string {
  return input.text.replace(REGEX_SPECIAL_CHARS, "\\$&");
}

/** Patrón "empieza con este texto literal" (escapado), p. ej. para buscar en Mongo un mensaje por su inicio. */
export function startsWithLiteral(input: TextInput): RegExp {
  return new RegExp(`^${escapeRegex(input)}`);
}
