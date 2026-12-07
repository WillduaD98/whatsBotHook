// Types de los tests del catálogo de créditos (spec-03b 2c-1): listado (GET /api/credits), carga por CSV
// (POST /api/credits/upload) y la escritura parcial de `bulkWrite`. Solo types (CLAUDE.md §2).
import type { HttpText } from './broadcastTest.types.js';

/** Entrada de la carga por CSV: el contenido del archivo, o `null` para mandar la petición sin archivo. */
export type CsvUploadInput = {
  csv: string | null;
};

/** Entrada de la verificación de un rechazo 400 de la carga: la respuesta y el mensaje esperado. */
export type RejectedUploadInput = HttpText & {
  message: string;
};

/** Una operación que BD rechazó dentro del `bulkWrite`: su posición en la lista de operaciones y el mensaje. */
export type BulkWriteRejectedOperation = {
  index: number;
  errmsg: string;
};

/**
 * Entrada del error de escritura parcial que arma el test: lo que sí se escribió y las operaciones rechazadas.
 * (No es `BulkWriteFailureInput` de types/credit.types.ts, que es la entrada del lector del service.)
 */
export type BulkWriteFailureFixtureInput = {
  upsertedCount: number;
  modifiedCount: number;
  writeErrors: BulkWriteRejectedOperation[];
};
