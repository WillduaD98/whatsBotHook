// Arnés HTTP de los tests de las rutas del panel que se quedan tras spec-08 (proyecto vitest "clientes"): monta los
// routers REALES de mensajes, conversaciones y piloto bajo `/api` (con requireAuth real) y el errorHandler de la app, sobre express() en un puerto efímero
// y deja la frontera falsa en su estado base antes de cada caso (helpers/clienteQuietReset.ts). Al importarlo
// registra los hooks de arranque y limpieza. Se importa después de los mocks del setup del proyecto.
import jwt from 'jsonwebtoken';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { testEnv } from './clienteModuleMocks.js';
import './clienteQuietReset.js';
import { useFreshAppPerCase } from './freshAppServer.js';
import type { PanelRequestInput } from './panelRoutes.types.js';

/** Los routers REALES de mensajes, conversaciones y piloto, recién cargados en cada caso (limitador vacío, spec-48). */
const testServer = useFreshAppPerCase({
  loadRouters: async () => [
    (await import('../../routes/api/messages.routes.js')).messagesRouter,
    (await import('../../routes/api/conversations.routes.js')).conversationsRouter,
    (await import('../../routes/api/piloto.routes.js')).pilotoRouter
  ]
});

/**
 * Petición a una ruta del panel; por defecto con un token válido como lo emite el login (`{ sub: username }`), firmado
 * en el momento con el secreto de prueba (los tests que congelan la fecha no ven un token viejo vencido).
 */
export function panelRequest(input: PanelRequestInput): Promise<HttpText> {
  const panelToken = jwt.sign({ sub: 'panel-tester' }, testEnv.JWT_SECRET, { expiresIn: '5m' });
  const authorization = input.authorization === undefined ? `Bearer ${panelToken}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}
