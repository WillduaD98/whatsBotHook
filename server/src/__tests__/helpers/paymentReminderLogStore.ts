// BD falsa de la bitácora de recordatorios de pago (spec-50 E3, `PaymentReminderLog`) con la semántica de Mongo que usa
// paymentReminderLog.service: la clave única { numeroCredito, dueDay, turn, day } (un upsert o un `create` que chocan
// con una fila de otro estado fallan con 11000, como el índice), `updateOne` con `$set`/`$setOnInsert`, `updateMany`,
// `find(filtro, proyección).lean()`, `find().sort().limit().lean()` y `findOne(clave).lean()`. Los `vi.mock` van en el setup del proyecto o en el
// archivo de test; cada caso arranca vacío. Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  FakeReminderLogFilter,
  FakeReminderLogOptions,
  FakeReminderLogRow,
  FakeReminderLogUpdate,
  GivenReminderLogRowInput,
  ReminderLogMatchInput
} from './paymentReminderLogTest.types.js';

/** Filas guardadas. */
export const reminderLogRows: FakeReminderLogRow[] = [];

/** El error del índice único de Mongo. */
function duplicateKeyError(): Error {
  return Object.assign(new Error('E11000 duplicate key error collection: paymentreminderlogs'), { code: 11000 });
}

/** ¿La fila cumple los campos de igualdad del filtro (crédito, pago y día)? */
function matchesEqualFields(input: ReminderLogMatchInput): boolean {
  const { row, filter } = input;
  return [
    filter.numeroCredito === undefined || row.numeroCredito === filter.numeroCredito,
    filter.dueDay === undefined || row.dueDay === filter.dueDay,
    filter.day === undefined || row.day === filter.day
  ].every(Boolean);
}

/** ¿La fila cumple el turno (igual o `$in`) y el estado (igual o `$nin`)? */
function matchesTurnAndStatus(input: ReminderLogMatchInput): boolean {
  const { turn, status } = input.filter;
  const { row } = input;
  const turnOk = turn === undefined || (typeof turn === 'string' ? row.turn === turn : turn.$in.includes(row.turn));
  const statusOk = status === undefined || (typeof status === 'string' ? row.status === status : !status.$nin.includes(row.status));
  return turnOk && statusOk;
}

/** ¿La fila cumple el filtro? (igualdad, `$in`, `$nin` y `$lt` en los campos que usa el service). */
function matchesReminderLogFilter(input: ReminderLogMatchInput): boolean {
  const { claimedAt } = input.filter;
  const claimedOk = claimedAt === undefined || (input.row.claimedAt !== null && input.row.claimedAt < claimedAt.$lt);
  return matchesEqualFields(input) && matchesTurnAndStatus(input) && claimedOk;
}

/** ¿Ya hay una fila con esa clave? */
function sameKey(row: FakeReminderLogRow, filter: FakeReminderLogFilter | GivenReminderLogRowInput['row']): boolean {
  return row.numeroCredito === filter.numeroCredito && row.dueDay === filter.dueDay && row.turn === filter.turn && row.day === filter.day;
}

/** Una fila nueva con los valores por defecto del schema. */
function newRow(fields: GivenReminderLogRowInput['row']): FakeReminderLogRow {
  const now = new Date();
  return {
    _id: new Types.ObjectId(), reason: null, missingFields: [], metaReason: null, source: 'AUTOMATICO', claimedAt: null,
    createdAt: now, updatedAt: now, ...fields
  };
}

/** `updateOne(filtro, { $set, $setOnInsert }, { upsert })`. */
const updateOne = vi.fn((filter: FakeReminderLogFilter, update: FakeReminderLogUpdate, options?: FakeReminderLogOptions) => {
  const row = reminderLogRows.find((candidate) => matchesReminderLogFilter({ row: candidate, filter }));
  if (row) {
    Object.assign(row, update.$set, { updatedAt: new Date() });
    return Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
  }
  if (!options?.upsert) return Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
  if (reminderLogRows.some((candidate) => sameKey(candidate, filter))) return Promise.reject(duplicateKeyError());
  const { numeroCredito, dueDay, turn, day } = filter;
  if (numeroCredito === undefined || dueDay === undefined || typeof turn !== 'string' || day === undefined) {
    return Promise.reject(new Error('upsert sin la clave completa'));
  }
  const status = typeof filter.status === 'string' ? filter.status : 'PENDIENTE';
  reminderLogRows.push(newRow({ numeroCredito, dueDay, turn, day, status, ...update.$setOnInsert, ...update.$set }));
  return Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
});

/** `updateMany(filtro, { $set })`: cuántas cambió. */
const updateMany = vi.fn((filter: FakeReminderLogFilter, update: FakeReminderLogUpdate) => {
  const rows = reminderLogRows.filter((row) => matchesReminderLogFilter({ row, filter }));
  for (const row of rows) Object.assign(row, update.$set, { updatedAt: new Date() });
  return Promise.resolve({ acknowledged: true, matchedCount: rows.length, modifiedCount: rows.length });
});

/** `create(doc)`: con la clave ya guardada, 11000. */
const create = vi.fn((doc: GivenReminderLogRowInput['row']) => {
  if (reminderLogRows.some((row) => sameKey(row, doc))) return Promise.reject(duplicateKeyError());
  reminderLogRows.push(newRow(doc));
  return Promise.resolve(doc);
});

/** Las que cumplen, como copias (lo que devuelve `.lean()`). */
function matching(filter: FakeReminderLogFilter): FakeReminderLogRow[] {
  return reminderLogRows.filter((row) => matchesReminderLogFilter({ row, filter })).map((row) => ({ ...row }));
}

/** `find(filtro, proyección).lean()` y `find(filtro).sort({ updatedAt: 1 }).limit(n).lean()`. */
const find = vi.fn((filter: FakeReminderLogFilter, _projection?: object) => ({
  lean: () => Promise.resolve(matching(filter)),
  sort: (_order: object) => ({
    limit: (count: number) => ({
      lean: () => Promise.resolve(matching(filter).sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime()).slice(0, count))
    })
  })
}));

/** `findOne(clave, proyección).lean()`: la fila (copia) o null. */
const findOne = vi.fn((filter: FakeReminderLogFilter, _projection?: object) => ({
  lean: () => Promise.resolve(matching(filter)[0] ?? null)
}));

/** Módulo falso de models/PaymentReminderLog.js. */
export const fakePaymentReminderLogModule = { PaymentReminderLog: { updateOne, updateMany, create, find, findOne } };

/** Guarda una fila tal cual (para los casos que empiezan con algo ya escrito). */
export function givenReminderLogRow(input: GivenReminderLogRowInput): void {
  reminderLogRows.push(newRow(input.row));
}

/** Sin filas. */
export function resetReminderLog(): void {
  reminderLogRows.length = 0;
  for (const fake of [updateOne, updateMany, create, find, findOne]) fake.mockClear();
}
