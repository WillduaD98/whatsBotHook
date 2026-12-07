// Reglas de texto del panel (§4/§25: toda regex vive en client/src/lib/ como constante con nombre y se usa a través
// de una función). Movidas tal cual de Sidebar.tsx y ChatWindow.tsx (spec-08, WD B3).
import type { TextInput } from '../types/text.types';

/** Todo lo que no es dígito. */
const NON_DIGIT = /\D/g;

/** Un salto de línea. */
const LINE_BREAK = /\n/g;

/** Solo los dígitos del texto ("+52 1 55-1234" → "521551234"). */
export function digitsOnly(input: TextInput): string {
  return input.text.replace(NON_DIGIT, '');
}

/** El texto en una sola línea: cada salto de línea pasa a espacio. */
export function toSingleLine(input: TextInput): string {
  return input.text.replace(LINE_BREAK, ' ');
}

/** Los renglones del texto, para mostrarlos con un `<br />` entre cada uno. */
export function splitLines(input: TextInput): string[] {
  return input.text.split('\n');
}
