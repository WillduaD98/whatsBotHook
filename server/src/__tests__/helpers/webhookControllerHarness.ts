// Arnés HTTP compartido por los tests del handler POST /webhook (webhookController*.test.ts, proyecto "webhook"):
// monta handleWebhookPost directo sobre express() en un puerto efímero, sin verifyMetaSignature (la firma está en
// app.webhook.test.ts), y deja la frontera falsa en su estado base antes de cada caso. Al importarlo registra los
// hooks de arranque y limpieza.
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { handleWebhookPost } from '../../controllers/webhookController.js';
import type { WebhookBodyInput } from './appTest.types.js';
import type { HttpText } from './broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';
import { webhookBoundary } from './webhookIntakeMocks.js';

let testServer: HttpTestServer;

/** POST JSON al handler con ese body, como lo mandaría Meta. */
export async function postWebhook(input: WebhookBodyInput): Promise<HttpText> {
  const res = await fetch(`${testServer.baseUrl}/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.body)
  });
  return { status: res.status, text: await res.text() };
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.post('/webhook', handleWebhookPost);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  for (const fake of Object.values(webhookBoundary)) fake.mockReset();
  webhookBoundary.createEvent.mockResolvedValue({});
  webhookBoundary.updateMessageStatusByWamid.mockResolvedValue(undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): `restoreAllMocks` solo restaura los `vi.spyOn` y ya no limpia los `vi.fn`; sin esto, los espías
// de los logs se reusan entre casos y sus llamadas se acumulan. Primero se regresa cada `vi.fn` a su implementación
// inicial y luego se restauran los espías.
afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});
