// Arnés HTTP de los tests de las rutas del panel que se quedan tras spec-08 (proyecto vitest "clientes"): monta los
// routers REALES de mensajes, conversaciones y piloto bajo `/api` (con requireAuth real) y el errorHandler de la app, sobre express() en un puerto efímero
// y deja la frontera falsa en su estado base antes de cada caso (helpers/clienteQuietReset.ts). Al importarlo
// registra los hooks de arranque y limpieza. Se importa después de los mocks del setup del proyecto.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll } from 'vitest';
import { conversationsRouter } from '../../routes/api/conversations.routes.js';
import { messagesRouter } from '../../routes/api/messages.routes.js';
import { pilotoRouter } from '../../routes/api/piloto.routes.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { testEnv } from './clienteModuleMocks.js';
import './clienteQuietReset.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import type { PanelRequestInput } from './panelRoutes.types.js';

let testServer: HttpTestServer;

/** Token como lo emite el login del panel (`{ sub: username }`), firmado con el secreto de prueba. */
const panelToken = jwt.sign({ sub: 'panel-tester' }, testEnv.JWT_SECRET, { expiresIn: '5m' });

/** Petición a una ruta del panel; por defecto con el token válido. */
export function panelRequest(input: PanelRequestInput): Promise<HttpText> {
  const authorization = input.authorization === undefined ? `Bearer ${panelToken}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', messagesRouter);
  app.use('/api', conversationsRouter);
  app.use('/api', pilotoRouter);
  app.use(errorHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});
