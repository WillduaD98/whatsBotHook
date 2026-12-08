// Valores fijos del reporte de "no te entendí" (spec-23 paso 1): encabezados de los dos CSV, sus notas y la semana
// desde la que existe el 3.º seguido. Solo valores: los types viven en types/unknownReport.types.ts.

/**
 * Lunes de la semana en que empezó el aviso del 3.º "no te entendí" seguido (spec-14, 2026-12-07, que fue lunes).
 * Antes de esa semana, "llegaron al 3.º" no se puede medir y el resumen lo deja vacío.
 */
export const UNKNOWN_ESCALATION_FIRST_WEEK = "2026-12-07";

/** Nombre del archivo del resumen por semana. */
export const UNKNOWN_SUMMARY_FILE_NAME = "resumen-semanal.csv";

/** Nombre del archivo de la muestra anonimizada. */
export const UNKNOWN_SAMPLE_FILE_NAME = "muestra.csv";

/** Notas al inicio del resumen (spec-23, decisión 5 y precisión c): qué no se puede medir y qué es "cliente". */
export const UNKNOWN_SUMMARY_NOTES: readonly string[] = [
  `Antes de la semana del ${UNKNOWN_ESCALATION_FIRST_WEEK} no existía el aviso del 3.º seguido: "llegaron al 3.º" queda vacío.`,
  "Cliente = el teléfono tiene un crédito en el catálogo al momento de correr el reporte, no cuando escribió.",
  "El % es sobre los mensajes de texto entrantes de la semana; el 3.º cuenta también en los no entendidos.",
  "Semanas de lunes a domingo, en hora de México."
];

/** Encabezado de la tabla del resumen, en el orden de sus columnas. */
export const UNKNOWN_SUMMARY_HEADER: readonly string[] = [
  "semana (lunes)",
  "entrantes de texto",
  "no entendí (total)",
  "no entendí a un texto",
  "% de los textos",
  "no entendí a otro tipo",
  "no entendí sin entrante en 10 min",
  "llegaron al 3.º"
];

/** Encabezado de la muestra; `destino_correcto` va vacío para que WD lo etiquete en el paso 3. */
export const UNKNOWN_SAMPLE_HEADER: readonly string[] = ["fecha", "texto", "cliente", "destino_correcto"];

/** Valor de la columna "cliente" de la muestra. */
export const UNKNOWN_SAMPLE_CLIENT_LABELS = { yes: "sí", no: "no" } as const;
