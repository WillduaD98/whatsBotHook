// Types de la escritura genérica de CSV de `utils/csv.ts` (spec-23, punto 7). Solo types (§2).

/** Valor de una celda al escribir un CSV: texto o número. Sin null ni undefined (regla 6 del punto 7). */
export type CsvValue = string | number;

/** Entrada de la escritura de una celda. */
export type CsvValueInput = {
  value: CsvValue;
};

/** Entrada de `serializeCsv`: las filas en orden (la primera suele ser el encabezado). */
export type CsvSerializeInput = {
  rows: readonly (readonly CsvValue[])[];
};
