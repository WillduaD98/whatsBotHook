// Arnés HTTP de las rutas de la Cartera (spec-18 B1, proyecto vitest "clientes"): monta el router REAL de
// `/api/portfolio*` (con requireAuth real) y el errorHandler de la app sobre express() en un puerto efímero. El token se
// firma en cada petición (los tests congelan la fecha). Se importa después de los mocks del setup del proyecto.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll } from 'vitest';
import { errorHandler } from '../../middleware/errorHandler.js';
import { portfolioRouter } from '../../routes/api/portfolio.routes.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { testEnv } from './clienteModuleMocks.js';
import './clienteQuietReset.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import type { PortfolioRequestInput } from './portfolioTest.types.js';

/** Usuario del token de prueba: el actor de cada acción sale de aquí, nunca del cuerpo. */
export const PORTFOLIO_PANEL_USER = 'panel-cartera';

let testServer: HttpTestServer;

/** Petición a una ruta de la Cartera; por defecto con un token válido de `PORTFOLIO_PANEL_USER`. */
export function portfolioRequest(input: PortfolioRequestInput): Promise<HttpText> {
  const token = jwt.sign({ sub: PORTFOLIO_PANEL_USER }, testEnv.JWT_SECRET, { expiresIn: '5m' });
  const authorization = input.authorization === undefined ? `Bearer ${token}` : input.authorization;
  return apiRequest({ method: input.method, path: input.path, json: input.json, baseUrl: testServer.baseUrl, authorization });
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', portfolioRouter);
  app.use(errorHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});
