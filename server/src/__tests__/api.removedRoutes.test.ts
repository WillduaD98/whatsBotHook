// Rutas que spec-08 borra (decisiones de WD 2026-12-03: se eliminan suscripción, consejos semanales y envío masivo),
// sobre el router REAL de /api (routes/api/index.ts). Criterio de PASA del spec: las borradas ya no responden (404) y
// las que se quedan siguen privadas. Se pide SIN token: una ruta que existe responde 401 (requireAuth) antes de tocar la
// BD o Meta; una que ya no existe cae al 404 de express. EN ROJO hasta el paso del Implementador (hoy responden 401).
// Entorno: setup/app.setup.ts (proyecto vitest "app").
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiRouter } from '../routes/api/index.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

let testServer: HttpTestServer;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

describe('spec-08 · las rutas de consejo semanal y envío masivo ya no existen', () => {
  it.each([
    ['POST', '/api/chats/5215512345678/weekly-tip'],
    ['GET', '/api/weekly-tip/active'],
    ['POST', '/api/weekly-tip/active'],
    ['DELETE', '/api/weekly-tip/active/images/img-1'],
    ['POST', '/api/broadcast/send'],
    ['POST', '/api/broadcast/weekly-tip']
  ])('%s %s → 404', async (method, routePath) => {
    const res = await fetch(`${testServer.baseUrl}${routePath}`, { method });
    expect(res.status).toBe(404);
  });
});

describe('las del chat que se quedan siguen privadas', () => {
  it.each([
    ['GET', '/api/conversations'],
    ['PATCH', '/api/conversations/5215512345678'],
    ['GET', '/api/messages/5215512345678'],
    ['POST', '/api/messages/send'],
    ['POST', '/api/chats/5215512345678/payment-reminder'],
    ['POST', '/api/chats/5215512345678/payment-proof-example'],
    ['POST', '/api/chats/5215512345678/piloto-template']
  ])('%s %s sin token → 401', async (method, routePath) => {
    const res = await fetch(`${testServer.baseUrl}${routePath}`, { method });
    expect(res.status).toBe(401);
  });
});
