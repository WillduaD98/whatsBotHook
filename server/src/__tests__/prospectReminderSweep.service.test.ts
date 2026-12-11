// Barrido de los recordatorios a prospectos atorados (spec-53, services/prospectReminderSweep.service.ts con
// prospectReminder.service y los mappers reales). Frontera falsa: los modelos Prospect (con el reclamo condicional como
// Mongo), Conversation y FunnelLead, los bloqueos (contactBlock.service), el envío de WhatsApp, el historial y
// node-cron. Cada caso carga el barrido de nuevo (sin pasada corriendo). Esperados literales del spec:
// - cada 5 min (`*/5 * * * *`), con una primera pasada al arrancar que, si falla, solo se loguea;
// - candidatos: paso con recordatorio, en curso, último mensaje entre `ahora − (24 h − 15 min)` y `ahora − 3 h`, con el
//   número del negocio guardado;
// - sale desde el número al que escribió el cliente (senderPhoneNumberId), con el texto de su paso, y queda en su chat;
// - se reclama antes de mandar, condicionado al mismo reloj: nunca dos veces, y si el cliente escribe en medio no sale;
// - si Meta lo rechaza (131047) no se reintenta; queda en el log (botNotice, spec-53 R1) sin el teléfono;
// - un fallo de la BD en una pasada se loguea como error (sin PII) y no manda nada;
// - medición: "prospect_reminders_sent" con { first, last }.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FakeReminderClaimFilter,
  FakeReminderClaimUpdate,
  FakeReminderProspect,
  GivenReminderProspectInput
} from './helpers/prospectReminderTest.types.js';

const fakes = vi.hoisted(() => {
  const prospects: FakeReminderProspect[] = [];
  /** ¿El reclamo encuentra al prospecto? Mismo reloj y ese recordatorio sin salir (como el filtro de Mongo). */
  const claimMatches = (doc: FakeReminderProspect, filter: FakeReminderClaimFilter) =>
    doc._id.equals(filter._id) && doc.lastInboundAt?.getTime() === filter.lastInboundAt.getTime() &&
    doc.lastReminderFor?.getTime() !== filter.lastReminderFor.$ne.getTime() &&
    (filter.firstReminderFor === undefined || doc.firstReminderFor?.getTime() !== filter.firstReminderFor.$ne.getTime());
  const prospectsLean = vi.fn(() => Promise.resolve(prospects.map((doc) => ({ ...doc }))));
  return {
    prospects,
    prospectsLean,
    prospectFind: vi.fn((_filter: object, _projection: object) => ({ lean: prospectsLean })),
    prospectUpdateOne: vi.fn((filter: FakeReminderClaimFilter, update: FakeReminderClaimUpdate) => {
      const doc = prospects.find((candidate) => claimMatches(candidate, filter));
      if (doc) Object.assign(doc, update.$set);
      return Promise.resolve({ acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 });
    }),
    conversationsLean: vi.fn((): Promise<object[]> => Promise.resolve([])),
    leadsLean: vi.fn((): Promise<object[]> => Promise.resolve([])),
    readActiveBlocks: vi.fn((_input: object): Promise<object[]> => Promise.resolve([])),
    sendText: vi.fn((_input: object) => Promise.resolve('wamid.recordatorio')),
    saveOutgoingMessage: vi.fn((_message: object) => Promise.resolve()),
    schedule: vi.fn((_expression: string, _task: () => Promise<void>) => ({}))
  };
});
vi.mock('../models/Prospect.js', () => ({ Prospect: { find: fakes.prospectFind, updateOne: fakes.prospectUpdateOne } }));
vi.mock('../models/Conversation.js', () => ({ Conversation: { find: () => ({ lean: fakes.conversationsLean }) } }));
vi.mock('../models/FunnelLead.js', () => ({ FunnelLead: { find: () => ({ lean: fakes.leadsLean }) } }));
vi.mock('../services/contactBlock.service.js', () => ({ readActiveBlocks: fakes.readActiveBlocks }));
vi.mock('../services/whatsappMessage.service.js', () => ({ sendText: fakes.sendText, sendButtons: vi.fn(), sendList: vi.fn() }));
vi.mock('../services/context.service.js', () => ({ saveOutgoingMessage: fakes.saveOutgoingMessage }));
vi.mock('node-cron', () => ({ default: { schedule: fakes.schedule } }));

import { loggedInfoLines, loggedLinesAt } from './helpers/loggedLines.js';

const WAID = '525512345678';
const BUSINESS_PHONE = 'business-phone-1';
const ANCHOR = new Date('2026-12-10T10:00:00-06:00');
const FIRST_DUE = new Date('2026-12-10T13:00:00-06:00');
const PHOTOS_TEXT = 'Te faltan las fotos de tu negocio para seguir con tu solicitud 📸. Cuando puedas, mándalas por aquí.';
const LAST_TEXT = 'Te escribimos por última vez para recordarte tu solicitud de crédito. Si quieres continuar, contesta aquí y seguimos donde te quedaste 🙌.';
const PROSPECT_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60b01');

/** Un prospecto atorado en fotos desde las 10:00, con el bot y en Calificando; el caso cambia lo que necesita. */
function givenProspect(input: GivenReminderProspectInput): void {
  fakes.prospects.push({
    _id: PROSPECT_ID, waId: WAID, step: 'PHOTOS', outcome: 'EN_CURSO', lastInboundAt: ANCHOR, lastInboundPhoneNumberId: BUSINESS_PHONE,
    firstReminderFor: null, firstReminderSentAt: null, lastReminderFor: null, ...input.overrides
  });
}

/** Carga el barrido de nuevo, lo arranca (primera pasada) y devuelve la pasada periódica que programó. */
async function startSweep(): Promise<() => Promise<void>> {
  vi.resetModules();
  const { startProspectReminderSweep } = await import('../services/prospectReminderSweep.service.js');
  await startProspectReminderSweep();
  const task = fakes.schedule.mock.calls[0]?.[1];
  if (!task) throw new Error('el barrido no se programó');
  return task;
}

beforeEach(() => {
  fakes.prospects.length = 0;
  for (const fake of [fakes.prospectFind, fakes.prospectUpdateOne, fakes.sendText, fakes.saveOutgoingMessage, fakes.schedule, fakes.readActiveBlocks]) fake.mockClear();
  fakes.prospectsLean.mockClear();
  fakes.conversationsLean.mockResolvedValue([{ waId: WAID, stage: 'PROSPECT', attention: null, lastTeamMessageAt: null }]);
  fakes.leadsLean.mockResolvedValue([{ waId: WAID, stage: 'CALIFICANDO' }]);
  fakes.readActiveBlocks.mockResolvedValue([]);
  fakes.sendText.mockResolvedValue('wamid.recordatorio');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIRST_DUE);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('arranque', () => {
  it('una primera pasada al arrancar y luego cada 5 min; busca con el filtro de candidatos', async () => {
    await startSweep();
    expect(fakes.schedule).toHaveBeenCalledWith('*/5 * * * *', expect.any(Function));
    expect(fakes.prospectFind.mock.calls[0]?.[0]).toStrictEqual({
      step: {
        $in: ['HAS_BUSINESS', 'BUSINESS_AGE', 'MAIN_ACTIVITY', 'STATE', 'OTHER_STATE', 'CITY', 'OTHER_CITY', 'PRIVACY', 'LOCATION', 'AMOUNT', 'TERM', 'RESULT',
          'BUSINESS_DESCRIPTION', 'OPEN_DAYS', 'PHOTOS', 'FULL_NAME', 'ADDRESS_PROOF']
      },
      outcome: 'EN_CURSO',
      lastInboundAt: { $gt: new Date('2026-12-09T13:15:00-06:00'), $lte: new Date('2026-12-10T10:00:00-06:00') },
      lastInboundPhoneNumberId: { $type: 'string' }
    });
  });

  it('la primera pasada falla (BD) → no lanza, se programa igual y el error va al log sin el teléfono', async () => {
    fakes.prospectsLean.mockRejectedValueOnce(new Error(`Mongo caído ${WAID}`));
    await expect(startSweep()).resolves.toBeInstanceOf(Function);
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'prospect-reminder-sweep' }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'error' }))).not.toMatch(/5512345678/);
    expect(fakes.sendText).not.toHaveBeenCalled();
  });
});

describe('el 1º: reclamado, desde el número del cliente, con el texto de su paso y en su chat', () => {
  it('a las 3 h → se reclama con el reloj, sale y queda en el chat; el log cuenta { first: 1, last: 0 }', async () => {
    givenProspect({ overrides: {} });
    await startSweep();
    expect(fakes.prospectUpdateOne.mock.calls[0]?.[1]).toStrictEqual({ $set: { firstReminderFor: ANCHOR, firstReminderSentAt: FIRST_DUE } });
    expect(fakes.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: PHOTOS_TEXT, senderPhoneNumberId: BUSINESS_PHONE }]]);
    expect(fakes.saveOutgoingMessage.mock.calls).toStrictEqual([[{ waId: WAID, text: PHOTOS_TEXT, messageId: 'wamid.recordatorio' }]]);
    expect(loggedInfoLines()).toEqual(expect.arrayContaining([expect.objectContaining({ message: 'prospect_reminders_sent', first: 1, last: 0 })]));
  });

  it('nunca dos veces: otra pasada con el candidato leído antes del reclamo → el reclamo no gana y no sale', async () => {
    givenProspect({ overrides: {} });
    const sweep = await startSweep();
    fakes.prospectsLean.mockResolvedValueOnce([{ ...fakes.prospects[0], firstReminderFor: null, firstReminderSentAt: null }]);
    await sweep();
    expect(fakes.sendText).toHaveBeenCalledTimes(1);
  });

  it('el cliente escribió entre la lectura y el envío → el reclamo no gana y no sale nada', async () => {
    givenProspect({ overrides: {} });
    fakes.prospectsLean.mockImplementationOnce(async () => {
      const stale = fakes.prospects.map((doc) => ({ ...doc }));
      Object.assign(fakes.prospects[0] ?? {}, { lastInboundAt: new Date('2026-12-10T12:59:00-06:00') });
      return stale;
    });
    await startSweep();
    expect([fakes.prospectUpdateOne.mock.calls.length, fakes.sendText.mock.calls]).toStrictEqual([1, []]);
  });

  it.each([
    { label: 'fuera de Calificando', leads: [{ waId: WAID, stage: 'SOLICITUD_COMPLETA' }], blocks: [] },
    { label: 'bloqueado (guardado con 521)', leads: [{ waId: WAID, stage: 'CALIFICANDO' }], blocks: [{ waId: '5215512345678' }] }
  ])('$label → ni se reclama ni sale', async ({ leads, blocks }) => {
    givenProspect({ overrides: {} });
    fakes.leadsLean.mockResolvedValue(leads);
    fakes.readActiveBlocks.mockResolvedValue(blocks);
    await startSweep();
    expect([fakes.prospectUpdateOne.mock.calls, fakes.sendText.mock.calls]).toStrictEqual([[], []]);
  });
});

describe('el último', () => {
  it('a las 23 h, con el 1º ya enviado → sale el texto de todos y se marca', async () => {
    givenProspect({ overrides: { firstReminderFor: ANCHOR, firstReminderSentAt: FIRST_DUE } });
    vi.setSystemTime(new Date('2026-12-11T09:00:00-06:00'));
    await startSweep();
    expect(fakes.prospectUpdateOne.mock.calls[0]?.[1]).toStrictEqual({ $set: { lastReminderFor: ANCHOR } });
    expect(fakes.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: LAST_TEXT, senderPhoneNumberId: BUSINESS_PHONE }]]);
    expect(loggedInfoLines()).toEqual(expect.arrayContaining([expect.objectContaining({ message: 'prospect_reminders_sent', first: 0, last: 1 })]));
  });
});

describe('fallas', () => {
  it('Meta lo rechaza (131047) → no truena, warn sin el teléfono, y la pasada siguiente no lo reintenta', async () => {
    givenProspect({ overrides: {} });
    fakes.sendText.mockRejectedValueOnce(new Error(`(#131047) Re-engagement message to ${WAID}`));
    const sweep = await startSweep();
    await sweep();
    expect(fakes.sendText).toHaveBeenCalledTimes(1);
    expect(fakes.saveOutgoingMessage).not.toHaveBeenCalled();
    // spec-53 R1 (cambio declarado): el envío pasa por botNotice.service, que registra el fallo con su texto fijo.
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'bot-notice', message: 'No se pudo mandar el recordatorio al prospecto' }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'error' }))).not.toMatch(/5512345678/);
  });

  it('la BD falla al reclamar → error en el log (sin el teléfono) y no sale nada', async () => {
    givenProspect({ overrides: {} });
    fakes.prospectUpdateOne.mockRejectedValueOnce(new Error(`Mongo caído ${WAID}`));
    await startSweep();
    expect(fakes.sendText).not.toHaveBeenCalled();
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'prospect-reminder-sweep' }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'error' }))).not.toMatch(/5512345678/);
  });

  it('sin traslape: si una pasada sigue corriendo, la siguiente se salta', async () => {
    const sweep = await startSweep();
    let release: (value: FakeReminderProspect[]) => void = () => undefined;
    fakes.prospectsLean.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve;
    }));
    const slow = sweep();
    await sweep();
    release([]);
    await slow;
    expect(fakes.prospectFind).toHaveBeenCalledTimes(2);
  });
});
