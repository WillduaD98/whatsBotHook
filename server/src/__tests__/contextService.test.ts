// Línea base de spec-34 B2 (WD: "B, corregirlos"): lo que escribe HOY en Mongo services/context.service.ts, que NO debe
// cambiar al pasar sus funciones a `*Input`. Lo entrante y el saliente básico ya están en messageHistory.test.ts; aquí:
// - upsertConversation: busca por waId normalizado, crea con SUSCRITO si no existe y marca la última actividad del
//   cliente (abre su ventana de 24 h); devuelve el documento nuevo;
// - saveOutgoingMessage con archivo, tipo y metadata (plantilla), y que sube la conversación;
// - updateConversationState: `$set` parcial por waId normalizado; devuelve el documento nuevo;
// - updateMessageStatusByWamid: el estado de un saliente solo avanza (sent → delivered → read); failed no pisa read.
//   spec-40 ("Decisiones con el inventario de Tests" 1 y decisión 5): una sola escritura condicional (sobre la BD falsa
//   helpers/messageStatusStore.ts); failed guarda su error de Meta; un delivered o read posterior pisa failed y borra
//   el error. Los esperados de la matriz (en qué estado queda) no cambian.
// getRecentMessages no se fija: se borró por código muerto (spec-34). Frontera aislada: los modelos Message y
// Conversation. Con `*Input` (spec-34) solo cambió la forma de llamar en cada caso; ningún esperado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = await vi.hoisted(async () => import('./helpers/messageStatusStore.js'));
const fakes = vi.hoisted(() => ({
  create: vi.fn((doc: object) => Promise.resolve(doc)),
  updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({})),
  findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => Promise.resolve({ waId: '525512345678' }))
}));
vi.mock('../models/Message.js', () => ({ Message: { create: fakes.create, updateOne: store.messageStatusUpdateOne } }));
vi.mock('../models/Conversation.js', () => ({ Conversation: { updateOne: fakes.updateOne, findOneAndUpdate: fakes.findOneAndUpdate } }));

import { saveOutgoingMessage, updateConversationState, updateMessageStatusByWamid, upsertConversation } from '../services/context.service.js';
import { givenOutgoing, storedOutgoing } from './helpers/messageStatusStore.js';

const NOW = new Date('2026-12-09T18:00:00.000Z');

beforeEach(() => {
  for (const fake of Object.values(fakes)) fake.mockClear();
  store.resetMessageStatusStore();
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
      { returnDocument: 'after', upsert: true }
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

  // spec-40 (decisiones 3 y 4): un recordatorio de la Cartera lleva su crédito; uno que Meta rechazó queda "failed" con
  // el error de Meta.
  it('de la Cartera y rechazado por Meta → status failed, su error y su numeroCredito', async () => {
    const deliveryError = { code: 131026, title: 'Message undeliverable', details: null };
    await saveOutgoingMessage({ waId: '525512345678', text: 'recordatorio', type: 'template', numeroCredito: '000123', deliveryError });
    expect(fakes.create.mock.calls[0]?.[0]).toMatchObject({ status: 'failed', deliveryError, numeroCredito: '000123' });
  });

  it('sin crédito ni error (el chat) → status sent, sin esas llaves', async () => {
    await saveOutgoingMessage({ waId: '525512345678', text: 'hola' });
    const [[doc]] = fakes.create.mock.calls;
    expect([Reflect.get(doc ?? {}, 'status'), 'numeroCredito' in (doc ?? {}), 'deliveryError' in (doc ?? {})]).toStrictEqual(['sent', false, false]);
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
    expect(fakes.findOneAndUpdate.mock.calls).toStrictEqual([[{ waId: '525512345678' }, { $set: patch }, { returnDocument: 'after' }]]);
    expect(result).toStrictEqual({ waId: '525512345678' });
  });
});

const FAILED_ERROR = { code: 131026, title: 'Message undeliverable', details: 'Receiver is incapable of receiving this message' };

describe('updateMessageStatusByWamid · el estado solo avanza', () => {
  it.each([
    { label: 'sin id', wamid: '', status: 'sent' },
    { label: 'estado desconocido', wamid: 'wamid.OUT', status: 'deleted' }
  ])('$label → no escribe', async ({ wamid, status }) => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'sent' });
    await updateMessageStatusByWamid({ wamid, status, error: null });
    expect([store.messageStatusUpdateOne.mock.calls, storedOutgoing({ messageId: 'wamid.OUT' })?.status]).toStrictEqual([[], 'sent']);
  });

  it('no existe → no cambia nada', async () => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'sent' });
    await updateMessageStatusByWamid({ wamid: 'wamid.NADA', status: 'read', error: null });
    expect(storedOutgoing({ messageId: 'wamid.OUT' })).toStrictEqual({ messageId: 'wamid.OUT', status: 'sent', deliveryError: null });
  });

  it.each([
    { current: 'sent', incoming: 'delivered', expected: 'delivered' },
    { current: 'delivered', incoming: 'read', expected: 'read' },
    { current: 'sent', incoming: 'read', expected: 'read' },
    { current: 'failed', incoming: 'delivered', expected: 'delivered' },
    { current: 'read', incoming: 'delivered', expected: 'read' },
    { current: 'delivered', incoming: 'sent', expected: 'delivered' },
    { current: 'delivered', incoming: 'delivered', expected: 'delivered' },
    { current: 'delivered', incoming: 'failed', expected: 'failed' },
    { current: 'read', incoming: 'failed', expected: 'read' },
    { current: null, incoming: 'delivered', expected: 'delivered' }
  ] as const)('guardado $current, llega $incoming → queda $expected', async ({ current, incoming, expected }) => {
    givenOutgoing({ messageId: 'wamid.OUT', status: current });
    await updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: incoming, error: null });
    expect(storedOutgoing({ messageId: 'wamid.OUT' })?.status).toBe(expected);
  });

  it('failed después de delivered → failed con su error de Meta', async () => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'delivered' });
    await updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: 'failed', error: FAILED_ERROR });
    expect(storedOutgoing({ messageId: 'wamid.OUT' })).toStrictEqual({ messageId: 'wamid.OUT', status: 'failed', deliveryError: FAILED_ERROR });
  });

  it('failed después de read → no cambia ni guarda el error', async () => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'read' });
    await updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: 'failed', error: FAILED_ERROR });
    expect(storedOutgoing({ messageId: 'wamid.OUT' })).toStrictEqual({ messageId: 'wamid.OUT', status: 'read', deliveryError: null });
  });

  it.each(['delivered', 'read'] as const)('%s después de failed → lo pisa y borra el error', async (incoming) => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'failed', deliveryError: FAILED_ERROR });
    await updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: incoming, error: null });
    expect(storedOutgoing({ messageId: 'wamid.OUT' })).toStrictEqual({ messageId: 'wamid.OUT', status: incoming, deliveryError: null });
  });

  it('read y delivered a la vez (llegan en desorden) → queda read', async () => {
    givenOutgoing({ messageId: 'wamid.OUT', status: 'sent' });
    await Promise.all([
      updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: 'read', error: null }),
      updateMessageStatusByWamid({ wamid: 'wamid.OUT', status: 'delivered', error: null })
    ]);
    expect(storedOutgoing({ messageId: 'wamid.OUT' })?.status).toBe('read');
  });
});
