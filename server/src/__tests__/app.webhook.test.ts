// Tests de la firma de Meta en POST /webhook sobre createApp() real (spec-00 F3) por HTTP en puerto efímero.
// Regla de negocio: "solo Meta firma con el App Secret" → sin firma válida, 403 en TODO ambiente.
// verifyMetaSignature es real. Solo se aísla handleWebhookPost (colaborador: cola/worker), que responde una marca
// para saber que la petición pasó la firma. handleWebhookGet (challenge) también es real.
// config/env y la ruta se evalúan al importarse → cada caso fija su env con vi.stubEnv, hace vi.resetModules()
// y vuelve a importar app.ts; vi.unstubAllEnvs restaura process.env después de cada caso.
import crypto from 'crypto';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebhookAppInput, WebhookPostInput, WithWebhookAppInput } from './helpers/appTest.types.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import { sign } from './helpers/metaSignature.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

// Entorno de prueba y dotenv neutralizado: setup/app.setup.ts (proyecto vitest "app", spec-03c). META_APP_SECRET y
// VERIFY_TOKEN los fija cada caso con vi.stubEnv (abajo), porque son los que mueven el esperado de la firma.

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

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Fija el env, re-importa app.ts desde cero (la ruta y env.ts se evalúan al importar) y la levanta. */
async function startApp(input: WebhookAppInput): Promise<HttpTestServer> {
  vi.stubEnv('NODE_ENV', input.nodeEnv);
  // spec-61 (dato de prueba): en producción MEDIA_ROOT es obligatoria (WD, opción A), como en Render.
  if (input.nodeEnv === 'production') vi.stubEnv('MEDIA_ROOT', '/var/data');
  vi.stubEnv('META_APP_SECRET', TEST_APP_SECRET);
  vi.stubEnv('VERIFY_TOKEN', TEST_VERIFY_TOKEN);
  vi.resetModules();
  // mongoose es externo (no se reinicia con resetModules): sin esto, re-importar los modelos lanza OverwriteModelError.
  mongoose.deleteModel(/.+/);
  const { createApp } = await import('../app.js');
  return startHttpTestServer({ handler: createApp() });
}

/** Levanta la app en `nodeEnv`, ejecuta la petición y la cierra. */
async function withApp(input: WithWebhookAppInput): Promise<HttpText> {
  const testServer = await startApp(input);
  try {
    const res = await input.run(testServer.baseUrl);
    return { status: res.status, text: await res.text() };
  } finally {
    await stopHttpTestServer(testServer);
  }
}

/** POST JSON a /webhook con ese raw body y, si viene, el header de firma de Meta. */
function postWebhook(input: WebhookPostInput): Promise<globalThis.Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (input.signature !== undefined) headers['X-Hub-Signature-256'] = input.signature;
  return fetch(`${input.baseUrl}/webhook`, { method: 'POST', headers, body: input.body });
}

describe('POST /webhook · sin firma → 403 en todo ambiente (test 1)', () => {
  it.each([undefined, 'development', 'test', 'production'])('NODE_ENV = %j, sin X-Hub-Signature-256 → 403', async (nodeEnv) => {
    const result = await withApp({ nodeEnv, run: (baseUrl) => postWebhook({ baseUrl, body: PAYLOAD }) });
    expect(result.status).toBe(403);
    expect(result.text).not.toContain(HANDLER_REACHED);
    // Tiempo propio: cada caso recarga app.js desde cero (resetModules) y el primero paga el arranque en frío de toda
    // la app; con la suite en paralelo pasa de 5 s.
  }, 30_000);
});

describe('POST /webhook · firma inválida → 403 (test 2)', () => {
  it.each([
    ['firmada con otro secret', sign({ body: PAYLOAD, secret: 'otro-secret-que-no-es-el-de-meta' })],
    ['HMAC de otro body (payload alterado)', sign({ body: `${PAYLOAD} `, secret: TEST_APP_SECRET })],
    ['sin prefijo sha256=', crypto.createHmac('sha256', TEST_APP_SECRET).update(PAYLOAD).digest('hex')],
    ['basura', 'sha256=bad'],
    ['vacía', '']
  ])('%s → 403', async (_label, signature) => {
    for (const nodeEnv of [undefined, 'development']) {
      const result = await withApp({ nodeEnv, run: (baseUrl) => postWebhook({ baseUrl, body: PAYLOAD, signature }) });
      expect(result.status).toBe(403);
      expect(result.text).not.toContain(HANDLER_REACHED);
    }
  });
});

describe('POST /webhook · firma válida → llega al handler (test 3)', () => {
  it.each([undefined, 'development', 'production'])('NODE_ENV = %j, HMAC-SHA256 del raw body con el App Secret → handler', async (nodeEnv) => {
    const result = await withApp({ nodeEnv, run: (baseUrl) => postWebhook({ baseUrl, body: PAYLOAD, signature: sign({ body: PAYLOAD, secret: TEST_APP_SECRET }) }) });
    expect(result.status).toBe(200);
    expect(result.text).toBe(HANDLER_REACHED);
  });
});

describe('POST /webhook · con firma pero sin raw body → 400 (spec-00 F6c)', () => {
  // express.json solo guarda el raw body si la petición es JSON. Con otro Content-Type nunca se llena, aunque
  // llegue un header de firma. La firma es el HMAC correcto de esos bytes, así que el 400 no viene de la firma.
  it.each(['text/plain', 'application/x-www-form-urlencoded'])('Content-Type %s con firma válida de los bytes → 400, no llega al handler', async (contentType) => {
    const result = await withApp({
      nodeEnv: 'production',
      run: (baseUrl) =>
        fetch(`${baseUrl}/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': contentType, 'X-Hub-Signature-256': sign({ body: PAYLOAD, secret: TEST_APP_SECRET }) },
          body: PAYLOAD
        })
    });
    expect(result.status).toBe(400);
    expect(result.text).not.toContain(HANDLER_REACHED);
  });
});

describe('GET /webhook · challenge sin cambios (test 4)', () => {
  it('hub.mode=subscribe + VERIFY_TOKEN correcto → 200 con el challenge', async () => {
    const result = await withApp({
      nodeEnv: 'development',
      run: (baseUrl) => fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`)
    });
    expect(result.status).toBe(200);
    expect(result.text).toBe('abc123');
  });

  it.each([
    ['token incorrecto', `hub.mode=subscribe&hub.verify_token=otro&hub.challenge=abc123`],
    ['mode distinto de subscribe', `hub.mode=unsubscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`],
    ['sin hub.mode', `hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`],
    ['sin hub.verify_token', 'hub.mode=subscribe&hub.challenge=abc123'],
    ['hub.verify_token vacío', 'hub.mode=subscribe&hub.verify_token=&hub.challenge=abc123'],
    ['token con otra mayúscula/minúscula', `hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN.toUpperCase()}&hub.challenge=abc123`],
    ['hub.mode en mayúsculas', `hub.mode=SUBSCRIBE&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`],
    ['hub.verify_token repetido (llega como lista)', `hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=abc123`],
    ['sin parámetros', ''],
    ['token de otro largo (prefijo del correcto; comparación en tiempo constante, no lanza)', 'hub.mode=subscribe&hub.verify_token=test&hub.challenge=abc123'],
    ['token correcto con un carácter extra', `hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}x&hub.challenge=abc123`]
  ])('%s → 403', async (_label, query) => {
    const result = await withApp({ nodeEnv: 'development', run: (baseUrl) => fetch(`${baseUrl}/webhook?${query}`) });
    expect(result.status).toBe(403);
    expect(result.text).not.toContain('abc123');
  });

  // E1b (caracterización del comportamiento actual, spec-06): casos de borde del challenge.
  it('modo y token correctos pero sin hub.challenge → 200 con cuerpo vacío', async () => {
    const result = await withApp({
      nodeEnv: 'development',
      run: (baseUrl) => fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}`)
    });
    expect(result.status).toBe(200);
    expect(result.text).toBe('');
  });

  it('hub.challenge repetido → 200 y se devuelve la lista como JSON (rareza: Meta manda uno solo)', async () => {
    const result = await withApp({
      nodeEnv: 'development',
      run: (baseUrl) => fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=a1&hub.challenge=b2`)
    });
    expect(result.status).toBe(200);
    expect(result.text).toBe('["a1","b2"]');
  });

  it('el GET no exige firma (Meta no firma el challenge)', async () => {
    const result = await withApp({
      nodeEnv: 'production',
      run: (baseUrl) => fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=xyz`)
    });
    expect(result.status).toBe(200);
  });
});
