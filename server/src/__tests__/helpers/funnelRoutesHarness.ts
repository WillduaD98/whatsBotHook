// Arnés HTTP de las rutas del tablero del embudo (spec-14 A1, proyecto vitest "embudo"): monta el router REAL de `/api`
// con requireAuth real y el errorHandler de la app, sobre express() en un puerto efímero. Se importa después de los
// mocks del setup del proyecto.
import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, vi } from 'vitest';
import { env } from '../../config/env.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { useFreshAppPerCase } from './freshAppServer.js';
import type { PanelRequestInput, PanelUserInput } from './panelRoutes.types.js';

/** Usuario del panel que firma el token (el `sub`): es quien mueve la etapa. */
export const FUNNEL_PANEL_USER = 'panel-embudo';

/** El router REAL de `/api`, recién cargado en cada caso (el limitador de intentos arranca vacío, spec-48). */
const testServer = useFreshAppPerCase({ loadRouters: async () => [(await import('../../routes/api/index.js')).apiRouter] });

/** Encabezado Authorization con un token válido de OTRO usuario del panel (spec-48: dos usuarios a la vez). */
export function bearerFor(input: PanelUserInput): string {
  return `Bearer ${jwt.sign({ sub: input.username }, env.JWT_SECRET, { expiresIn: '5m' })}`;
}

/** Petición a una ruta bajo `/api`; por defecto con el token válido del panel. */
export function funnelRequest(input: PanelRequestInput): Promise<HttpText> {
  const token = jwt.sign({ sub: FUNNEL_PANEL_USER }, env.JWT_SECRET, { expiresIn: '5m' });
  const authorization = input.authorization === undefined ? `Bearer ${token}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
