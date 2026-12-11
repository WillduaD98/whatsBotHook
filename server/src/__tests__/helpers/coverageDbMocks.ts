// BD falsa de la cobertura configurable (spec-10, proyecto vitest "cobertura"): los modelos CoverageState,
// CoverageCity, CoverageCircle, CoverageChange y CoverageCounter. Solo existen las operaciones de Mongoose que el
// Implementador declaró por modelo (spec-10 "Contrato técnico", opción A de Tests); los `vi.mock` están en
// setup/coverage.setup.ts. Este archivo NO importa código de la app: el setup lo carga dentro de `vi.hoisted` y los
// tests lo importan, así todos usan la misma instancia de cada `vi.fn`.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type { SavedAsInput, WriteByIdFilter } from './coverageTest.types.js';

/** Id que la BD falsa le da al estado que se crea. */
export const NEW_STATE_ID = '64b7f0c2a1b2c3d4e5f61009';
/** Id que la BD falsa le da a la ciudad que se crea. */
export const NEW_CITY_ID = '64b7f0c2a1b2c3d4e5f61109';
/** Id que la BD falsa le da a la zona (círculo) que se crea. */
export const NEW_CIRCLE_ID = '64b7f0c2a1b2c3d4e5f61209';
/** Id que la BD falsa le da al registro de cambios que se escribe. */
export const NEW_CHANGE_ID = '64b7f0c2a1b2c3d4e5f61309';
/** Momento (createdAt/updatedAt) con que la BD falsa guarda lo que se crea. */
export const NEW_AT = new Date('2026-12-03T15:30:00.000Z');

/**
 * Un `vi.fn` por operación de un modelo de estado, ciudad o zona: listado `find({}).sort({ name: 1 }).lean()`,
 * `findById(id).lean()`, `create(doc)` y `findOneAndUpdate(filtro, { $set }, { returnDocument: 'after' }).lean()`. La cadena es la
 * implementación del `vi.fn` y `mockReset` (vitest 3) la restaura.
 */
function createEntityModelFake() {
  const fake = {
    listLean: vi.fn(),
    byIdLean: vi.fn(),
    updatedLean: vi.fn(),
    create: vi.fn(),
    sort: vi.fn(() => ({ lean: fake.listLean })),
    find: vi.fn(() => ({ sort: fake.sort })),
    findById: vi.fn(() => ({ lean: fake.byIdLean })),
    findOneAndUpdate: vi.fn((_filter: WriteByIdFilter, _update: object, _options: object) => ({ lean: fake.updatedLean }))
  };
  return fake;
}

/** Registro de cambios: solo se escribe (`create`) y se lee `find({}).sort({ at: -1 }).limit(N).lean()`. */
function createChangeModelFake() {
  const fake = {
    changesLean: vi.fn(),
    create: vi.fn(),
    limit: vi.fn(() => ({ lean: fake.changesLean })),
    sort: vi.fn(() => ({ limit: fake.limit })),
    find: vi.fn(() => ({ sort: fake.sort }))
  };
  return fake;
}

/**
 * Contador del tope de 9 activos (opción A): `updateOne` (upsert con `$setOnInsert` y el `$inc: -1` que regresa el
 * lugar) y `findOneAndUpdate({ activeCount: { $lt: 9 } }, { $inc: 1 }, { returnDocument: 'after' }).lean()` (null = tope lleno).
 */
function createCounterModelFake() {
  const fake = {
    reserveLean: vi.fn(),
    updateOne: vi.fn(),
    findOneAndUpdate: vi.fn(() => ({ lean: fake.reserveLean }))
  };
  return fake;
}

/** La BD falsa completa de la cobertura. */
export const coverageDb = {
  state: createEntityModelFake(),
  city: createEntityModelFake(),
  circle: createEntityModelFake(),
  change: createChangeModelFake(),
  counter: createCounterModelFake()
};

/** Módulo falso de models/CoverageState.ts. */
export const fakeCoverageStateModule = { CoverageState: coverageDb.state };
/** Módulo falso de models/CoverageCity.ts. */
export const fakeCoverageCityModule = { CoverageCity: coverageDb.city };
/** Módulo falso de models/CoverageCircle.ts. */
export const fakeCoverageCircleModule = { CoverageCircle: coverageDb.circle };
/** Módulo falso de models/CoverageChange.ts. */
export const fakeCoverageChangeModule = { CoverageChange: coverageDb.change };
/** Módulo falso de models/CoverageCounter.ts. */
export const fakeCoverageCounterModule = { CoverageCounter: coverageDb.counter };

/** Todos los `vi.fn` de la BD falsa (para limpiar y para revisar que un caso no tocó la BD). */
export function allCoverageDbFakes(): ReturnType<typeof vi.fn>[] {
  return Object.values(coverageDb).flatMap((model) => Object.values(model));
}

/**
 * Cada caso arranca con la BD vacía y sin errores: listados vacíos, ningún id encontrado, el contador con lugar
 * libre y cada `create` devuelve lo que se le mandó con su id nuevo y sus fechas (como el documento de Mongoose).
 */
export function resetCoverageDb(): void {
  for (const fake of allCoverageDbFakes()) fake.mockReset();
  for (const model of [coverageDb.state, coverageDb.city, coverageDb.circle]) {
    model.listLean.mockResolvedValue([]);
    model.byIdLean.mockResolvedValue(null);
    model.updatedLean.mockResolvedValue(null);
  }
  coverageDb.state.create.mockImplementation(savedAs({ id: NEW_STATE_ID }));
  coverageDb.city.create.mockImplementation(savedAs({ id: NEW_CITY_ID }));
  coverageDb.circle.create.mockImplementation(savedAs({ id: NEW_CIRCLE_ID }));
  coverageDb.change.create.mockImplementation(savedAs({ id: NEW_CHANGE_ID }));
  coverageDb.change.changesLean.mockResolvedValue([]);
  coverageDb.counter.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
  coverageDb.counter.reserveLean.mockResolvedValue({ _id: 'reserved', activeCount: 1 });
}

/** `create` falso: el documento guardado es lo que se mandó + `_id` nuevo, timestamps y `__v`. */
function savedAs(input: SavedAsInput) {
  const objectId = new Types.ObjectId(input.id);
  return (doc: object) => Promise.resolve({ ...doc, _id: objectId, createdAt: NEW_AT, updatedAt: NEW_AT, __v: 0 });
}
