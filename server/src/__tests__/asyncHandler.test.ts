// Tests de utils/asyncHandler.ts y de su uso en las rutas del webhook (spec-06 E1b, "red de seguridad del webhook").
// Regla: en Express 4 un error de un handler async no capturado deja la petición colgada (Meta espera, corta y
// reintenta). Envuelto en asyncHandler, CUALQUIER error (síncrono o promesa rechazada) llega a errorHandler: 500 con
// el mensaje seguro { message: "Error interno del servidor" }, sin detalle interno, y el log sin el teléfono (§9, §18,
// §22). Un handler que no falla responde igual que sin envoltorio.
// Cada petición lleva tope de tiempo (fetchWithin): "no se cuelga" = responde antes del tope.
// Las rutas del webhook se prueban sobre createApp() real (firma de Meta real); hoy ningún handler lanza, así que el
// error se provoca en una pieza fuera del try del handler: applyStatusUpdates (POST) e isSubscriptionRequestValid
// (GET), con su implementación real por defecto. Entorno: setup/app.setup.ts (proyecto "app").
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import type { TimedFetchInput } from './helpers/appTest.types.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { loggedErrors } from './helpers/loggedLines.js';
import { sign } from './helpers/metaSignature.js';
import { METADATA, TEXT_MSG } from './helpers/webhookFixtures.js';

const real = vi.hoisted(() => ({
  applyStatusUpdates: vi.fn(),
  enqueueInboundMessages: vi.fn(),
  isSubscriptionRequestValid: vi.fn()
}));
vi.mock('../services/webhookIntake.service.js', () => ({
  applyStatusUpdates: real.applyStatusUpdates,
  enqueueInboundMessages: real.enqueueInboundMessages
}));
vi.mock('../mappers/webhookPayload.mapper.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../mappers/webhookPayload.mapper.js')>();
  real.isSubscriptionRequestValid.mockImplementation(original.isSubscriptionRequestValid);
  return { ...original, isSubscriptionRequestValid: real.isSubscriptionRequestValid };
});

/** El 500 que ve el cliente (Meta o el panel): mensaje genérico, sin detalle. */
const SAFE_500 = { status: 500, text: JSON.stringify({ message: 'Error interno del servidor' }) };
/** Falla inesperada cuyo mensaje trae un teléfono, para comprobar que no llega al cliente. */
const PHONE_IN_ERROR = '5215512345678';

let wrapperServer: HttpTestServer;
let appServer: HttpTestServer;

/** La petición con tope de 2 s: si el server se cuelga, fetch aborta y el test falla. */
async function fetchWithin(input: TimedFetchInput): Promise<HttpText> {
  const res = await fetch(input.url, { ...input.init, signal: AbortSignal.timeout(2000) });
  return { status: res.status, text: await res.text() };
}

beforeAll(async () => {
  const app = express();
  app.get('/promesa-rechazada', asyncHandler({ handler: async () => { throw new Error(`Mongo caído para ${PHONE_IN_ERROR}`); } }));
  app.get('/throw-sincrono', asyncHandler({ handler: () => { throw new Error('falla síncrona'); } }));
  app.get('/valor-no-error', asyncHandler({ handler: () => Promise.reject('texto lanzado') }));
  app.get('/ok', asyncHandler({ handler: (_req, res) => res.status(201).send('creado') }));
  app.get('/ok-async', asyncHandler({ handler: async (_req, res) => { await Promise.resolve(); res.status(200).send('listo'); } }));
  app.use(errorHandler);
  wrapperServer = await startHttpTestServer({ handler: app });
  appServer = await startHttpTestServer({ handler: createApp() });
});

afterAll(async () => {
  await stopHttpTestServer(wrapperServer);
  await stopHttpTestServer(appServer);
});

beforeEach(() => {
  real.applyStatusUpdates.mockReset().mockResolvedValue(undefined);
  real.enqueueInboundMessages.mockReset().mockResolvedValue(undefined);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): sin restaurar, el espía de los logs se reusa en el caso siguiente y acumula sus líneas. Solo se
// restauran los espías: los `vi.fn` de este archivo ya se reinician en el beforeEach.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('asyncHandler · cualquier error va a errorHandler (500 seguro, no se cuelga)', () => {
  it.each(['/promesa-rechazada', '/throw-sincrono', '/valor-no-error'])('%s → 500 con el mensaje genérico', async (path) => {
    expect(await fetchWithin({ url: `${wrapperServer.baseUrl}${path}` })).toStrictEqual(SAFE_500);
  });

  it('la falla se loguea como error, y el teléfono del mensaje de error no llega al cliente', async () => {
    const result = await fetchWithin({ url: `${wrapperServer.baseUrl}/promesa-rechazada` });
    expect(result.text).not.toContain(PHONE_IN_ERROR);
    expect(loggedErrors().map((line) => line.message)).toEqual(['error no controlado']);
    expect(JSON.stringify(loggedErrors())).not.toContain(PHONE_IN_ERROR);
  });

  it.each([
    ['/ok', 201, 'creado'],
    ['/ok-async', 200, 'listo']
  ])('handler que no falla (%s) → su respuesta tal cual, sin log de error', async (path, status, text) => {
    expect(await fetchWithin({ url: `${wrapperServer.baseUrl}${path}` })).toStrictEqual({ status, text });
    expect(loggedErrors()).toEqual([]);
  });
});

describe('rutas del webhook sobre createApp() · error inesperado → 500, Meta no se queda esperando', () => {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] });
  const signedPost: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sign({ body, secret: env.META_APP_SECRET }) },
    body
  };

  it('POST firmado: falla fuera del try del handler (estatus) → 500 genérico y no se encola', async () => {
    real.applyStatusUpdates.mockRejectedValue(new Error(`Mongo caído para ${PHONE_IN_ERROR}`));
    const result = await fetchWithin({ url: `${appServer.baseUrl}/webhook`, init: signedPost });
    expect(result).toStrictEqual(SAFE_500);
    expect(real.enqueueInboundMessages).not.toHaveBeenCalled();
    expect(JSON.stringify(loggedErrors())).not.toContain(PHONE_IN_ERROR);
  });

  it('POST firmado sin falla → 200 y se encola (el envoltorio no cambia el camino normal)', async () => {
    expect(await fetchWithin({ url: `${appServer.baseUrl}/webhook`, init: signedPost })).toStrictEqual({ status: 200, text: 'OK' });
    expect(real.enqueueInboundMessages).toHaveBeenCalledTimes(1);
  });

  it('GET: falla al verificar la suscripción → 500 genérico', async () => {
    real.isSubscriptionRequestValid.mockImplementationOnce(() => { throw new Error('falla inesperada'); });
    const query = `hub.mode=subscribe&hub.verify_token=${env.VERIFY_TOKEN}&hub.challenge=c1`;
    expect(await fetchWithin({ url: `${appServer.baseUrl}/webhook?${query}` })).toStrictEqual(SAFE_500);
  });

  it('GET sin falla → 200 con el challenge (camino normal intacto)', async () => {
    const query = `hub.mode=subscribe&hub.verify_token=${env.VERIFY_TOKEN}&hub.challenge=c1`;
    expect(await fetchWithin({ url: `${appServer.baseUrl}/webhook?${query}` })).toStrictEqual({ status: 200, text: 'c1' });
  });
});
