// Tests de la firma de Meta en POST /webhook sobre createApp() real (spec-00 F3) por HTTP en puerto efímero.
// Regla de negocio: "solo Meta firma con el App Secret" → sin firma válida, 403 en TODO ambiente.
// verifyMetaSignature es real. Solo se aísla handleWebhookPost (colaborador: cola/worker), que responde una marca
// para saber que la petición pasó la firma. handleWebhookGet (challenge) también es real.
// config/env y la ruta se evalúan al importarse → cada caso fija su env con vi.stubEnv, hace vi.resetModules()
// y vuelve a importar app.ts; vi.unstubAllEnvs restaura process.env después de cada caso.
import crypto from 'crypto';
import type { Server } from 'http';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Variables que config/env.ts y auth.service exigen al importarse (valores de prueba) y dotenv neutralizado
// para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/app-webhook-test';
  process.env.JWT_SECRET = 'test-jwt-secret-app-webhook';
  process.env.AUTH_USERNAME = 'webhook-tester';
  process.env.AUTH_PASSWORD_HASH = `$2b$10$${'a'.repeat(53)}`;
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

/** Marca con la que responde el handler aislado: si llega, la petición pasó verifyMetaSignature. */
const HANDLER_REACHED = 'HANDLER-REACHED';

vi.mock('../controllers/webhookController.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../controllers/webhookController.js')>()),
  handleWebhookPost: (_req: Request, res: Response) => res.status(200).send(HANDLER_REACHED)
}));

const TEST_APP_SECRET = 'test-meta-app-secret-f3';
const TEST_VERIFY_TOKEN = 'test-verify-token-f3';

/** Payload mínimo con la forma de un webhook de WhatsApp (datos ficticios). */
const PAYLOAD = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [] } }] }] });

type HttpResult = { status: number; body: string };

afterEach(() => {
  vi.unstubAllEnvs();
});

/** HMAC-SHA256 en el formato del header de Meta (`sha256=<hex>`). */
function sign(body: string, secret: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** Fija el env, re-importa app.ts desde cero (la ruta y env.ts se evalúan al importar) y la levanta. */
async function startApp(nodeEnv: string | undefined): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.stubEnv('META_APP_SECRET', TEST_APP_SECRET);
  vi.stubEnv('VERIFY_TOKEN', TEST_VERIFY_TOKEN);
  vi.resetModules();
  // mongoose es externo (no se reinicia con resetModules): sin esto, re-importar los modelos lanza OverwriteModelError.
  mongoose.deleteModel(/.+/);
  const { createApp } = await import('../app.js');
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  return { baseUrl: `http://127.0.0.1:${address.port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

/** Levanta la app en `nodeEnv`, ejecuta la petición y la cierra. */
async function withApp(nodeEnv: string | undefined, run: (baseUrl: string) => Promise<globalThis.Response>): Promise<HttpResult> {
  const { baseUrl, close } = await startApp(nodeEnv);
  try {
    const res = await run(baseUrl);
    return { status: res.status, body: await res.text() };
  } finally {
    await close();
  }
}

function postWebhook(baseUrl: string, body: string, signature?: string): Promise<globalThis.Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (signature !== undefined) headers['X-Hub-Signature-256'] = signature;
  return fetch(`${baseUrl}/webhook`, { method: 'POST', headers, body });
}

describe('POST /webhook · sin firma → 403 en todo ambiente (test 1)', () => {
  it.each([undefined, 'development', 'test', 'production'])('NODE_ENV = %j, sin X-Hub-Signature-256 → 403', async (nodeEnv) => {
    const result = await withApp(nodeEnv, (baseUrl) => postWebhook(baseUrl, PAYLOAD));
    expect(result.status).toBe(403);
    expect(result.body).not.toContain(HANDLER_REACHED);
  });
});

describe('POST /webhook · firma inválida → 403 (test 2)', () => {
  it.each([
    ['firmada con otro secret', sign(PAYLOAD, 'otro-secret-que-no-es-el-de-meta')],
    ['HMAC de otro body (payload alterado)', sign(`${PAYLOAD} `, TEST_APP_SECRET)],
    ['sin prefijo sha256=', crypto.createHmac('sha256', TEST_APP_SECRET).update(PAYLOAD).digest('hex')],
    ['basura', 'sha256=bad'],
    ['vacía', '']
  ])('%s → 403', async (_label, signature) => {
    for (const nodeEnv of [undefined, 'development']) {
      const result = await withApp(nodeEnv, (baseUrl) => postWebhook(baseUrl, PAYLOAD, signature));
      expect(result.status).toBe(403);
      expect(result.body).not.toContain(HANDLER_REACHED);
    }
  });
});

describe('POST /webhook · firma válida → llega al handler (test 3)', () => {
  it.each([undefined, 'development', 'production'])('NODE_ENV = %j, HMAC-SHA256 del raw body con el App Secret → handler', async (nodeEnv) => {
    const result = await withApp(nodeEnv, (baseUrl) => postWebhook(baseUrl, PAYLOAD, sign(PAYLOAD, TEST_APP_SECRET)));
    expect(result.status).toBe(200);
    expect(result.body).toBe(HANDLER_REACHED);
  });
});

describe('POST /webhook · con firma pero sin raw body → 400 (spec-00 F6c)', () => {
  // express.json solo guarda el raw body si la petición es JSON. Con otro Content-Type nunca se llena, aunque
  // llegue un header de firma. La firma es el HMAC correcto de esos bytes, así que el 400 no viene de la firma.
  it.each(['text/plain', 'application/x-www-form-urlencoded'])('Content-Type %s con firma válida de los bytes → 400, no llega al handler', async (contentType) => {
    const result = await withApp('production', (baseUrl) =>
      fetch(`${baseUrl}/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': contentType, 'X-Hub-Signature-256': sign(PAYLOAD, TEST_APP_SECRET) },
        body: PAYLOAD
      })
    );
    expect(result.status).toBe(400);
    expect(result.body).not.toContain(HANDLER_REACHED);
  });
});

describe('GET /webhook · challenge sin cambios (test 4)', () => {
  it('hub.mode=subscribe + VERIFY_TOKEN correcto → 200 con el challenge', async () => {
    const result = await withApp('development', (baseUrl) =>
      fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`)
    );
    expect(result.status).toBe(200);
    expect(result.body).toBe('abc123');
  });

  it.each([
    ['token incorrecto', `hub.mode=subscribe&hub.verify_token=otro&hub.challenge=abc123`],
    ['mode distinto de subscribe', `hub.mode=unsubscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`],
    ['sin parámetros', '']
  ])('%s → 403', async (_label, query) => {
    const result = await withApp('development', (baseUrl) => fetch(`${baseUrl}/webhook?${query}`));
    expect(result.status).toBe(403);
    expect(result.body).not.toContain('abc123');
  });

  it('el GET no exige firma (Meta no firma el challenge)', async () => {
    const result = await withApp('production', (baseUrl) =>
      fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=xyz`)
    );
    expect(result.status).toBe(200);
  });
});
