// BD falsa de las marcas del sistema (`SystemFlag`, spec-56 E1b-1), con la semántica de Mongo que usa
// services/creditsUploadLock.service.ts: índice único en `key` (un upsert que no encuentra pero choca con una marca
// existente truena con el 11000 real del driver), toma "si ya venció" (`expiresAt <= now`), renovación y liberación
// solo del dueño, y la lectura con `.lean()`. La usan los proyectos que montan las rutas con el 409 o importan los
// barridos; cada caso arranca sin marca (ninguna carga en curso, el estado normal).
import { mongo } from 'mongoose';
import { vi } from 'vitest';
import type {
  FailSystemFlagReadInput,
  FakeFlagAcquireFilter,
  FakeFlagKeyFilter,
  FakeFlagOwnerFilter,
  FakeFlagUpdate,
  FakeSystemFlag,
  GivenSystemFlagInput
} from './systemFlagStoreTest.types.js';

const flags: FakeSystemFlag[] = [];
let nextReadError: Error | null = null;

/** El error real de clave duplicada (índice único de `key`). */
function duplicateKeyError(): Error {
  return new mongo.MongoServerError({ message: 'E11000 duplicate key error collection: systemflags index: key_1', code: 11000 });
}

/** `findOneAndUpdate(filtro, $set, { upsert: true })` de la toma. */
function acquire(filter: FakeFlagAcquireFilter, update: FakeFlagUpdate, _options: object) {
  const current = flags.find((flag) => flag.key === filter.key);
  if (current && current.expiresAt.getTime() > filter.expiresAt.$lte.getTime()) return Promise.reject(duplicateKeyError());
  const taken = { key: filter.key, ownerId: update.$set.ownerId ?? '', expiresAt: update.$set.expiresAt };
  if (current) Object.assign(current, taken);
  else flags.push(taken);
  return Promise.resolve(null);
}

/** `updateOne` de la renovación: solo la marca de ese dueño. */
function renew(filter: FakeFlagOwnerFilter, update: FakeFlagUpdate) {
  const current = flags.find((flag) => flag.key === filter.key && flag.ownerId === filter.ownerId);
  if (current) current.expiresAt = update.$set.expiresAt;
  return Promise.resolve({ matchedCount: current ? 1 : 0, modifiedCount: current ? 1 : 0 });
}

/** `deleteOne` de la liberación: solo la marca de ese dueño. */
function release(filter: FakeFlagOwnerFilter) {
  const index = flags.findIndex((flag) => flag.key === filter.key && flag.ownerId === filter.ownerId);
  if (index !== -1) flags.splice(index, 1);
  return Promise.resolve({ deletedCount: index === -1 ? 0 : 1 });
}

/** `findOne({ key }, proyección).lean()`: copia de la marca (solo su vencimiento) o `null`. */
function read(filter: FakeFlagKeyFilter, _projection: object) {
  const error = nextReadError;
  nextReadError = null;
  const current = flags.find((flag) => flag.key === filter.key);
  return { lean: () => (error ? Promise.reject(error) : Promise.resolve(current ? { expiresAt: new Date(current.expiresAt) } : null)) };
}

/** Los métodos del modelo falso (sus implementaciones se reponen en `resetSystemFlags`, también tras `resetAllMocks`). */
export const systemFlagDb = {
  findOneAndUpdate: vi.fn(acquire),
  updateOne: vi.fn(renew),
  deleteOne: vi.fn(release),
  findOne: vi.fn(read)
};

/** El módulo `models/SystemFlag.js` falso, para `vi.mock`. */
export const fakeSystemFlagModule = { SystemFlag: systemFlagDb };

/** Sin marca y sin fallos; repone las implementaciones. */
export function resetSystemFlags(): void {
  flags.length = 0;
  nextReadError = null;
  systemFlagDb.findOneAndUpdate.mockReset().mockImplementation(acquire);
  systemFlagDb.updateOne.mockReset().mockImplementation(renew);
  systemFlagDb.deleteOne.mockReset().mockImplementation(release);
  systemFlagDb.findOne.mockReset().mockImplementation(read);
}

/** Siembra una marca como la deja la app (una toma de otra carga). */
export function givenSystemFlag(input: GivenSystemFlagInput): void {
  flags.push({ ...input.flag });
}

/** Copia de las marcas guardadas. */
export function storedSystemFlags(): FakeSystemFlag[] {
  return flags.map((flag) => ({ ...flag, expiresAt: new Date(flag.expiresAt) }));
}

/** La próxima lectura de la marca truena con ese error (la BD no responde). */
export function failSystemFlagRead(input: FailSystemFlagReadInput): void {
  nextReadError = input.error;
}
