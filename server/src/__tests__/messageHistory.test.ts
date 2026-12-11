// Línea base de spec-23 paso 1 (el reporte de "no te entendí" lee el historial): cómo se guardan hoy los mensajes
// entrantes y salientes (services/context.service.ts) y la forma del modelo Message. Fijado como está hoy: cada mensaje
// es un documento con su waId normalizado (52 + 10), `direction` incoming/outgoing, `type` (text por defecto) y `text`;
// las fechas las pone Mongoose (`timestamps`); el saliente lleva status "sent" y un messageId propio si Meta no dio uno.
// spec-39 (cambio declarado, decisión 5): los campos de media vacíos ya no viajan como `undefined`; en Mongo queda lo
// mismo (Mongoose nunca escribía esas llaves).
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  create: vi.fn((doc: object) => Promise.resolve(doc)),
  updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({})),
  // spec-25: la lectura `before` (solo existía para el log) y la escritura del cambio de estado.
  beforeSelect: vi.fn((_fields: string) => Promise.resolve({ stage: 'start', lastIntent: '' })),
  findOne: vi.fn((_filter: object) => ({ select: fakes.beforeSelect })),
  findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => Promise.resolve({ stage: 'ASESOR', lastIntent: 'ATENCION' }))
}));
vi.mock('../models/Message.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../models/Message.js')>();
  return { Message: Object.assign(Object.create(real.Message), { create: fakes.create, schema: real.Message.schema }) };
});
vi.mock('../models/Conversation.js', () => ({
  Conversation: { updateOne: fakes.updateOne, findOne: fakes.findOne, findOneAndUpdate: fakes.findOneAndUpdate }
}));

import { Message } from '../models/Message.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import { saveIncomingMessage, saveOutgoingMessage, updateConversationState } from '../services/context.service.js';

const NOW = new Date('2026-12-08T18:00:00.000Z');
let logSpy: MockInstance;

beforeEach(() => {
  for (const fake of [fakes.create, fakes.updateOne, fakes.findOne, fakes.beforeSelect, fakes.findOneAndUpdate]) fake.mockClear();
  logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('historial · cómo se guarda cada mensaje', () => {
  it('entrante de texto → incoming, waId normalizado, type text, su texto y su messageId; sube la conversación', async () => {
    // spec-28: la entrada es el registro que arma buildIncomingMessageRecord, que siempre trae `type`.
    await saveIncomingMessage({ waId: '5215512345678', messageId: ' wamid.IN ', text: 'hola', type: 'text' });
    expect(fakes.create.mock.calls).toStrictEqual([[{
      waId: '525512345678', direction: 'incoming', text: 'hola', type: 'text', messageId: 'wamid.IN'
    }]]);
    expect(fakes.updateOne).toHaveBeenCalledWith({ waId: '525512345678' }, { $set: { lastMessageAt: NOW } });
  });

  // spec-28 (WD 2026-12-09 + aclaración del Arquitecto): la ubicación queda con su texto y sus coordenadas, sin archivo.
  it('entrante de ubicación → type location, "📍 Ubicación compartida" y sus coordenadas en location', async () => {
    const location = { lat: 21.125, lng: -101.686 };
    await saveIncomingMessage({ waId: '525512345678', messageId: 'wamid.LOC', text: '📍 Ubicación compartida', type: 'location', location });
    expect(fakes.create.mock.calls).toStrictEqual([[{
      waId: '525512345678', direction: 'incoming', text: '📍 Ubicación compartida', type: 'location',
      messageId: 'wamid.LOC', location: { lat: 21.125, lng: -101.686 }
    }]]);
  });

  it('saliente (p. ej. "no te entendí") → outgoing, status sent, type text y el texto tal cual', async () => {
    const text = 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇';
    await saveOutgoingMessage({ waId: '525512345678', text, messageId: 'wamid.OUT' });
    expect(fakes.create.mock.calls).toStrictEqual([[{
      waId: '525512345678', direction: 'outgoing', status: 'sent', messageId: 'wamid.OUT', type: 'text',
      metadata: null, text
    }]]);
  });

  it('saliente sin id de Meta → un messageId propio "out-…"', async () => {
    await saveOutgoingMessage({ waId: '525512345678', text: 'x' });
    expect(String(Reflect.get(fakes.create.mock.calls[0]?.[0] ?? {}, 'messageId')).startsWith('out-')).toBe(true);
  });
});

// spec-39 (decisión 6; WD 2026-12-10: "1.- no"): un tipo de Meta que el historial no guarda no se guarda, igual que
// antes; ahora se loguea con su causa real (su tipo y el messageId, sin teléfono ni texto) y no toca la conversación.
// Sin `type`, el mensaje es de texto, como siempre.
describe('historial · un tipo que no se guarda (spec-39)', () => {
  it('reacción → no se guarda ni sube la conversación; info con su tipo y su messageId, sin teléfono ni texto; null', async () => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const saved = await saveIncomingMessage({ waId: '5215512345678', messageId: ' wamid.R ', text: '👍 Daniel', type: 'reaction' });
    expect([saved, fakes.create.mock.calls, fakes.updateOne.mock.calls]).toStrictEqual([null, [], []]);
    const lines = loggedInfoLines();
    expect(lines.map(({ message, type, messageId }) => ({ message, type, messageId }))).toStrictEqual([
      { message: 'Mensaje entrante de un tipo que el historial no guarda', type: 'reaction', messageId: 'wamid.R' }
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/5512345678|Daniel/);
  });

  it('sin type → se guarda como texto', async () => {
    await saveIncomingMessage({ waId: '525512345678', messageId: 'wamid.T', text: 'hola', type: '' });
    expect(fakes.create.mock.calls).toStrictEqual([[{ waId: '525512345678', direction: 'incoming', text: 'hola', type: 'text', messageId: 'wamid.T' }]]);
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

// spec-25 punto 5: el cambio de estado escribe el parche y devuelve la conversación actualizada; ya no lee antes la
// conversación (`before`, que solo existía para un log con el waId) ni imprime nada.
describe('updateConversationState · el cambio de estado', () => {
  it('escribe el parche con el waId normalizado y devuelve la conversación actualizada', async () => {
    const updated = await updateConversationState({ waId: '5215512345678', patch: { stage: 'ASESOR', lastIntent: 'ATENCION' } });
    expect(fakes.findOneAndUpdate).toHaveBeenCalledWith({ waId: '525512345678' }, { $set: { stage: 'ASESOR', lastIntent: 'ATENCION' } }, { returnDocument: 'after' });
    expect(updated).toStrictEqual({ stage: 'ASESOR', lastIntent: 'ATENCION' });
  });

  it('una sola escritura: sin la lectura `before` y sin console.log', async () => {
    await updateConversationState({ waId: '525512345678', patch: { stage: 'start' } });
    expect(fakes.findOne).not.toHaveBeenCalled();
    expect(fakes.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
  });
});
