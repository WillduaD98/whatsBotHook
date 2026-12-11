// Servidor de prueba de las rutas del panel con la app recién cargada en cada caso (spec-48, aprobado por el
// Arquitecto). Los topes de intentos viven en un mapa en memoria del módulo utils/rateLimiter.ts y cuentan con
// `Date.now`; los archivos que fijan una fecha corren todos sus casos en el mismo instante, así que el doble clic y los
// topes por minuto pasarían de un caso al siguiente. Antes de cada caso se reinicia el registro de módulos
// (`vi.resetModules`) y se vuelven a importar los routers: el limitador arranca vacío, por el camino real (sin mock del
// limitador ni código de producción para tests). Los modelos falsos siguen siendo la misma instancia: sus `vi.mock`
// del setup cierran sobre los fakes cargados en `vi.hoisted`. Un solo servidor por archivo; cambia la app que atiende.
import express from 'express';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, vi } from 'vitest';
import type { FreshAppServer, FreshAppServerInput } from './freshAppServer.types.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';

/**
 * Registra los hooks del archivo: arranca el servidor una vez y, antes de cada caso, monta la app recién cargada.
 * mongoose es externo (`vi.resetModules` no lo reinicia): los modelos reales que cargan los routers ya quedaron
 * registrados, y volver a importarlos lanzaría OverwriteModelError. Por eso se vacía su registro antes del `import()`,
 * igual que `loadSubject` (helpers/incomingMessageFixtures.ts) con la escalera. Los modelos falsos (`vi.mock`) no se
 * registran en mongoose y no cambian.
 */
export function useFreshAppPerCase(input: FreshAppServerInput): FreshAppServer {
  const state: FreshAppServer = { baseUrl: '' };
  let current = express();
  let testServer: HttpTestServer | undefined;

  beforeAll(async () => {
    testServer = await startHttpTestServer({ handler: (req, res) => current(req, res) });
    state.baseUrl = testServer.baseUrl;
  });

  beforeEach(async () => {
    vi.resetModules();
    mongoose.deleteModel(/.+/);
    const { errorHandler } = await import('../../middleware/errorHandler.js');
    const app = express();
    app.use(express.json());
    for (const router of await input.loadRouters()) app.use('/api', router);
    app.use(errorHandler);
    current = app;
  });

  afterAll(async () => {
    if (testServer) await stopHttpTestServer(testServer);
  });

  return state;
}
