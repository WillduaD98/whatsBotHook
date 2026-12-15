// BD falsa del catálogo de niveles (spec-55 E1, `LoyaltyLevel`) con la semántica de Mongo que usa loyaltyLevel.service:
// el índice único de `number` (un `create` o un `insertMany` que repiten número fallan con 11000; `insertMany` con
// `ordered: false` guarda los demás antes de fallar), `find().sort({ number: 1 }).lean()`, `findOne().lean()`,
// `findOneAndUpdate` con `$set` (devuelve el documento ya cambiado, o `null`), `deleteOne`, `countDocuments` y
// `distinct('number')`. La
// recompensa toma el valor por defecto del schema (""). Los `vi.mock` van en el setup del proyecto o en el archivo de
// test; cada caso arranca vacío. Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  FakeLoyaltyLevelFields,
  FakeLoyaltyLevelFilter,
  FakeLoyaltyLevelRow,
  FakeLoyaltyLevelUpdate,
  GivenLoyaltyLevelInput
} from './loyaltyLevelTest.types.js';

/** Niveles guardados. */
export const loyaltyLevelRows: FakeLoyaltyLevelRow[] = [];

/** El error del índice único de Mongo. */
function duplicateKeyError(): Error {
  return Object.assign(new Error('E11000 duplicate key error collection: loyaltylevels index: number_1'), { code: 11000 });
}

/** El nivel con ese número, si está. */
function rowOf(filter: FakeLoyaltyLevelFilter): FakeLoyaltyLevelRow | undefined {
  return loyaltyLevelRows.find((row) => filter.number === undefined || row.number === filter.number);
}

/** Copia del nivel con ese número, o `null` (`findOne().lean()`). */
function copyOf(filter: FakeLoyaltyLevelFilter): FakeLoyaltyLevelRow | null {
  const row = rowOf(filter);
  return row ? { ...row } : null;
}

/** Guarda un nivel nuevo o falla con 11000 si su número ya existe. */
function insertRow(fields: FakeLoyaltyLevelFields): FakeLoyaltyLevelRow {
  if (loyaltyLevelRows.some((row) => row.number === fields.number)) throw duplicateKeyError();
  const row = { _id: new Types.ObjectId(), number: fields.number, name: fields.name, reward: fields.reward ?? '' };
  loyaltyLevelRows.push(row);
  return { ...row };
}

/** `insertMany(docs, { ordered: false })`: guarda todos los que no chocan; si alguno chocó, falla con 11000 al final. */
function insertManyUnordered(docs: FakeLoyaltyLevelFields[]): FakeLoyaltyLevelRow[] {
  const inserted: FakeLoyaltyLevelRow[] = [];
  let collided = false;
  for (const doc of docs) {
    if (loyaltyLevelRows.some((row) => row.number === doc.number)) collided = true;
    else inserted.push(insertRow(doc));
  }
  if (collided) throw duplicateKeyError();
  return inserted;
}

/** `findOneAndUpdate({ number }, { $set })`: el documento ya cambiado, o `null` si no existe. */
function updateRow(filter: FakeLoyaltyLevelFilter, update: FakeLoyaltyLevelUpdate): FakeLoyaltyLevelRow | null {
  const row = rowOf(filter);
  if (!row) return null;
  Object.assign(row, update.$set);
  return { ...row };
}

/** `deleteOne({ number })`. */
function deleteRow(filter: FakeLoyaltyLevelFilter): { deletedCount: number } {
  const index = loyaltyLevelRows.findIndex((row) => row.number === filter.number);
  if (index === -1) return { deletedCount: 0 };
  loyaltyLevelRows.splice(index, 1);
  return { deletedCount: 1 };
}

/** Las operaciones del modelo, espiables. */
export const loyaltyLevelDb = {
  create: vi.fn((fields: FakeLoyaltyLevelFields) => Promise.resolve(insertRow(fields))),
  insertMany: vi.fn((docs: FakeLoyaltyLevelFields[], _options: { ordered: boolean }) => Promise.resolve().then(() => insertManyUnordered(docs))),
  countDocuments: vi.fn(() => Promise.resolve(loyaltyLevelRows.length))
};

/** Módulo falso de models/LoyaltyLevel.js. */
export const fakeLoyaltyLevelModule = {
  LoyaltyLevel: {
    create: loyaltyLevelDb.create,
    insertMany: loyaltyLevelDb.insertMany,
    countDocuments: loyaltyLevelDb.countDocuments,
    find: () => ({ sort: () => ({ lean: () => Promise.resolve([...loyaltyLevelRows].sort((a, b) => a.number - b.number).map((row) => ({ ...row }))) }) }),
    findOne: (filter: FakeLoyaltyLevelFilter) => ({ lean: () => Promise.resolve(copyOf(filter)) }),
    findOneAndUpdate: (filter: FakeLoyaltyLevelFilter, update: FakeLoyaltyLevelUpdate) => ({ lean: () => Promise.resolve(updateRow(filter, update)) }),
    deleteOne: (filter: FakeLoyaltyLevelFilter) => Promise.resolve(deleteRow(filter)),
    distinct: (_field: 'number') => Promise.resolve(loyaltyLevelRows.map((row) => row.number))
  }
};

/** Deja un nivel guardado antes del caso. */
export function givenLoyaltyLevel(input: GivenLoyaltyLevelInput): void {
  insertRow(input.level);
}

/** Vacía la BD falsa y limpia los espías (antes de cada caso). */
export function resetLoyaltyLevels(): void {
  loyaltyLevelRows.length = 0;
  loyaltyLevelDb.create.mockClear();
  loyaltyLevelDb.insertMany.mockClear();
  loyaltyLevelDb.countDocuments.mockClear();
}
