// Bandeja de salida de los eventos a Meta (services/metaEventsOutbox.service.ts, spec-17 C1). Frontera falsa: los
// modelos AdReferral y MetaConversionEvent y la config (`env.metaEvents`); el service corre real. Esperados desde
// spec-17:
// - C1 punto 1: sin las 3 variables, no se encola nada. Punto 3: con AdReferral se encola `LeadSubmitted` con el
//   `lastCtwaClid` (último clic) y `eventTime` = el momento del cambio; sin AdReferral, nada. Un duplicado (11000 en
//   `dedupeKey`) se ignora en silencio; cualquier otro error no rompe el movimiento: se loguea sin PII y se sigue
//   ("Precisiones": el encolado nunca lanza). Punto 2: campos y minimización (sin nombre ni teléfono cifrado).
// - "Precisiones": `dedupeKey` = `{leadId}:LeadSubmitted`, una vez por lead de por vida.
// - C1 punto 4 e "Inventario C1" (1): reclamo atómico (`findOneAndUpdate`, §12) de un pendiente cuyo turno llegó, con
//   un plazo de reserva de 2 min (literal, §4); el intento se suma al reclamar.
// - C1b punto 2: se guardan `leadId`, `lastFbtraceId` (si vino) y `sentAt`; punto 5: al pasar a SENT, `lastErrorCode`
//   queda null. Punto 4 y "decisiones C1b" (2): la ficha lee los eventos de un lead en una consulta, del más viejo al
//   más nuevo, sin ctwaClid ni fbtraceId.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MetaEventsEnvFixture } from './helpers/metaEventsTest.types.js';

const fakes = vi.hoisted(() => {
  const env: MetaEventsEnvFixture = { metaEvents: { token: 'test-capi', datasetId: '123', wabaId: '456' }, GRAPH_VERSION: 'v0.0' };
  const referralLean = vi.fn();
  const claimedLean = vi.fn();
  const summariesLean = vi.fn();
  const eventSort = vi.fn((_order: object) => ({ lean: summariesLean }));
  return {
    summariesLean,
    eventSort,
    eventFind: vi.fn((_filter: object, _projection: object) => ({ sort: eventSort })),
    env,
    referralLean,
    referralFindOne: vi.fn((_filter: object, _projection: object) => ({ lean: referralLean })),
    eventCreate: vi.fn((_doc: object) => Promise.resolve({})),
    claimedLean,
    eventFindOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: claimedLean })),
    eventUpdateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({}))
  };
});
vi.mock('../config/env.js', () => ({ env: fakes.env }));
vi.mock('../models/AdReferral.js', () => ({ AdReferral: { findOne: fakes.referralFindOne } }));
vi.mock('../models/MetaConversionEvent.js', () => ({
  MetaConversionEvent: { create: fakes.eventCreate, findOneAndUpdate: fakes.eventFindOneAndUpdate, updateOne: fakes.eventUpdateOne, find: fakes.eventFind }
}));

import { claimNextMetaEvent, enqueueLeadSubmittedSafely, readLeadMetaEvents, saveMetaEventOutcome } from '../services/metaEventsOutbox.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const LEAD_ID = '64b7f0c2a1b2c3d4e5f60101';
const WAID = '525512345678';
const AT = new Date('2026-12-08T11:00:00.000Z');
const NOW = new Date('2026-12-08T12:00:00.000Z');
const ENQUEUE = { leadId: new Types.ObjectId(LEAD_ID), waId: WAID, at: AT };

beforeEach(() => {
  fakes.env.metaEvents = { token: 'test-capi', datasetId: '123', wabaId: '456' };
  fakes.referralLean.mockReset();
  fakes.referralLean.mockResolvedValue({ lastCtwaClid: 'ARAkLmN0-last' });
  fakes.claimedLean.mockReset();
  fakes.claimedLean.mockResolvedValue(null);
  for (const fake of [fakes.referralFindOne, fakes.eventCreate, fakes.eventFindOneAndUpdate, fakes.eventUpdateOne]) fake.mockClear();
  fakes.eventCreate.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('enqueueLeadSubmittedSafely · encolar LeadSubmitted', () => {
  it('llegó por anuncio → un evento PENDING con su leadId, el último clic, la hora del cambio y la llave {leadId}:LeadSubmitted', async () => {
    await enqueueLeadSubmittedSafely(ENQUEUE);
    expect(fakes.referralFindOne).toHaveBeenCalledWith({ waId: WAID }, { lastCtwaClid: 1, _id: 0 });
    expect(fakes.eventCreate.mock.calls).toStrictEqual([[{
      leadId: ENQUEUE.leadId,
      waId: WAID,
      eventName: 'LeadSubmitted',
      dedupeKey: `${LEAD_ID}:LeadSubmitted`,
      eventTime: AT,
      ctwaClid: 'ARAkLmN0-last',
      nextAttemptAt: NOW
    }]]);
  });

  it('sin AdReferral (no llegó por anuncio) → nada', async () => {
    fakes.referralLean.mockResolvedValue(null);
    await enqueueLeadSubmittedSafely(ENQUEUE);
    expect(fakes.eventCreate).not.toHaveBeenCalled();
  });

  it('función apagada (faltan variables) → nada, ni siquiera lee AdReferral', async () => {
    fakes.env.metaEvents = null;
    await enqueueLeadSubmittedSafely(ENQUEUE);
    expect([fakes.referralFindOne.mock.calls.length, fakes.eventCreate.mock.calls.length]).toStrictEqual([0, 0]);
  });

  it('ya se encoló para esa persona (11000 en dedupeKey) → se ignora en silencio', async () => {
    fakes.eventCreate.mockRejectedValue(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    await expect(enqueueLeadSubmittedSafely(ENQUEUE)).resolves.toBeUndefined();
    expect(loggedLinesAt({ level: 'warn' })).toStrictEqual([]);
  });

  it('otra falla → no lanza; warn sin teléfono ni clic', async () => {
    fakes.eventCreate.mockRejectedValue(new Error(`Mongo caído ${WAID}`));
    await expect(enqueueLeadSubmittedSafely(ENQUEUE)).resolves.toBeUndefined();
    const lines = loggedLinesAt({ level: 'warn' });
    expect(lines).toMatchObject([{ module: 'meta-events', eventName: 'LeadSubmitted' }]);
    expect(JSON.stringify(lines)).not.toContain('ARAkLmN0');
  });

  it('falla al leer AdReferral → no lanza', async () => {
    fakes.referralLean.mockRejectedValue(new Error('Mongo caído'));
    await expect(enqueueLeadSubmittedSafely(ENQUEUE)).resolves.toBeUndefined();
  });
});

describe('claimNextMetaEvent · reclamo atómico', () => {
  it('el pendiente más atrasado cuyo turno llegó; suma el intento y lo aparta 2 min', async () => {
    const claimed = { _id: new Types.ObjectId(), attempts: 1 };
    fakes.claimedLean.mockResolvedValue(claimed);
    expect(await claimNextMetaEvent({ now: NOW })).toBe(claimed);
    expect(fakes.eventFindOneAndUpdate.mock.calls).toStrictEqual([[
      { status: 'PENDING', nextAttemptAt: { $lte: NOW } },
      { $set: { nextAttemptAt: new Date('2026-12-08T12:02:00.000Z') }, $inc: { attempts: 1 } },
      { sort: { nextAttemptAt: 1 }, new: true }
    ]]);
  });

  it('nada por mandar → null', async () => {
    expect(await claimNextMetaEvent({ now: NOW })).toBeNull();
  });
});

describe('saveMetaEventOutcome · el desenlace', () => {
  const id = new Types.ObjectId();
  const NEXT = new Date('2026-12-08T12:01:00.000Z');

  it.each([
    ['SENT (con rastreo)', { status: 'SENT' as const, fbtraceId: 'T1' }, { status: 'SENT', lastFbtraceId: 'T1', sentAt: NOW, lastErrorCode: null }],
    ['SENT (sin rastreo)', { status: 'SENT' as const, fbtraceId: null }, { status: 'SENT', sentAt: NOW, lastErrorCode: null }],
    ['EXPIRED', { status: 'EXPIRED' as const }, { status: 'EXPIRED' }],
    ['FAILED', { status: 'FAILED' as const, errorCode: '100', fbtraceId: 'T2' }, { status: 'FAILED', lastFbtraceId: 'T2', lastErrorCode: '100' }],
    ['PENDING (reintento por red)', { status: 'PENDING' as const, errorCode: 'NETWORK', fbtraceId: null, nextAttemptAt: NEXT }, { status: 'PENDING', lastErrorCode: 'NETWORK', nextAttemptAt: NEXT }]
  ])('%s → solo esos campos', async (_label, outcome, set) => {
    await saveMetaEventOutcome({ id, outcome, at: NOW });
    expect(fakes.eventUpdateOne.mock.calls).toStrictEqual([[{ _id: id }, { $set: set }]]);
  });
});

describe('readLeadMetaEvents · los eventos de un lead para su ficha', () => {
  it('una consulta por leadId, del más viejo al más nuevo, sin ctwaClid ni fbtrace', async () => {
    const rows = [{ eventName: 'LeadSubmitted', status: 'SENT' }];
    fakes.summariesLean.mockResolvedValue(rows);
    const leadId = new Types.ObjectId(LEAD_ID);
    expect(await readLeadMetaEvents({ leadId })).toBe(rows);
    expect(fakes.eventFind.mock.calls).toStrictEqual([[
      { leadId },
      { eventName: 1, status: 1, attempts: 1, lastErrorCode: 1, sentAt: 1, updatedAt: 1, _id: 0 }
    ]]);
    expect(fakes.eventSort).toHaveBeenCalledWith({ createdAt: 1 });
  });
});
