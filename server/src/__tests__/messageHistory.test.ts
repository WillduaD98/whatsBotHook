// Línea base de spec-23 paso 1 (el reporte de "no te entendí" lee el historial): cómo se guardan hoy los mensajes
// entrantes y salientes (services/context.service.ts) y la forma del modelo Message. Fijado como está hoy: cada mensaje
// es un documento con su waId normalizado (52 + 10), `direction` incoming/outgoing, `type` (text por defecto) y `text`;
// las fechas las pone Mongoose (`timestamps`); el saliente lleva status "sent" y un messageId propio si Meta no dio uno.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  create: vi.fn((doc: object) => Promise.resolve(doc)),
  updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({}))
}));
vi.mock('../models/Message.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../models/Message.js')>();
  return { Message: Object.assign(Object.create(real.Message), { create: fakes.create, schema: real.Message.schema }) };
});
vi.mock('../models/Conversation.js', () => ({ Conversation: { updateOne: fakes.updateOne } }));

import { Message } from '../models/Message.js';
import { saveIncomingMessage, saveOutgoingMessage } from '../services/context.service.js';

const NOW = new Date('2026-12-08T18:00:00.000Z');

beforeEach(() => {
  fakes.create.mockClear();
  fakes.updateOne.mockClear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('historial · cómo se guarda cada mensaje', () => {
  it('entrante de texto → incoming, waId normalizado, type text, su texto y su messageId; sube la conversación', async () => {
    await saveIncomingMessage({ waId: '5215512345678', messageId: ' wamid.IN ', text: 'hola' });
    expect(fakes.create.mock.calls).toStrictEqual([[{
      waId: '525512345678', direction: 'incoming', text: 'hola', type: 'text', mediaUrl: undefined, mimeType: undefined, caption: undefined, messageId: 'wamid.IN'
    }]]);
    expect(fakes.updateOne).toHaveBeenCalledWith({ waId: '525512345678' }, { $set: { lastMessageAt: NOW } });
  });

  it('saliente (p. ej. "no te entendí") → outgoing, status sent, type text y el texto tal cual', async () => {
    const text = 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇';
    await saveOutgoingMessage({ waId: '525512345678', text, messageId: 'wamid.OUT' });
    expect(fakes.create.mock.calls).toStrictEqual([[{
      waId: '525512345678', direction: 'outgoing', status: 'sent', messageId: 'wamid.OUT', type: 'text',
      mediaUrl: undefined, mimeType: undefined, caption: undefined, metadata: null, text
    }]]);
  });

  it('saliente sin id de Meta → un messageId propio "out-…"', async () => {
    await saveOutgoingMessage({ waId: '525512345678', text: 'x' });
    expect(String(Reflect.get(fakes.create.mock.calls[0]?.[0] ?? {}, 'messageId')).startsWith('out-')).toBe(true);
  });
});

describe('Message · el modelo', () => {
  const { schema } = Message;

  it('fechas de Mongoose (createdAt / updatedAt), direction incoming|outgoing y type text por defecto', () => {
    expect(schema.get('timestamps')).toBe(true);
    expect(schema.path('direction').options.enum).toStrictEqual(['incoming', 'outgoing']);
    expect(schema.path('type').options.default).toBe('text');
  });
});
