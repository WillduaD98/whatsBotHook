// Línea base de spec-34 B2 (WD: "B, corregirlos"): lo que escribe HOY en Mongo services/context.service.ts, que NO debe
// cambiar al pasar sus funciones a `*Input`. Lo entrante y el saliente básico ya están en messageHistory.test.ts; aquí:
// - upsertConversation: busca por waId normalizado, crea con SUSCRITO si no existe y marca la última actividad del
//   cliente (abre su ventana de 24 h); devuelve el documento nuevo;
// - saveOutgoingMessage con archivo, tipo y metadata (plantilla), y que sube la conversación;
// - updateConversationState: `$set` parcial por waId normalizado; devuelve el documento nuevo;
// - updateMessageStatusByWamid: el estado de un saliente solo avanza (sent → delivered → read); failed no pisa read.
// getRecentMessages no se fija: se borró por código muerto (spec-34). Frontera aislada: los modelos Message y
// Conversation. Con `*Input` (spec-34) solo cambió la forma de llamar en cada caso; ningún esperado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  create: vi.fn((doc: object) => Promise.resolve(doc)),
  messageFindOne: vi.fn(),
  updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({})),
  findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => Promise.resolve({ waId: '525512345678' }))
}));
vi.mock('../models/Message.js', () => ({ Message: { create: fakes.create, findOne: fakes.messageFindOne } }));
vi.mock('../models/Conversation.js', () => ({ Conversation: { updateOne: fakes.updateOne, findOneAndUpdate: fakes.findOneAndUpdate } }));

import { saveOutgoingMessage, updateConversationState, updateMessageStatusByWamid, upsertConversation } from '../services/context.service.js';
import type { StoredStatusInput } from './helpers/contextServiceTest.types.js';

const NOW = new Date('2026-12-09T18:00:00.000Z');

/** Un saliente guardado con ese estado; `save` registra el estado con el que se guardó. */
function storedWithStatus(input: StoredStatusInput) {
  const message = { messageId: 'wamid.OUT', status: input.status, save: vi.fn(() => Promise.resolve()) };
  fakes.messageFindOne.mockResolvedValue(message);
  return message;
}

beforeEach(() => {
  for (const fake of Object.values(fakes)) fake.mockClear();
  fakes.messageFindOne.mockReset();
  fakes.messageFindOne.mockResolvedValue(null);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('upsertConversation', () => {
  it('por waId normalizado; si no existe se crea SUSCRITO; marca la última actividad del cliente; devuelve el nuevo', async () => {
    const result = await upsertConversation({ waId: '5215512345678' });
    expect(fakes.findOneAndUpdate.mock.calls).toStrictEqual([[
      { waId: '525512345678' },
      { $setOnInsert: { waId: '525512345678', subscriptionStatus: 'SUSCRITO' }, $set: { lastUserInteractionAt: NOW } },
      { new: true, upsert: true }
    ]]);
    expect(result).toStrictEqual({ waId: '525512345678' });
  });
});

describe('saveOutgoingMessage', () => {
  it('con archivo, tipo, pie y plantilla → todo tal cual, waId normalizado, id de Meta recortado; sube la conversación', async () => {
    const saved = await saveOutgoingMessage({
      waId: '5215512345678',
      text: '[Plantilla] recordatorio_de_pago1',
      messageId: ' wamid.TPL ',
      type: 'image',
      mediaUrl: '/uploads/ejemplo.jpg',
      mimeType: 'image/jpeg',
      caption: 'Así se ve',
      metadata: { template: 'recordatorio_de_pago1' }
    });
    const expected = {
      waId: '525512345678', direction: 'outgoing', status: 'sent', messageId: 'wamid.TPL', type: 'image', mediaUrl: '/uploads/ejemplo.jpg',
      mimeType: 'image/jpeg', caption: 'Así se ve', metadata: { template: 'recordatorio_de_pago1' }, text: '[Plantilla] recordatorio_de_pago1'
    };
    expect(fakes.create.mock.calls).toStrictEqual([[expected]]);
    expect(fakes.updateOne.mock.calls).toStrictEqual([[{ waId: '525512345678' }, { $set: { lastMessageAt: NOW } }]]);
    expect(saved).toStrictEqual(expected);
  });

  it('id de Meta en blanco → uno propio "out-<ms>-<6 letras o dígitos>"', async () => {
    await saveOutgoingMessage({ waId: '525512345678', text: 'x', messageId: '   ' });
    expect(Reflect.get(fakes.create.mock.calls[0]?.[0] ?? {}, 'messageId')).toMatch(/^out-1796839200000-[a-z0-9]{1,6}$/);
  });
});

describe('updateConversationState', () => {
  it('$set parcial por waId normalizado; devuelve el documento nuevo', async () => {
    const patch = { stage: 'ASESOR', lastIntent: 'ATENCION', slots: { numeroCredito: '000123' }, clienteVerificado: true };
    const result = await updateConversationState({ waId: '5215512345678', patch });
    expect(fakes.findOneAndUpdate.mock.calls).toStrictEqual([[{ waId: '525512345678' }, { $set: patch }, { new: true }]]);
    expect(result).toStrictEqual({ waId: '525512345678' });
  });
});

describe('updateMessageStatusByWamid · el estado solo avanza', () => {
  it.each([
    ['sin id', '', 'sent'],
    ['estado desconocido', 'wamid.OUT', 'deleted']
  ])('%s → null sin buscar', async (_label, messageId, status) => {
    expect(await updateMessageStatusByWamid({ wamid: messageId, status })).toBeNull();
    expect(fakes.messageFindOne).not.toHaveBeenCalled();
  });

  it('no existe → null', async () => {
    expect(await updateMessageStatusByWamid({ wamid: 'wamid.NADA', status: 'read' })).toBeNull();
    expect(fakes.messageFindOne).toHaveBeenCalledWith({ messageId: 'wamid.NADA' });
  });

  it.each([
    ['sent', 'delivered', 'delivered', 1],
    ['delivered', 'read', 'read', 1],
    ['sent', 'read', 'read', 1],
    ['failed', 'delivered', 'delivered', 1],
    ['read', 'delivered', 'read', 0],
    ['delivered', 'sent', 'delivered', 0],
    ['delivered', 'delivered', 'delivered', 0],
    ['delivered', 'failed', 'failed', 1],
    ['read', 'failed', 'read', 0]
  ])('guardado %s, llega %s → queda %s (%i guardado)', async (current, incoming, expected, saves) => {
    const message = storedWithStatus({ status: current });
    const result = await updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: incoming });
    expect([message.status, message.save.mock.calls.length, result]).toStrictEqual([expected, saves, message]);
  });
});
