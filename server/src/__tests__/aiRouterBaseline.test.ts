// Línea base de spec-23 (IA en lugar de "no te entendí"): lo que hacen hoy las acciones a las que la IA va a dirigir y
// el limitador por llave que existe. Fijado como está hoy (sin fuente escrita: se captura el texto actual):
// - `buildReply` de las intenciones informativas a las que apuntan los destinos REQUISITOS, MONTOS_PLAZOS,
//   COMO_FUNCIONA (hoy EXPLICACION), CONFIANZA, HORARIOS y SUCURSAL.
// - `rateLimitByKey` (middleware/rateLimit.ts): por llave, hasta `max` en la ventana; el siguiente da 429; al vencer la
//   ventana vuelve a contar desde 1.
// El resto (answerUnknown con su contador y la escalada al 3.º, "Datos para pagar", "Ya pagué", Atención, el menú
// principal y la entrada a prospectos) ya lo fijan incomingMessage.{text,unknown,buttons}, cliente.flow.* y attention.flow.
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimitByKey } from '../middleware/rateLimit.js';
import { buildReply } from '../services/router.service.js';
import type { KeyedGetInput } from './helpers/appTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

describe('buildReply · los textos de hoy de las intenciones informativas', () => {
  it.each(['REQUISITOS', 'MONTOS_PLAZOS', 'EXPLICACION', 'CONFIANZA', 'HORARIOS', 'SUCURSAL'] as const)('%s → su texto de hoy', (intent) => {
    expect(buildReply({ intent })).toMatchSnapshot();
  });
});

describe('rateLimitByKey · el limitador que existe hoy (middleware de Express)', () => {
  const NOW = new Date('2026-12-08T12:00:00.000Z');
  let server: HttpTestServer;

  /** GET con la llave en el encabezado `x-key`; devuelve el status. */
  async function getWithKey(input: KeyedGetInput): Promise<number> {
    const res = await fetch(`${server.baseUrl}/limited`, { headers: { 'x-key': input.key } });
    return res.status;
  }

  beforeAll(async () => {
    const app = express();
    app.get('/limited', rateLimitByKey({ windowMs: 60_000, max: 2, keyFn: (req) => String(req.headers['x-key']) }), (_req, res) => {
      res.sendStatus(204);
    });
    server = await startHttpTestServer({ handler: app });
  });

  afterAll(async () => {
    await stopHttpTestServer(server);
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hasta max por llave dentro de la ventana; el siguiente → 429; otra llave cuenta aparte; al vencer, vuelve a 1', async () => {
    const statuses = [];
    for (const key of ['baseline-a', 'baseline-a', 'baseline-a', 'baseline-b']) statuses.push(await getWithKey({ key }));
    expect(statuses).toStrictEqual([204, 204, 429, 204]);
    vi.setSystemTime(new Date(NOW.getTime() + 60_001));
    expect(await getWithKey({ key: 'baseline-a' })).toBe(204);
  });
});
