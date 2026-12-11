// Arnés HTTP de los tests de /api/coverage/* (spec-10, proyecto vitest "cobertura"): monta el router REAL de `/api`
// (routes/api/index.ts, así también se prueba que la cobertura está montada) con requireAuth real y el errorHandler
// de la app, sobre express() en un puerto efímero. Antes de cada caso deja la BD falsa vacía y silencia los logs.
// Al importarlo registra los hooks de arranque y limpieza; se importa después de los mocks del setup del proyecto.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { env } from '../../config/env.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { apiRouter } from '../../routes/api/index.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { allCoverageDbFakes, coverageDb, resetCoverageDb } from './coverageDbMocks.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import type { CounterKeyInput } from '../../types/coverage.types.js';
import type { ChangeLoggedInput, WriteCallInput } from './coverageTest.types.js';
import type { PanelRequestInput } from './panelRoutes.types.js';

/** Usuario del panel que firma el token (el `sub`): es el `actor` del registro de cambios. */
export const PANEL_USER = 'panel-tester';

let testServer: HttpTestServer;

/** Token como lo emite el login del panel (`{ sub: username }`), firmado con el JWT_SECRET de prueba. */
const panelToken = jwt.sign({ sub: PANEL_USER }, env.JWT_SECRET, { expiresIn: '5m' });

/** Petición a una ruta bajo `/api`; por defecto con el token válido del panel. */
export function coverageRequest(input: PanelRequestInput): Promise<HttpText> {
  const authorization = input.authorization === undefined ? `Bearer ${panelToken}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}

/** El caso no tocó la BD (ni lecturas ni escrituras). */
export function expectNoDbCall(): void {
  for (const fake of allCoverageDbFakes()) expect(fake).not.toHaveBeenCalled();
}

/**
 * No se escribió nada: ni alta, ni edición, ni registro de cambios, ni se regresó un lugar del tope. El intento de
 * reservar (que el tope lleno rechaza) no cuenta como escritura.
 */
export function expectNoWrite(): void {
  for (const model of [coverageDb.state, coverageDb.city, coverageDb.circle]) {
    expect(model.create).not.toHaveBeenCalled();
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  }
  expect(coverageDb.change.create).not.toHaveBeenCalled();
  expectNotReleased();
}

/**
 * Se reservó un lugar del tope de 9 activos (opción A): upsert del contador con `$setOnInsert` y `$inc: 1` solo si
 * hay menos de 9.
 */
export function expectReserved(input: CounterKeyInput): void {
  expect(coverageDb.counter.updateOne).toHaveBeenCalledWith({ _id: input.key }, { $setOnInsert: { activeCount: 0 } }, { upsert: true });
  expect(coverageDb.counter.findOneAndUpdate).toHaveBeenCalledWith(
    { _id: input.key, activeCount: { $lt: 9 } },
    { $inc: { activeCount: 1 } },
    { returnDocument: 'after' }
  );
}

/** Se regresó un lugar del tope (`$inc: -1`): al desactivar o cuando la escritura reservada falló. */
export function expectReleased(input: CounterKeyInput): void {
  expect(coverageDb.counter.updateOne).toHaveBeenCalledWith({ _id: input.key }, { $inc: { activeCount: -1 } });
}

/** No se regresó ningún lugar del tope. */
export function expectNotReleased(): void {
  expect(coverageDb.counter.updateOne).not.toHaveBeenCalledWith(expect.anything(), { $inc: { activeCount: -1 } });
}

/**
 * Se escribió UNA entrada en el registro de cambios, con el usuario del token como actor. `summary` es una frase corta
 * (WD): se revisa que nombre lo que cambió, no su redacción exacta.
 */
export function expectChangeLogged(input: ChangeLoggedInput): void {
  expect(coverageDb.change.create).toHaveBeenCalledTimes(1);
  const [doc] = coverageDb.change.create.mock.calls[0] ?? [];
  expect({ ...doc, entityId: String(doc.entityId) }).toStrictEqual({
    actor: PANEL_USER,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    at: expect.any(Date),
    summary: expect.stringContaining(input.summaryIncludes)
  });
}

/**
 * Filtro de la escritura número `call` (0 = la primera) de un modelo, con el `_id` como texto: así se revisa que
 * activar/desactivar sea condicional (`{ _id, active: false }` / `{ _id, active: true }`, spec-10 "Correctitud del
 * contador") sin fijar si el id va como texto u ObjectId.
 */
export function writeFilter(input: WriteCallInput): object {
  const call = input.model.findOneAndUpdate.mock.calls[input.call];
  if (!call) return {};
  const [filter] = call;
  return { ...filter, _id: String(filter._id) };
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);
  app.use(errorHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  resetCoverageDb();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});
