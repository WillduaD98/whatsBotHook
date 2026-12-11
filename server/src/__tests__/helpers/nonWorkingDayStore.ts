// BD falsa de los cambios a mano al calendario (spec-50 E1, `NonWorkingDayOverride`) con la semántica de Mongo que usa
// nonWorkingDay.service: `find(filtro, proyección).lean()` (todos o los de un año por rango de texto "YYYY-MM-DD"),
// `findOne({ day }).lean()`, `updateOne({ day }, { $set }, { upsert: true })` y `deleteOne({ day, kind })`. El
// `vi.mock` va en el archivo de test; cada caso arranca vacío. Este archivo NO importa código de la app.
import { vi } from 'vitest';
import type {
  FakeNonWorkingDayFilter,
  FakeNonWorkingDayKey,
  FakeNonWorkingDayOverride,
  FakeNonWorkingDayUpdate,
  NonWorkingDayMatchInput
} from './portfolioTest.types.js';

/** Cambios guardados. */
export const nonWorkingDayOverrides: FakeNonWorkingDayOverride[] = [];

/** ¿El documento cumple el filtro? (día exacto o rango, y tipo si viene). */
function matchesNonWorkingDayFilter(input: NonWorkingDayMatchInput): boolean {
  const { doc, filter } = input;
  if (filter.kind !== undefined && doc.kind !== filter.kind) return false;
  if (filter.day === undefined) return true;
  if (typeof filter.day === 'string') return doc.day === filter.day;
  return doc.day >= filter.day.$gte && doc.day <= filter.day.$lte;
}

/** `find(filter, projection).lean()`: los que cumplen, solo `day` y `kind` (la proyección del service). */
const find = vi.fn((filter: FakeNonWorkingDayFilter, _projection: object) => ({
  lean: () => Promise.resolve(nonWorkingDayOverrides.filter((doc) => matchesNonWorkingDayFilter({ doc, filter })).map((doc) => ({ day: doc.day, kind: doc.kind })))
}));

/** `findOne({ day }, projection).lean()`. */
const findOne = vi.fn((filter: FakeNonWorkingDayFilter, _projection: object) => ({
  lean: () => {
    const doc = nonWorkingDayOverrides.find((candidate) => matchesNonWorkingDayFilter({ doc: candidate, filter }));
    return Promise.resolve(doc ? { day: doc.day, kind: doc.kind } : null);
  }
}));

/** `updateOne({ day }, { $set }, { upsert: true })`. */
const updateOne = vi.fn((filter: FakeNonWorkingDayKey, update: FakeNonWorkingDayUpdate, _options: object) => {
  const existing = nonWorkingDayOverrides.find((doc) => doc.day === filter.day);
  if (existing) Object.assign(existing, update.$set);
  else nonWorkingDayOverrides.push({ day: filter.day, ...update.$set });
  return Promise.resolve({ acknowledged: true, matchedCount: existing ? 1 : 0, modifiedCount: 1 });
});

/** `deleteOne({ day, kind })`. */
const deleteOne = vi.fn((filter: FakeNonWorkingDayFilter) => {
  const index = nonWorkingDayOverrides.findIndex((doc) => matchesNonWorkingDayFilter({ doc, filter }));
  if (index >= 0) nonWorkingDayOverrides.splice(index, 1);
  return Promise.resolve({ acknowledged: true, deletedCount: index >= 0 ? 1 : 0 });
});

/** Módulo falso de models/NonWorkingDayOverride.js. */
export const fakeNonWorkingDayModule = { NonWorkingDayOverride: { find, findOne, updateOne, deleteOne } };

/** Sin cambios guardados. */
export function resetNonWorkingDays(): void {
  nonWorkingDayOverrides.length = 0;
  for (const fake of [find, findOne, updateOne, deleteOne]) fake.mockClear();
}
