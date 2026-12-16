// Lectura de un texto JSON que llega de fuera (p. ej. un campo de texto de un multipart, spec-60) sin lanzar: el
// resultado es un valor `unknown` que después revisa su schema de Zod (§17), o la marca de que no era JSON.
import type { TextInput } from "../types/text.types.js";
import type { JsonTextOutcome } from "../types/json.types.js";

/** El texto como JSON (`unknown`, para su schema), o `ok: false` si no es JSON válido. Nunca lanza. */
export function parseJsonText(input: TextInput): JsonTextOutcome {
  try {
    const value: unknown = JSON.parse(input.text);
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}
