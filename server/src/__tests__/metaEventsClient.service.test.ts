// Cliente HTTP de los eventos a Meta (services/metaEventsClient.service.ts, spec-17 C1). Frontera falsa: `axios.post`
// (ningún test pega a la red); el resto de axios es el real (para reconocer sus errores). Esperados desde spec-17:
// - "Inventario C1" (7): `POST https://graph.facebook.com/{GRAPH_VERSION}/{META_DATASET_ID}/events`, con
//   `Authorization: Bearer {META_CAPI_TOKEN}` y `Content-Type: application/json`; el cuerpo tal cual.
// - (3): el token va en el encabezado, nunca en la URL ni en el cuerpo; los logs de error usan `toSafeErrorFields`, sin
//   URL ni config de axios (§24). (1): timeout de 10 s (literal, §4).
// - C1 punto 4: un error de red cuenta como reintentable (el mapper lo decide); cualquier estado HTTP se devuelve para
//   que el mapper lo clasifique.
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('axios', async (importOriginal) => {
  const real = await importOriginal<typeof import('axios')>();
  return { ...real, default: { ...real.default, post: fakes.post } };
});

import { buildMetaEventBody } from '../mappers/metaEvents.mapper.js';
import { postMetaEvent } from '../services/metaEventsClient.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const TOKEN = 'TOKEN-SECRETO-CAPI';
const CONFIG = { token: TOKEN, datasetId: '123', wabaId: '456' };
/** El cuerpo lo arma el mapper (fijado en metaEvents.mapper.test.ts); aquí solo importa que viaje tal cual. */
const BODY = buildMetaEventBody({
  event: { eventName: 'LeadSubmitted', eventTime: new Date('2026-12-08T11:00:00.000Z'), dedupeKey: '64b7f0c2a1b2c3d4e5f60101:LeadSubmitted', ctwaClid: 'ARAk' },
  wabaId: '456'
});
const URL = 'https://graph.facebook.com/v0.0/123/events';

beforeEach(() => {
  fakes.post.mockReset();
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('postMetaEvent', () => {
  it('POST a /{versión}/{dataset}/events con el cuerpo tal cual, token en Authorization Bearer y timeout de 10 s', async () => {
    fakes.post.mockResolvedValue({ status: 200, data: { events_received: 1 } });
    const result = await postMetaEvent({ body: BODY, config: CONFIG, graphVersion: 'v0.0' });
    expect(result).toStrictEqual({ kind: 'http', status: 200, body: { events_received: 1 } });
    const [[url, body, options]] = fakes.post.mock.calls;
    expect([url, body]).toStrictEqual([URL, BODY]);
    expect(options).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, timeout: 10_000 });
    expect(`${url} ${JSON.stringify(body)}`).not.toContain(TOKEN);
  });

  it.each([400, 429, 503])('HTTP %j → se devuelve tal cual (no lanza); lo clasifica el mapper', async (status) => {
    fakes.post.mockResolvedValue({ status, data: { error: { code: 4 } } });
    expect(await postMetaEvent({ body: BODY, config: CONFIG, graphVersion: 'v0.0' })).toStrictEqual({ kind: 'http', status, body: { error: { code: 4 } } });
  });

  it('red caída o timeout → network; el warn no lleva el token, la URL ni el cuerpo', async () => {
    const config = { url: URL, data: JSON.stringify(BODY), headers: new AxiosHeaders({ Authorization: `Bearer ${TOKEN}` }) };
    fakes.post.mockRejectedValue(new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED', config));
    expect(await postMetaEvent({ body: BODY, config: CONFIG, graphVersion: 'v0.0' })).toStrictEqual({ kind: 'network' });
    const lines = JSON.stringify(loggedLinesAt({ level: 'warn' }));
    expect(lines).toContain('ECONNABORTED');
    for (const secret of [TOKEN, '123/events', 'ARAk']) expect(lines).not.toContain(secret);
  });

  it('un error que no es de axios (falla nuestra) → sube (§9)', async () => {
    fakes.post.mockRejectedValue(new TypeError('bug'));
    await expect(postMetaEvent({ body: BODY, config: CONFIG, graphVersion: 'v0.0' })).rejects.toThrow('bug');
  });
});
