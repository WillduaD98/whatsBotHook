// Arnés HTTP de las rutas del panel "Solicitudes por confirmar" (spec-12, proyecto vitest "panelProspectos"): monta
// el router REAL de `/api` (así también se prueba que las rutas están montadas) con requireAuth real y el errorHandler
// de la app, sobre express() en un puerto efímero. Antes de cada caso deja la BD falsa vacía, el reloj real y los
// logs en silencio. Se importa después de los mocks del setup del proyecto.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { env } from '../../config/env.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { apiRouter } from '../../routes/api/index.js';
import { apiRequest } from './apiRequest.js';
import type { HttpText } from './broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import { allPanelProspectDbFakes, panelProspectDb, resetPanelProspectDb } from './panelProspectDbMocks.js';
import type { ConfirmRequestInput, GivenConfirmableInput } from './panelProspectTest.types.js';
import type { GivenNowInput } from './prospectTest.types.js';
import type { PanelRequestInput } from './panelRoutes.types.js';

/** Usuario del panel que firma el token (el `sub`): es quien confirma (`confirmedBy`). */
export const PANEL_USER = 'panel-tester';

let testServer: HttpTestServer;

/**
 * Token como lo emite el login del panel (`{ sub: username }`), firmado con el JWT_SECRET de prueba al momento de la
 * petición: con el reloj fijado por `givenNow`, un token firmado antes se vería vencido.
 */
function panelToken(): string {
  return jwt.sign({ sub: PANEL_USER }, env.JWT_SECRET, { expiresIn: '5m' });
}

/** Petición a una ruta bajo `/api`; por defecto con el token válido del panel. */
export function panelProspectRequest(input: PanelRequestInput): Promise<HttpText> {
  const authorization = input.authorization === undefined ? `Bearer ${panelToken()}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}

/** POST /api/prospects/:id/confirm con el token válido del panel. */
export function confirmRequest(input: ConfirmRequestInput): Promise<HttpText> {
  return panelProspectRequest({ method: 'POST', path: `/prospects/${input.id}/confirm`, json: input.body });
}

/** Fija "ahora" (solo el reloj de `Date`; promesas, timers y el servidor de prueba siguen reales). */
export function givenNow(input: GivenNowInput): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(input.iso));
}

/** La BD encuentra la solicitud por su id y la conversación con la hora de su último mensaje. */
export function givenConfirmable(input: GivenConfirmableInput): void {
  panelProspectDb.prospect.byIdLean.mockResolvedValue(input.prospect);
  panelProspectDb.conversation.windowLean.mockResolvedValue(
    input.lastUserInteractionAt === null ? null : { waId: input.prospect.waId, lastUserInteractionAt: input.lastUserInteractionAt }
  );
}

/** El caso no tocó la BD (ni lecturas ni escrituras) ni mandó nada. */
export function expectNoDbCall(): void {
  for (const fake of allPanelProspectDbFakes()) expect(fake).not.toHaveBeenCalled();
  expectNothingSent();
}

/** No se confirmó nada: ni escritura del prospecto, ni se soltó la conversación, ni salió C2. */
export function expectNotConfirmed(): void {
  expect(panelProspectDb.prospect.findOneAndUpdate).not.toHaveBeenCalled();
  expect(panelProspectDb.conversation.updateOne).not.toHaveBeenCalled();
  expectNothingSent();
}

/** No salió ningún mensaje por WhatsApp ni se guardó en el historial. */
export function expectNothingSent(): void {
  expect(panelProspectDb.sendText).not.toHaveBeenCalled();
  expect(panelProspectDb.saveOutgoingMessage).not.toHaveBeenCalled();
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
  resetPanelProspectDb();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
