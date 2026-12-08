// Worker de los eventos a Meta (services/metaEventsWorker.service.ts, spec-17 C1). Frontera falsa: la bandeja
// (reclamar y guardar), el cliente HTTP (`postMetaEvent`: ningún test pega a la red), node-cron y la config; el worker y
// los mappers corren reales. Esperados desde spec-17:
// - C1 punto 1: si falta alguna variable, no se manda nada y se loguea UNA vez "eventos a Meta desactivados", sin
//   valores; el arranque no falla. Punto 4: un tic por minuto (node-cron); hasta 20 por tic ("Inventario C1" 6,
//   literal); un evento por petición; más de 7 días → EXPIRED sin mandar; el desenlace sale de la respuesta.
// - "Inventario C1" (1): sin segundo intento dentro del mismo tic (el reintento va diferido).
// - Punto 6: logs `{ eventName, status, attempts, dedupeKey }`; nunca el waId, el token, el ctwa_clid ni el cuerpo.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MetaEventsEnvFixture } from './helpers/metaEventsTest.types.js';

const fakes = vi.hoisted(() => {
  const env: MetaEventsEnvFixture = { metaEvents: { token: 'TOKEN-SECRETO', datasetId: '123', wabaId: '456' }, GRAPH_VERSION: 'v0.0' };
  return {
    env,
    claim: vi.fn(),
    save: vi.fn((_input: object) => Promise.resolve()),
    post: vi.fn(),
    schedule: vi.fn((_expression: string, _task: () => Promise<void>) => ({}))
  };
});
vi.mock('../config/env.js', () => ({ env: fakes.env }));
vi.mock('../services/metaEventsOutbox.service.js', () => ({ claimNextMetaEvent: fakes.claim, saveMetaEventOutcome: fakes.save }));
vi.mock('../services/metaEventsClient.service.js', () => ({ postMetaEvent: fakes.post }));
vi.mock('node-cron', () => ({ default: { schedule: fakes.schedule } }));

import { runMetaEventsTick, startMetaEventsWorker } from '../services/metaEventsWorker.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const CONFIG = { token: 'TOKEN-SECRETO', datasetId: '123', wabaId: '456' };
const WAID = '525512345678';
const CLID = 'ARAkLmN0-clid';
const LEAD_ID = '64b7f0c2a1b2c3d4e5f60101';
const EVENT = {
  _id: new Types.ObjectId(), waId: WAID, eventName: 'LeadSubmitted', dedupeKey: `${LEAD_ID}:LeadSubmitted`,
  eventTime: new Date('2026-12-08T11:00:00.000Z'), ctwaClid: CLID, status: 'PENDING', attempts: 1, nextAttemptAt: NOW, lastErrorCode: null
};
const ACCEPTED = { kind: 'http', status: 200, body: { events_received: 1 } };

/** Las líneas `info` que escribió el logger en stdout, ya parseadas. */
function infoLines(): object[] {
  return vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => JSON.parse(String(chunk)));
}

beforeEach(() => {
  fakes.env.metaEvents = CONFIG;
  for (const fake of [fakes.claim, fakes.save, fakes.post, fakes.schedule]) fake.mockReset();
  fakes.claim.mockResolvedValue(null);
  fakes.save.mockResolvedValue(undefined);
  fakes.post.mockResolvedValue(ACCEPTED);
  fakes.schedule.mockReturnValue({});
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startMetaEventsWorker · arranque', () => {
  it('con las 3 variables → un tic por minuto; sin primera pasada al arrancar', () => {
    startMetaEventsWorker();
    expect(fakes.schedule).toHaveBeenCalledWith('* * * * *', expect.any(Function));
    expect(fakes.claim).not.toHaveBeenCalled();
  });

  it('falta alguna variable → no programa nada y lo dice UNA vez, sin valores', () => {
    fakes.env.metaEvents = null;
    startMetaEventsWorker();
    expect(fakes.schedule).not.toHaveBeenCalled();
    expect(infoLines()).toMatchObject([{ level: 'info', message: 'Eventos a Meta desactivados' }]);
  });

  it('un tic que falla → no lanza; error sin el token; el siguiente vuelve a intentar', async () => {
    startMetaEventsWorker();
    const [[, tick]] = fakes.schedule.mock.calls;
    fakes.claim.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(tick()).resolves.toBeUndefined();
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'meta-events-worker' }]);
    await tick();
    expect(fakes.claim).toHaveBeenCalledTimes(2);
  });
});

describe('runMetaEventsTick · un tic', () => {
  it('un evento → se manda con el cuerpo exacto, la config y GRAPH_VERSION; 2xx → SENT', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.claim).toHaveBeenCalledWith({ now: NOW });
    expect(fakes.post.mock.calls).toStrictEqual([[{
      body: {
        data: [{
          event_name: 'LeadSubmitted', event_time: Math.floor(EVENT.eventTime.getTime() / 1000), event_id: `${LEAD_ID}:LeadSubmitted`,
          action_source: 'business_messaging', messaging_channel: 'whatsapp', user_data: { whatsapp_business_account_id: '456', ctwa_clid: CLID }
        }]
      },
      config: CONFIG,
      graphVersion: 'v0.0'
    }]]);
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'SENT' } }]]);
  });

  it('hasta 20 por tic, uno por petición', async () => {
    fakes.claim.mockResolvedValue(EVENT);
    await runMetaEventsTick({ config: CONFIG });
    expect([fakes.claim.mock.calls.length, fakes.post.mock.calls.length, fakes.save.mock.calls.length]).toStrictEqual([20, 20, 20]);
  });

  it('se acaban los pendientes → para', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT).mockResolvedValueOnce(EVENT);
    await runMetaEventsTick({ config: CONFIG });
    expect([fakes.claim.mock.calls.length, fakes.post.mock.calls.length]).toStrictEqual([3, 2]);
  });

  it('más de 7 días → EXPIRED sin mandar', async () => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, eventTime: new Date('2026-11-30T12:00:00.000Z') });
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.post).not.toHaveBeenCalled();
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'EXPIRED' } }]]);
  });

  it('503 en el intento 2 → se guarda el reintento diferido (2 min) y no se vuelve a mandar en el mismo tic', async () => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, attempts: 2 });
    fakes.post.mockResolvedValue({ kind: 'http', status: 503, body: null });
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.post).toHaveBeenCalledTimes(1);
    expect(fakes.save.mock.calls).toStrictEqual([[{
      id: EVENT._id, outcome: { status: 'PENDING', errorCode: 'HTTP_503', nextAttemptAt: new Date('2026-12-08T12:02:00.000Z') }
    }]]);
  });

  it('log de cada evento: solo evento, estado, intentos y llave (sin teléfono, clic ni token)', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    await runMetaEventsTick({ config: CONFIG });
    const lines = infoLines();
    expect(lines).toMatchObject([{ module: 'meta-events-worker', eventName: 'LeadSubmitted', status: 'SENT', attempts: 1, dedupeKey: `${LEAD_ID}:LeadSubmitted` }]);
    for (const secret of [WAID, CLID, 'TOKEN-SECRETO']) expect(JSON.stringify(lines)).not.toContain(secret);
  });
});
