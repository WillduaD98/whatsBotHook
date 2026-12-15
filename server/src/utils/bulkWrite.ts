// Piezas comunes de las cargas masivas con `bulkWrite` (catálogo de créditos y perfil del piloto): la operación de
// upsert, la escritura con errores parciales por fila y el resumen de carga que ve el panel. No conoce ningún modelo:
// cada service le pasa su escritura ya armada.
import { mongo } from "mongoose";
import type {
  BulkWriteErrorInput,
  BulkWriteRunInput,
  BulkWriteSummary,
  LoadSummaryInput,
  UpsertOperationInput
} from "../types/bulkWrite.types.js";
import type { UpsertCreditsResult } from "../types/credit.types.js";

/** Motivo de una operación de `bulkWrite` que falló sin mensaje del driver. */
const WRITE_ERROR_REASON = "Error al escribir en la base de datos";

/**
 * Con `ordered: false`, `bulkWrite` lanza al terminar pero conserva lo que sí se escribió: se leen esos conteos y
 * cada operación fallida se regresa a su fila original. Lo que no es una escritura parcial (red, BD caída, error
 * sin filas) se relanza tal cual (§9: falla nuestra → 500).
 */
export function readPartialBulkWrite(input: BulkWriteErrorInput): BulkWriteSummary {
  const { error } = input;
  if (!(error instanceof mongo.MongoBulkWriteError)) throw error;
  const writeErrors = [error.writeErrors].flat();
  if (writeErrors.length === 0) throw error;

  return {
    insertados: error.upsertedCount,
    actualizados: error.modifiedCount,
    errores: writeErrors.map((writeError) => ({
      fila: input.rowIndexByOperation[writeError.index] ?? writeError.index,
      motivo: writeError.errmsg || WRITE_ERROR_REASON
    }))
  };
}

/**
 * Operación de `bulkWrite` que crea el documento o actualiza esos campos, buscándolo por la llave dada. Los de
 * `insertOnly` van en `$setOnInsert`: solo se escriben al crear (si no hay ninguno, no se manda `$setOnInsert`).
 */
export function toUpsertOperation<TFilter, TFields, TInsertOnly extends object = never>(input: UpsertOperationInput<TFilter, TFields, TInsertOnly>) {
  const { insertOnly } = input;
  const hasInsertOnly = insertOnly !== undefined && Object.keys(insertOnly).length > 0;
  return {
    updateOne: {
      filter: input.filter,
      update: { $set: input.fields, ...(hasInsertOnly && { $setOnInsert: insertOnly }) },
      upsert: true,
      setDefaultsOnInsert: true
    }
  };
}

/**
 * Ejecuta la escritura (con `ordered: false` del lado del service) y devuelve lo creado/cambiado; si falló a medias,
 * los errores quedan por fila (`readPartialBulkWrite`) y cualquier otra falla se relanza.
 */
export async function runBulkWrite(input: BulkWriteRunInput): Promise<BulkWriteSummary> {
  try {
    const result = await input.write();
    return { insertados: result.upsertedCount, actualizados: result.modifiedCount, errores: [] };
  } catch (error) {
    return readPartialBulkWrite({ error, rowIndexByOperation: input.rowIndexByOperation });
  }
}

/** Resumen de una carga: lo recibido, lo escrito y, como omitidas, las filas rechazadas antes y durante la escritura. */
export function toLoadSummary(input: LoadSummaryInput): UpsertCreditsResult {
  const { written = { insertados: 0, actualizados: 0, errores: [] } } = input;
  const errores = [...input.rejected, ...written.errores];
  return {
    recibidos: input.received,
    insertados: written.insertados,
    actualizados: written.actualizados,
    omitidos: errores.length,
    errores
  };
}
