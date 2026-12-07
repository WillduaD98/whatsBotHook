// Arnés HTTP de las rutas del tablero del embudo (spec-14 A1, proyecto vitest "embudo"): monta el router REAL de `/api`
// con requireAuth real y el errorHandler de la app, sobre express() en un puerto efímero. Se importa después de los
// mocks del setup del proyecto.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { env } from '../../config/env.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { apiRouter } from '../../routes/api/index.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import type { PanelRequestInput } from './panelRoutes.types.js';

/** Usuario del panel que firma el token (el `sub`): es quien mueve la etapa. */
export const FUNNEL_PANEL_USER = 'panel-embudo';

let testServer: HttpTestServer;

/** Petición a una ruta bajo `/api`; por defecto con el token válido del panel. */
export function funnelRequest(input: PanelRequestInput): Promise<HttpText> {
  const token = jwt.sign({ sub: FUNNEL_PANEL_USER }, env.JWT_SECRET, { expiresIn: '5m' });
  const authorization = input.authorization === undefined ? `Bearer ${token}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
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
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
