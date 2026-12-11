// El tope diario de archivos por número (spec-48 M6, services/inboundMediaQuota.service.ts), real, sobre una BD falsa de
// este archivo que aplica los filtros que manda el servicio (Message y Conversation) y el envío de WhatsApp falso.
// Esperados desde el spec (M6 "APROBADO por WD", sus detalles y los bordes del Arquitecto):
// - 300 MB por número en una ventana MÓVIL de 24 h; el 52 y el 521 cuentan juntos; un archivo rechazado no suma;
// - el aviso al cliente sale como máximo una vez cada 24 h desde el último aviso, con el texto aprobado, y queda en su
//   chat; si Meta falla al mandarlo, no truena y el log no lleva el teléfono (§9, §22); sale desde el número del
//   negocio al que escribió el cliente (spec-49; sin él, `undefined`: el número de siempre);
// - un fallo de la BD sube (§9).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  GivenIncomingFileInput,
  MediaQuotaDb,
  QuotaClaimInput,
  QuotaConversationFilter,
  QuotaConversationUpdate,
  QuotaMatchInput,
  QuotaMessageDoc,
  QuotaMessagePipeline
} from './helpers/mediaQuotaTest.types.js';

const fake = vi.hoisted(() => {
  const db: MediaQuotaDb = { messages: [], conversations: [] };
  /** ¿El mensaje entra en la suma? (teléfono en la lista, dirección, más nuevo que el inicio y con peso). */
  const matchesQuota = (input: QuotaMatchInput) => {
    const { doc, match } = input;
    return match.waId.$in.includes(doc.waId) && doc.direction === match.direction &&
      doc.createdAt.getTime() > match.createdAt.$gt.getTime() && (doc.mediaBytes ?? 0) > match.mediaBytes.$gt;
  };
  /** ¿Se puede reclamar el aviso? (sin aviso, o el último es de antes del inicio de la ventana). */
  const claimable = (input: QuotaClaimInput) => {
    const noticeAt = input.doc.mediaQuotaNoticeAt ?? null;
    const before = input.filter.$or?.[1].mediaQuotaNoticeAt.$lte;
    return noticeAt === null || (before !== undefined && noticeAt.getTime() <= before.getTime());
  };
  return {
    db,
    messageAggregate: vi.fn((pipeline: QuotaMessagePipeline) => {
      const total = db.messages.filter((doc) => matchesQuota({ doc, match: pipeline[0].$match })).reduce((sum, doc) => sum + (doc.mediaBytes ?? 0), 0);
      return Promise.resolve(total > 0 ? [{ _id: null, total }] : []);
    }),
    messageCreate: vi.fn((doc: QuotaMessageDoc) => {
      db.messages.push({ ...doc, createdAt: new Date() });
      return Promise.resolve(doc);
    }),
    conversationUpdateOne: vi.fn((filter: QuotaConversationFilter, update: QuotaConversationUpdate) => {
      const doc = db.conversations.find((candidate) => candidate.waId === filter.waId && (!filter.$or || claimable({ doc: candidate, filter })));
      if (doc) Object.assign(doc, update.$set);
      return Promise.resolve({ acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 });
    }),
    sendText: vi.fn((_input: object) => Promise.resolve('wamid.AVISO-TOPE'))
  };
});
vi.mock('../models/Message.js', () => ({ Message: { aggregate: fake.messageAggregate, create: fake.messageCreate } }));
vi.mock('../models/Conversation.js', () => ({ Conversation: { updateOne: fake.conversationUpdateOne } }));
vi.mock('../services/whatsappMessage.service.js', () => ({ sendText: fake.sendText }));

import { notifyMediaQuotaReached, remainingInboundMediaBytes } from '../services/inboundMediaQuota.service.js';
import { loggedErrors } from './helpers/loggedLines.js';

const MB = 1024 * 1024;
const QUOTA_300_MB = 300 * MB;
const DAY_MS = 24 * 60 * 60 * 1000;
const WAID = '525512345678';
const WAID_521 = '5215512345678';
const NOW = new Date('2026-12-10T18:00:00.000Z');
/** Número del negocio al que escribió el cliente: el aviso sale desde ahí (spec-49, corrección del Arquitecto). */
const BUSINESS_PHONE_ID = 'test-business-phone-id';
const NOTICE_TEXT =
  'Hoy ya recibimos muchos archivos de tu parte y no pudimos guardar este 🙏. Si es importante, mándalo mañana o escríbenos aquí y un asesor te ayuda.';

/** Un archivo entrante guardado de ese número, hace `ageMs`, con su peso. */
function givenIncomingFile(input: GivenIncomingFileInput): void {
  fake.db.messages.push({ waId: input.waId, direction: 'incoming', createdAt: new Date(NOW.getTime() - input.ageMs), mediaBytes: input.mediaBytes });
}

/** Lo que le queda al número ahora. */
function remainingNow(): Promise<number> {
  return remainingInboundMediaBytes({ waId: WAID, now: new Date() });
}

beforeEach(() => {
  fake.db.messages.length = 0;
  fake.db.conversations.length = 0;
  fake.db.conversations.push({ waId: WAID, mediaQuotaNoticeAt: null });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const fn of [fake.messageAggregate, fake.messageCreate, fake.conversationUpdateOne, fake.sendText]) fn.mockClear();
});

describe('remainingInboundMediaBytes · 300 MB por número en las últimas 24 h', () => {
  it('sin archivos hoy → los 300 MB completos', async () => {
    expect(await remainingNow()).toBe(QUOTA_300_MB);
  });

  it('100 MB con el 52 y 50 MB con el 521 (el mismo número) → quedan 150 MB', async () => {
    givenIncomingFile({ waId: WAID, ageMs: 60_000, mediaBytes: 100 * MB });
    givenIncomingFile({ waId: WAID_521, ageMs: 60_000, mediaBytes: 50 * MB });
    expect(await remainingNow()).toBe(150 * MB);
  });

  it('ya pasó del tope (310 MB) → 0, nunca negativo', async () => {
    givenIncomingFile({ waId: WAID, ageMs: 60_000, mediaBytes: 310 * MB });
    expect(await remainingNow()).toBe(0);
  });

  it('ventana móvil: el de hace 23 h 59 min cuenta; el de hace 24 h y 1 s ya no', async () => {
    givenIncomingFile({ waId: WAID, ageMs: DAY_MS - 60_000, mediaBytes: 100 * MB });
    givenIncomingFile({ waId: WAID, ageMs: DAY_MS + 1000, mediaBytes: 200 * MB });
    expect(await remainingNow()).toBe(200 * MB);
  });

  it('un archivo rechazado por el tope (sin peso), lo saliente y otro número no suman', async () => {
    fake.db.messages.push({ waId: WAID, direction: 'incoming', createdAt: NOW, mediaRejected: 'DAILY_QUOTA' });
    fake.db.messages.push({ waId: WAID, direction: 'outgoing', createdAt: NOW, mediaBytes: 50 * MB });
    givenIncomingFile({ waId: '525598765432', ageMs: 60_000, mediaBytes: 300 * MB });
    expect(await remainingNow()).toBe(QUOTA_300_MB);
  });

  it('la BD falla → el error sube', async () => {
    fake.messageAggregate.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(remainingNow()).rejects.toThrow('Mongo caído');
  });
});

describe('notifyMediaQuotaReached · el aviso al cliente, una vez cada 24 h', () => {
  it('el primero → manda el texto aprobado, queda en su chat con su messageId y la fecha del aviso', async () => {
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID });
    expect(fake.sendText.mock.calls).toStrictEqual([[{ to: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID, text: NOTICE_TEXT }]]);
    expect(fake.db.messages).toMatchObject([{ waId: WAID, direction: 'outgoing', text: NOTICE_TEXT, messageId: 'wamid.AVISO-TOPE' }]);
    expect(fake.db.conversations[0]?.mediaQuotaNoticeAt).toStrictEqual(NOW);
  });

  it('sin número del negocio (undefined) → el aviso sale sin él (el número de siempre)', async () => {
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: undefined });
    expect(fake.sendText.mock.calls).toStrictEqual([[{ to: WAID, senderPhoneNumberId: undefined, text: NOTICE_TEXT }]]);
  });

  it('otro archivo rechazado 23 h después → no se vuelve a avisar', async () => {
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID });
    vi.setSystemTime(new Date(NOW.getTime() + DAY_MS - 60 * 60 * 1000));
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID });
    expect(fake.sendText).toHaveBeenCalledTimes(1);
  });

  it('24 h y 1 s después del último aviso → se avisa otra vez', async () => {
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID });
    vi.setSystemTime(new Date(NOW.getTime() + DAY_MS + 1000));
    await notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID });
    expect(fake.sendText).toHaveBeenCalledTimes(2);
  });

  it('Meta falla al mandar → no truena, no queda en el chat y el log de error no lleva el teléfono', async () => {
    fake.sendText.mockRejectedValueOnce(new Error(`Meta rechazó el envío a ${WAID}`));
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    await expect(notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID })).resolves.toBeUndefined();
    expect(fake.db.messages).toStrictEqual([]);
    expect(loggedErrors()).toStrictEqual([expect.objectContaining({ level: 'error' })]);
    expect(JSON.stringify(loggedErrors())).not.toMatch(/5512345678/);
  });

  it('la BD falla al reclamar el aviso → el error sube y no se manda nada', async () => {
    fake.conversationUpdateOne.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(notifyMediaQuotaReached({ waId: WAID, senderPhoneNumberId: BUSINESS_PHONE_ID })).rejects.toThrow('Mongo caído');
    expect(fake.sendText).not.toHaveBeenCalled();
  });
});
