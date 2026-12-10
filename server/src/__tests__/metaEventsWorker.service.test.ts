// Worker de los eventos a Meta (services/metaEventsWorker.service.ts, spec-17 C1). Frontera falsa: la bandeja
// (reclamar y guardar), el cliente HTTP (`postMetaEvent`: ningún test pega a la red), node-cron y la config; el worker y
// los mappers corren reales. Esperados desde spec-17:
// - C1 punto 1: si falta alguna variable, no se manda nada y se loguea UNA vez "eventos a Meta desactivados", sin
//   valores; el arranque no falla. Punto 4: un tic por minuto (node-cron); hasta 20 por tic ("Inventario C1" 6,
//   literal); un evento por petición; más de 7 días → EXPIRED sin mandar; el desenlace sale de la respuesta.
// - "Inventario C1" (1): sin segundo intento dentro del mismo tic (el reintento va diferido).
// - C1b punto 1: un log por desenlace. FAILED → error "Evento a Meta rechazado"; reintento → warn "Evento a Meta falló;
//   se reintenta" (con nextAttemptAt); EXPIRED → warn "Evento a Meta vencido (más de 7 días)"; SENT → info "Evento a
//   Meta enviado" (con fbtraceId). Las fallas: eventName, leadId, attempt, maxAttempts (5), errorCode, errorMeaning y
//   fbtraceId. "decisiones C1b" (3): todos llevan dedupeKey; un evento sin leadId (de antes de C1b) no rompe nada.
//   Punto 4: con la config completa, "Eventos a Meta activados" una vez, sin valores. Nunca waId, token, ctwa_clid,
//   URL, cuerpo ni el mensaje crudo de Meta.
// - spec-35 punto 4 y "Decisiones del inventario": si el contacto se bloqueó mientras el evento esperaba, el worker no lo
//   manda: queda CANCELLED, con un info sin teléfono. "Bordes de Tests": el bloqueo se revisa antes que el vencimiento
//   de 7 días (un bloqueado viejo queda CANCELLED, no EXPIRED).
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
// spec-35: el bloqueo de contactos (BD falsa de helpers/contactBlockStore.ts; contactBlock.service corre real).
const blocks = await vi.hoisted(async () => import('./helpers/contactBlockStore.js'));
vi.mock('../models/ContactBlock.js', () => blocks.fakeContactBlockModule);

import { runMetaEventsTick, startMetaEventsWorker } from '../services/metaEventsWorker.service.js';
import { loggedInfoLines, loggedLinesAt } from './helpers/loggedLines.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const CONFIG = { token: 'TOKEN-SECRETO', datasetId: '123', wabaId: '456' };
const WAID = '525512345678';
const CLID = 'ARAkLmN0-clid';
const LEAD_ID = '64b7f0c2a1b2c3d4e5f60101';
const EVENT = {
  _id: new Types.ObjectId(), leadId: new Types.ObjectId(LEAD_ID), waId: WAID, eventName: 'LeadSubmitted', dedupeKey: `${LEAD_ID}:LeadSubmitted`,
  eventTime: new Date('2026-12-08T11:00:00.000Z'), ctwaClid: CLID, status: 'PENDING', attempts: 1, nextAttemptAt: NOW, lastErrorCode: null
};
const ACCEPTED = { kind: 'http', status: 200, body: { events_received: 1 } };

beforeEach(() => {
  fakes.env.metaEvents = CONFIG;
  blocks.resetContactBlockDb();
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
  it('con las 3 variables → un tic por minuto, sin primera pasada; dice UNA vez "activados", sin valores', () => {
    startMetaEventsWorker();
    expect(fakes.schedule).toHaveBeenCalledWith('* * * * *', expect.any(Function));
    expect(fakes.claim).not.toHaveBeenCalled();
    expect(loggedInfoLines()).toStrictEqual([{ level: 'info', time: expect.any(String), module: 'meta-events-worker', message: 'Eventos a Meta activados' }]);
  });

  it('falta alguna variable → no programa nada y lo dice UNA vez, sin valores', () => {
    fakes.env.metaEvents = null;
    startMetaEventsWorker();
    expect(fakes.schedule).not.toHaveBeenCalled();
    expect(loggedInfoLines()).toStrictEqual([{ level: 'info', time: expect.any(String), module: 'meta-events-worker', message: 'Eventos a Meta desactivados' }]);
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
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'SENT', fbtraceId: null }, at: NOW }]]);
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
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'EXPIRED' }, at: NOW }]]);
  });

  it('503 en el intento 2 → se guarda el reintento diferido (2 min) y no se vuelve a mandar en el mismo tic', async () => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, attempts: 2 });
    fakes.post.mockResolvedValue({ kind: 'http', status: 503, body: null });
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.post).toHaveBeenCalledTimes(1);
    expect(fakes.save.mock.calls).toStrictEqual([[{
      id: EVENT._id,
      outcome: { status: 'PENDING', errorCode: 'HTTP_503', fbtraceId: null, errorSubcode: null, errorDetail: null, nextAttemptAt: new Date('2026-12-08T12:02:00.000Z') },
      at: NOW
    }]]);
  });
});

describe('runMetaEventsTick · un log por desenlace (C1b)', () => {
  const WHO = { eventName: 'LeadSubmitted', leadId: LEAD_ID, dedupeKey: `${LEAD_ID}:LeadSubmitted` };
  const BASE = { time: expect.any(String), module: 'meta-events-worker' };

  /** El único log que dejó el tic (de cualquier nivel). */
  function onlyLine(): object {
    const lines = [...loggedInfoLines(), ...loggedLinesAt({ level: 'warn' }), ...loggedLinesAt({ level: 'error' })];
    expect(lines).toHaveLength(1);
    return lines[0] ?? {};
  }

  it('SENT → info "Evento a Meta enviado" con el rastreo', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    fakes.post.mockResolvedValue({ kind: 'http', status: 200, body: { events_received: 1, fbtrace_id: 'FBTRACE' } });
    await runMetaEventsTick({ config: CONFIG });
    expect(onlyLine()).toStrictEqual({ ...BASE, level: 'info', message: 'Evento a Meta enviado', ...WHO, fbtraceId: 'FBTRACE' });
  });

  it('FAILED → error "Evento a Meta rechazado": intento, máximo, código, explicación y rastreo; nunca el mensaje crudo', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    fakes.post.mockResolvedValue({ kind: 'http', status: 400, body: { error: { code: 190, message: `crudo ${WAID}`, fbtrace_id: 'FBTRACE' } } });
    await runMetaEventsTick({ config: CONFIG });
    const line = onlyLine();
    expect(line).toStrictEqual({
      ...BASE, level: 'error', message: 'Evento a Meta rechazado', ...WHO,
      attempt: 1, maxAttempts: 5, errorCode: '190', errorMeaning: 'El token no es válido o expiró', fbtraceId: 'FBTRACE', errorSubcode: null
    });
    expect(JSON.stringify(line)).not.toContain('crudo');
  });

  // spec-29 parte 2: el log lleva solo el subcódigo (número); el texto de Meta nunca, porque podría repetir lo que mandamos.
  it('FAILED con subcódigo y textos de Meta → el log lleva errorSubcode, nunca el texto', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    const error = { code: 100, error_subcode: 2804003, error_user_title: `título ${WAID}`, error_user_msg: `detalle ${CLID}`, message: 'crudo' };
    fakes.post.mockResolvedValue({ kind: 'http', status: 400, body: { error } });
    await runMetaEventsTick({ config: CONFIG });
    const line = onlyLine();
    expect(line).toMatchObject({ level: 'error', message: 'Evento a Meta rechazado', errorCode: '100', errorSubcode: 2804003 });
    for (const text of ['título', 'detalle', 'crudo', WAID, CLID]) expect(JSON.stringify(line)).not.toContain(text);
  });

  it('reintento → warn "Evento a Meta falló; se reintenta" con nextAttemptAt en ISO', async () => {
    fakes.claim.mockResolvedValueOnce(EVENT);
    fakes.post.mockResolvedValue({ kind: 'network' });
    await runMetaEventsTick({ config: CONFIG });
    expect(onlyLine()).toStrictEqual({
      ...BASE, level: 'warn', message: 'Evento a Meta falló; se reintenta', ...WHO,
      attempt: 1, maxAttempts: 5, errorCode: 'NETWORK', errorMeaning: 'Meta no respondió (red o tiempo de espera)', fbtraceId: null,
      errorSubcode: null, nextAttemptAt: '2026-12-08T12:01:00.000Z'
    });
  });

  it('EXPIRED → warn "Evento a Meta vencido (más de 7 días)" solo con evento, lead y llave', async () => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, eventTime: new Date('2026-11-30T12:00:00.000Z') });
    await runMetaEventsTick({ config: CONFIG });
    expect(onlyLine()).toStrictEqual({ ...BASE, level: 'warn', message: 'Evento a Meta vencido (más de 7 días)', ...WHO });
  });

  it('evento de antes de C1b (sin leadId) → no se rompe; leadId null y la llave lo identifica', async () => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, leadId: undefined });
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.save).toHaveBeenCalledTimes(1);
    expect(onlyLine()).toMatchObject({ message: 'Evento a Meta enviado', leadId: null, dedupeKey: `${LEAD_ID}:LeadSubmitted` });
  });

  it.each([
    ['SENT', ACCEPTED, EVENT.eventTime],
    ['FAILED', { kind: 'http', status: 400, body: { error: { code: 100 } } }, EVENT.eventTime],
    ['PENDING', { kind: 'http', status: 503, body: null }, EVENT.eventTime],
    ['EXPIRED', ACCEPTED, new Date('2026-11-30T12:00:00.000Z')]
  ])('%s → el log no lleva teléfono, clic, token, URL ni cuerpo', async (_status, response, eventTime) => {
    fakes.claim.mockResolvedValueOnce({ ...EVENT, eventTime });
    fakes.post.mockResolvedValue(response);
    await runMetaEventsTick({ config: CONFIG });
    const text = JSON.stringify(onlyLine());
    for (const secret of [WAID, CLID, 'TOKEN-SECRETO', 'graph.facebook', 'event_time']) expect(text).not.toContain(secret);
  });
});

describe('spec-35 · contacto bloqueado', () => {
  it.each([
    ['guardado en el formato interno', WAID],
    ['el evento con 521', '5215512345678']
  ])('se bloqueó mientras esperaba (%s) → CANCELLED sin mandar; info solo con evento, lead y llave', async (_label, eventWaId) => {
    blocks.givenContactBlock({ waId: WAID });
    fakes.claim.mockResolvedValueOnce({ ...EVENT, waId: eventWaId });
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.post).not.toHaveBeenCalled();
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'CANCELLED' }, at: NOW }]]);
    expect(loggedInfoLines()).toStrictEqual([{
      level: 'info', time: expect.any(String), module: 'meta-events-worker', message: 'Evento a Meta cancelado: el contacto está bloqueado',
      eventName: 'LeadSubmitted', leadId: LEAD_ID, dedupeKey: `${LEAD_ID}:LeadSubmitted`
    }]);
  });

  it('bloqueado y además con más de 7 días → CANCELLED, no EXPIRED', async () => {
    blocks.givenContactBlock({ waId: WAID });
    fakes.claim.mockResolvedValueOnce({ ...EVENT, eventTime: new Date('2026-11-30T12:00:00.000Z') });
    await runMetaEventsTick({ config: CONFIG });
    expect([fakes.post.mock.calls, fakes.save.mock.calls]).toStrictEqual([[], [[{ id: EVENT._id, outcome: { status: 'CANCELLED' }, at: NOW }]]]);
  });

  it('se desbloqueó antes → se manda como siempre', async () => {
    blocks.givenContactBlock({ waId: WAID, active: false });
    fakes.claim.mockResolvedValueOnce(EVENT);
    await runMetaEventsTick({ config: CONFIG });
    expect(fakes.save.mock.calls).toStrictEqual([[{ id: EVENT._id, outcome: { status: 'SENT', fbtraceId: null }, at: NOW }]]);
  });
});
