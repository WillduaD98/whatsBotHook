// El reloj de los recordatorios a prospectos atorados dentro de processIncomingMessage (spec-53 y su Revisión 1), con
// prospectReminder.service real sobre una BD falsa de Prospect que aplica el filtro monótono como Mongo. Frontera:
// setup/escalera.setup.ts y setup/funnel.setup.ts. Esperados del spec y de las decisiones del Arquitecto:
// - el reloj (lastInboundAt) es la hora del mensaje de Meta (`timestamp`), no la hora en que el worker lo procesa; sin
//   timestamp, la hora de proceso; guarda el número del negocio al que escribió;
// - solo lo mueve un mensaje ENTRANTE (las respuestas del bot no); también el que pasó el tope de spec-49;
// - es monótono: un reintento del mismo mensaje no lo mueve ni cuenta dos veces "retomó"; un mensaje viejo que llega
//   fuera de orden no lo regresa;
// - "retomó" (`prospect_reminder_resumed`, { reminder, step }) si para su mensaje anterior ya había salido uno;
// - si la BD falla al moverlo, el bot contesta igual y el warn no lleva el teléfono.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectMainMenu, loadSubject, PHONE_NUMBER_ID, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type {
  FakeInboundClockFilter,
  FakeInboundClockUpdate,
  FakeInboundProspect,
  IncomingSubject,
  InboundMessage,
  TimedMessageInput
} from './helpers/incomingMessage.types.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

/** 1765400000 s = 2025-12-10T20:53:20Z: la hora en que el cliente mandó el mensaje. */
const SENT_AT = new Date('2025-12-10T20:53:20.000Z');
/** El worker lo procesa 2 h después (atrasado). */
const PROCESSED_AT = new Date('2025-12-10T22:53:20.000Z');
/** Su mensaje anterior, 4 h antes; para él ya había salido el 1º. */
const PREVIOUS_AT = new Date('2025-12-10T16:53:20.000Z');
let subject: IncomingSubject;
const store: FakeInboundProspect[] = [];

/** Un texto con la hora con que lo manda Meta. */
function messageAt(input: TimedMessageInput): InboundMessage {
  return { ...textMsg(input.text), timestamp: input.timestamp };
}

/** `Prospect.findOneAndUpdate(filtro monótono, $set, { returnDocument: 'before' }).lean()` como Mongo. */
function clockFindOneAndUpdate(filter: FakeInboundClockFilter, update: FakeInboundClockUpdate) {
  const doc = store.find((candidate) => candidate.waId === filter.waId && filter.$or.some((clause) =>
    clause.lastInboundAt === null ? candidate.lastInboundAt === null : candidate.lastInboundAt !== null && candidate.lastInboundAt < clause.lastInboundAt.$lt));
  const before = doc ? { ...doc } : null;
  if (doc) Object.assign(doc, update.$set);
  return { lean: () => Promise.resolve(before) };
}

/** Las líneas "retomó" que escribió el logger (stdout). */
function resumedLines(): string[] {
  return vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => String(chunk)).filter((line) => line.includes('prospect_reminder_resumed'));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(PROCESSED_AT);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  subject = await loadSubject(incomingMocks);
  store.length = 0;
  store.push({ waId: WAID, step: 'PHOTOS', lastInboundAt: PREVIOUS_AT, lastInboundPhoneNumberId: 'otro-numero', firstReminderFor: PREVIOUS_AT, lastReminderFor: null });
  funnelDb.prospectInboundFindOneAndUpdate.mockImplementation(clockFindOneAndUpdate);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('spec-53 R1 · la hora del mensaje de Meta', () => {
  it('worker atrasado 2 h → el reloj es la hora del mensaje, con el número del negocio; el bot contesta', async () => {
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400000' }));
    expect([store[0]?.lastInboundAt, store[0]?.lastInboundPhoneNumberId]).toStrictEqual([SENT_AT, PHONE_NUMBER_ID]);
    expectMainMenu(subject.m);
  });

  it('sin timestamp → la hora en que se procesa', async () => {
    await subject.run(textMsg('Hola'));
    expect(store[0]?.lastInboundAt).toStrictEqual(PROCESSED_AT);
  });

  it('las respuestas del bot no lo mueven: toda escritura del reloj lleva la hora del mensaje entrante', async () => {
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400000' }));
    const written = funnelDb.prospectInboundFindOneAndUpdate.mock.calls.map(([, update]) => update.$set.lastInboundAt);
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((at) => at.getTime() === SENT_AT.getTime())).toBe(true);
  });
});

describe('spec-53 R1 · monótono', () => {
  it('"retomó" después del 1º → una línea { reminder: FIRST, step: PHOTOS }; el reintento del mismo mensaje no mueve nada ni la repite', async () => {
    const message = messageAt({ text: 'Hola', timestamp: '1765400000' });
    await subject.run(message);
    await subject.run(message);
    expect(store[0]?.lastInboundAt).toStrictEqual(SENT_AT);
    expect(resumedLines().map((line) => JSON.parse(line))).toMatchObject([{ message: 'prospect_reminder_resumed', reminder: 'FIRST', step: 'PHOTOS' }]);
    expect(resumedLines().join('')).not.toMatch(/5512345678/);
  });

  it('un mensaje viejo que llega fuera de orden no regresa el reloj', async () => {
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400060' }));
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400000' }));
    expect(store[0]?.lastInboundAt).toStrictEqual(new Date('2025-12-10T20:54:20.000Z'));
  });

  it('el mensaje que pasó el tope de spec-49 también lo mueve (sí escribió)', async () => {
    for (let sent = 0; sent < 20; sent += 1) await subject.run(messageAt({ text: 'Hola', timestamp: '1765400000' }));
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400030' }));
    expect(subject.m.sendText).toHaveBeenCalledTimes(1);
    expect(store[0]?.lastInboundAt).toStrictEqual(new Date('2025-12-10T20:53:50.000Z'));
  });
});

describe('spec-53 · si la BD falla al mover el reloj', () => {
  it('el bot contesta igual y el warn no lleva el teléfono', async () => {
    funnelDb.prospectInboundFindOneAndUpdate.mockImplementation(() => ({ lean: () => Promise.reject(new Error(`Mongo caído ${WAID}`)) }));
    await subject.run(messageAt({ text: 'Hola', timestamp: '1765400000' }));
    expectMainMenu(subject.m);
    expect(loggedLinesAt({ level: 'warn' }).length).toBeGreaterThan(0);
    expect(JSON.stringify(loggedLinesAt({ level: 'warn' }))).not.toMatch(/5512345678/);
  });
});
