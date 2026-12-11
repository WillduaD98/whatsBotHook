// Línea base de spec-25 (quitar los logs que filtran datos) en el login y en las estadísticas de prospectos: el
// comportamiento que el borrado NO cambia (spec-25 "Reglas" y puntos 2 y 3). Frontera falsa: verifyCredentials, el
// modelo Conversation y la config; los controllers corren reales sobre express en un puerto efímero.
// - Login: si verifyCredentials lanza (hash corrupto), se niega el acceso: 401 "invalid credentials" (punto 2).
// - Estadísticas: si la BD falla, 500 "Error fetching prospects stats" (punto 3); spec-49: el mock sigue el contrato
//   nuevo (aggregate + find().select().sort().limit().lean()), el log lleva el error de Mongo y no el teléfono.
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  verifyCredentials: vi.fn((_username: string, _password: string) => Promise.resolve(false)),
  // spec-49: las estadísticas cuentan con `Conversation.aggregate` y leen el detalle con find().select().sort().limit().lean().
  conversationAggregate: vi.fn((_pipeline: object[]): Promise<object[]> => Promise.resolve([{ byStage: [], byIntent: [], byStatus: [] }])),
  conversationLean: vi.fn((): Promise<object[]> => Promise.resolve([]))
}));
// La lista de usuarios del login se arma al importar auth.service: uno de prueba (el real nunca se lee).
vi.mock('../config/env.js', () => ({ env: { JWT_SECRET: 'test-jwt-secret', AUTH_USERNAME: 'ana', AUTH_PASSWORD_PLAIN: 'test-only' } }));
vi.mock('../services/auth.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/auth.service.js')>()),
  verifyCredentials: fakes.verifyCredentials
}));
vi.mock('../models/Conversation.js', () => ({
  Conversation: {
    aggregate: fakes.conversationAggregate,
    find: () => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: fakes.conversationLean }) }) }) })
  }
}));

import { login } from '../controllers/authController.js';
import { loginGuard } from '../middleware/loginGuard.js';
import { getProspectsStats } from '../controllers/stats.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { loggedErrors } from './helpers/loggedLines.js';

let server: HttpTestServer;
/** spec-25 puntos 2 y 3: ninguno se debe llamar. */
let consoleSpies: MockInstance[] = [];

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  // spec-48: el login se monta como en la ruta real, detrás de su guardia (body validado y topes) que deja `req.loginBody`.
  app.post('/login', ...loginGuard, asyncHandler({ handler: login }));
  app.get('/stats', getProspectsStats);
  server = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(server);
});

beforeEach(() => {
  fakes.verifyCredentials.mockReset();
  fakes.conversationAggregate.mockClear();
  fakes.conversationLean.mockClear();
  consoleSpies = (['log', 'info', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('login · spec-25 punto 2', () => {
  it('verifyCredentials lanza (hash corrupto) → 401 "invalid credentials", sin token', async () => {
    fakes.verifyCredentials.mockRejectedValue(new Error('hash corrupto'));
    const res = await fetch(`${server.baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ana', password: 'secreto' })
    });
    expect([res.status, await res.json()]).toStrictEqual([401, { message: 'invalid credentials' }]);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });

  it('credenciales válidas → 200 con token (el borrado no toca el camino feliz)', async () => {
    fakes.verifyCredentials.mockResolvedValue(true);
    const res = await fetch(`${server.baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ana', password: 'secreto' })
    });
    expect(res.status).toBe(200);
    expect(Object.keys(await res.json())).toStrictEqual(['token']);
  });
});

describe('estadísticas de prospectos · spec-25 punto 3', () => {
  it('la BD falla → 500 "Error fetching prospects stats"', async () => {
    // spec-49: las dos lecturas de Mongo fallan (conteos y detalle); la causa del 500 es ese error, no la forma del mock.
    fakes.conversationAggregate.mockRejectedValueOnce(new Error('Mongo caído 5215512345678'));
    fakes.conversationLean.mockRejectedValueOnce(new Error('Mongo caído 5215512345678'));
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const res = await fetch(`${server.baseUrl}/stats`);
    expect([res.status, await res.json()]).toStrictEqual([500, { message: 'Error fetching prospects stats' }]);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    // El error que se registró es el de Mongo (llegó al log) y el teléfono que traía no aparece (§22).
    expect([fakes.conversationAggregate.mock.calls.length, fakes.conversationLean.mock.calls.length]).toStrictEqual([1, 1]);
    expect(loggedErrors()).toStrictEqual([expect.objectContaining({
      level: 'error', message: 'Error fetching prospects stats', error: { name: 'Error', message: expect.stringContaining('Mongo caído') }
    })]);
    expect(JSON.stringify(loggedErrors())).not.toMatch(/5512345678/);
  });

  it('solo falla el conteo de Mongo → también 500, sin el teléfono en el log', async () => {
    fakes.conversationAggregate.mockRejectedValueOnce(new Error('Mongo caído 5215512345678'));
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const res = await fetch(`${server.baseUrl}/stats`);
    expect([res.status, await res.json()]).toStrictEqual([500, { message: 'Error fetching prospects stats' }]);
    expect(loggedErrors()).toStrictEqual([expect.objectContaining({ error: { name: 'Error', message: expect.stringContaining('Mongo caído') } })]);
    expect(JSON.stringify(loggedErrors())).not.toMatch(/5512345678/);
  });
});
