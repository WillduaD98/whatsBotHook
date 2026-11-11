// Lectura tipada de respuestas JSON en tests HTTP: `JSON.parse` devuelve `any`, aquí se estrecha con un guard (R24).
import type { JsonBody } from './broadcastTest.types.js';

/** Narrowing real: solo un objeto plano (no null ni array) es un cuerpo de respuesta. */
function isJsonBody(value: unknown): value is JsonBody {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parsea el texto de la respuesta; si no es un objeto JSON, falla el test. */
export function parseJson(text: string): JsonBody {
  const parsed: unknown = JSON.parse(text);
  if (!isJsonBody(parsed)) throw new Error('La respuesta no es un objeto JSON');
  return parsed;
}
