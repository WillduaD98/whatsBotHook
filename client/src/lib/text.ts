// Reglas de texto del panel (§4/§25: toda regex vive en client/src/lib/ como constante con nombre y se usa a través
// de una función). Movidas tal cual de Sidebar.tsx y ChatWindow.tsx (spec-08, WD B3); el buscador del embudo agrega
// la comparación sin acentos (spec-14); la vista "Detalles del contacto" agrega el punto sin doble signo y las
// iniciales del avatar (spec-14 A5b); las líneas de la tarjeta unen sus partes con " · " (spec-32).
import type { JoinPartsInput, TextInput } from '../types/text.types';
import { FUNNEL_AVATAR_INITIALS } from './limits';

/** Todo lo que no es dígito. */
const NON_DIGIT = /\D/g;

/** Un salto de línea. */
const LINE_BREAK = /\n/g;

/** Los acentos que quedan sueltos al separar cada letra de su acento (`normalize('NFD')`). */
const COMBINING_MARKS = /[̀-ͯ]/g;

/** Termina ya en signo de cierre de oración (`.`, `?`, `!` o `…`), con o sin espacios al final. */
const ENDS_WITH_SENTENCE_MARK = /[.?!…]\s*$/;

/** Uno o más espacios (para separar las palabras de un nombre). */
const WHITESPACE = /\s+/;

/** Una letra de cualquier alfabeto (para saber si una palabra empieza con letra y no con número o signo). */
const LETTER = /\p{L}/u;

/** Separador de las partes de una línea corta de la tarjeta ("León · Centro · Con cobertura"). */
const PARTS_SEPARATOR = ' · ';

/**
 * Las partes que hay, unidas con " · " ("$5,000 · 16 semanas"); las `null` se omiten. `null` si no queda ninguna.
 * Una sola copia para las líneas de la tarjeta del embudo (spec-32).
 */
export function joinParts(input: JoinPartsInput): string | null {
  const parts = input.parts.flatMap((part) => (part === null ? [] : [part]));
  return parts.length === 0 ? null : parts.join(PARTS_SEPARATOR);
}

/** El texto para comparar en un buscador: sin acentos y en minúsculas ("María" → "maria"). */
export function foldForSearch(input: TextInput): string {
  return input.text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase();
}

/** Solo los dígitos del texto ("+52 1 55-1234" → "521551234"). */
export function digitsOnly(input: TextInput): string {
  return input.text.replace(NON_DIGIT, '');
}

/** El texto en una sola línea: cada salto de línea pasa a espacio. */
export function toSingleLine(input: TextInput): string {
  return input.text.replace(LINE_BREAK, ' ');
}

/**
 * El texto cerrado con punto, sin doble signo (spec-14 A5b): si ya termina en `.`, `?`, `!` o `…` se deja igual;
 * si no, se le agrega el punto ("me ayudan?" → "me ayudan?", "quiero info" → "quiero info.").
 */
export function withClosingPeriod(input: TextInput): string {
  return ENDS_WITH_SENTENCE_MARK.test(input.text) ? input.text : `${input.text}.`;
}

/**
 * Las iniciales del avatar: la primera letra de las primeras dos palabras que empiezan con letra, en mayúsculas
 * ("maría lópez" → "ML"). Si no hay ninguna (un número), cadena vacía.
 */
export function initialsOf(input: TextInput): string {
  const words = input.text.trim().split(WHITESPACE).filter((word) => LETTER.test(word.charAt(0)));
  return words
    .slice(0, FUNNEL_AVATAR_INITIALS)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** Los renglones del texto, para mostrarlos con un `<br />` entre cada uno. */
export function splitLines(input: TextInput): string[] {
  return input.text.split('\n');
}
