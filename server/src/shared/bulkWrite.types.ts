// Types de las cargas masivas con `bulkWrite` que comparten el catálogo de créditos y el perfil del piloto: lo que
// dejó la escritura y el resumen de carga que ve el panel. Solo types (§2).
import type { UpsertCreditsError, UpsertCreditsResult } from "../types/credit.types.js";

/** Lo que dejó la escritura en BD: cuántos se crearon, cuántos cambiaron y las operaciones que fallaron. */
export type BulkWriteSummary = Pick<UpsertCreditsResult, "insertados" | "actualizados" | "errores">;

/**
 * Entrada de `readPartialBulkWrite`: lo que lanzó `bulkWrite` (sin tipo, viene de un `catch`) y la fila original
 * de cada operación, para regresar cada error a su fila.
 */
export type BulkWriteErrorInput = {
  error: unknown;
  rowIndexByOperation: number[];
};

/** Entrada de `toUpsertOperation`: con qué llave se busca el documento y qué campos se le escriben. */
export type UpsertOperationInput<TFilter, TFields> = {
  filter: TFilter;
  fields: TFields;
};

/** Conteos que devuelve un `bulkWrite` exitoso (los mismos que trae el error de una escritura parcial). */
type BulkWriteCounts = {
  upsertedCount: number;
  modifiedCount: number;
};

/**
 * Entrada de `runBulkWrite`: la escritura ya armada para su modelo (p. ej. `() => Credit.bulkWrite(ops, …)`) y la
 * fila original de cada operación, para regresar cada error a su fila.
 */
export type BulkWriteRunInput = {
  write: () => Promise<BulkWriteCounts>;
  rowIndexByOperation: number[];
};

/**
 * Entrada de `toLoadSummary`: cuántas filas llegaron, las rechazadas antes de escribir y lo que dejó la escritura
 * (sin escritura = nada creado ni cambiado).
 */
export type LoadSummaryInput = {
  received: number;
  rejected: UpsertCreditsError[];
  written?: BulkWriteSummary | undefined;
};
