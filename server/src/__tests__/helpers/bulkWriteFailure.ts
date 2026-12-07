// Error de escritura parcial de `bulkWrite` para los tests de las cargas masivas (catálogo de créditos y perfil del
// piloto). Es un `MongoBulkWriteError` REAL del driver (sus getters upsertedCount/modifiedCount leen su `result`).
// El driver solo exporta esa clase en runtime: `BulkWriteResult` y `WriteError` existen en sus types pero no se
// pueden construir, así que su `result` y sus `writeErrors` se arman con los campos que el driver expone y se
// estrechan con un guard que verifica esos campos (sin `as`).
import { mongo } from 'mongoose';
import type { BulkWriteFailureFixtureInput } from './credits.types.js';

/** Resultado de `bulkWrite` con los conteos que expone el driver (los que lee `MongoBulkWriteError`). */
function isBulkWriteResult(value: unknown): value is mongo.BulkWriteResult {
  return (
    typeof value === 'object' && value !== null &&
    'upsertedCount' in value && typeof value.upsertedCount === 'number' &&
    'modifiedCount' in value && typeof value.modifiedCount === 'number'
  );
}

/** Operación rechazada con su posición y mensaje, como los expone `WriteError`. */
function isWriteError(value: unknown): value is mongo.WriteError {
  return (
    typeof value === 'object' && value !== null &&
    'index' in value && typeof value.index === 'number' &&
    'errmsg' in value && typeof value.errmsg === 'string'
  );
}

/** Error de escritura parcial tal como lo lanza el driver con `ordered: false`. */
export function bulkWriteFailure(input: BulkWriteFailureFixtureInput): mongo.MongoBulkWriteError {
  const writeErrors = input.writeErrors.filter((rejected) => isWriteError(rejected));
  const result = { upsertedCount: input.upsertedCount, modifiedCount: input.modifiedCount };
  if (!isBulkWriteResult(result) || writeErrors.length !== input.writeErrors.length) {
    throw new Error('Fixture de bulkWrite mal armado');
  }
  return new mongo.MongoBulkWriteError({ message: 'bulk write failed', code: 11000, writeErrors }, result);
}
