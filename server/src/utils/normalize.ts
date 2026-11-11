// Normalizaciones puras de texto e identificadores (spec-01 Tarea 0e): viven aquí para que mappers y services
// las usen sin que un mapper importe de un service (CLAUDE.md §5, regla pure-no-io). Los services de origen
// las re-exportan para no cambiar a quien ya las importa de ahí.

/**
 * Texto canónico para comparar lo que escribe el cliente: minúsculas, sin acentos, letras repetidas
 * reducidas ("holaaaa" → "holaa"), signos → espacio y espacios colapsados con trim.
 */
export function normalizeText(input: string): string {
  return (input || "")
    .toLowerCase()
    .trim()
    // quita acentos
    .normalize("NFD")
    .replace(/[\u{0300}-\u{036f}]/gu, "")
    // reduce letras repetidas tipo "holaaaa" -> "holaa"
    .replace(/([a-z])\1{2,}/g, "$1$1")
    // quita signos raros, deja letras/numeros/espacios
    .replace(/[^a-z0-9\s]/g, " ")
    // colapsa espacios y TRIM final para eliminar espacios de borde generados
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Forma canónica de un número de crédito (clave de búsqueda/índice): solo dígitos.
 * `null`/`undefined` → `""`.
 */
export function normalizeCreditNumber(raw: unknown): string {
  return String(raw ?? "").replace(/\D/g, "");
}

/**
 * waId en el formato interno: el prefijo mexicano `521` + 10 dígitos (13 en total) pasa a `52…`
 * (el `1` es indicativo de móvil); cualquier otro valor se devuelve igual.
 */
export function normalizeTo(waId: string): string {
  // Caso México: a veces llega con prefijo 521 (13 dígitos) donde el '1' es indicativo
  if (waId.startsWith("521") && waId.length === 13) {
    // Retorna con prefijo 52 (quita el '1' para mantener consistencia interna)
    return "52" + waId.slice(3);
  }
  // Si no requiere normalización, devuelve el valor original
  return waId;
}
