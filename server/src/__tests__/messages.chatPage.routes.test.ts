// El chat del panel por páginas (spec-49 M7, como WhatsApp), por HTTP con el router y requireAuth reales sobre la BD
// falsa del chat (helpers/chatMessageStore.ts, con la semántica de Mongo del filtro y el orden). Esperados literales del
// spec y de las decisiones del Arquitecto (Q3):
// - sin `before`, los 50 más recientes (CHAT_PAGE_SIZE), del más viejo al más nuevo, y `hasMore` si quedan anteriores;
// - con `before=<id>`, los anteriores a ese mensaje, sin repetir ni saltar, aunque varios tengan la misma fecha
//   (desempate por id);
// - `limit` de 1 a 100 (tope del servidor); otra llave, un id mal formado o un `limit` fuera de rango → 400
//   DATOS_INVALIDOS "Revisa los datos e intenta de nuevo." sin leer la base;
// - un `before` que no existe o es de otro chat → `{ messages: [], hasMore: false }`, sin revelar nada.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { chatFind, chatFindOne, givenChatMessages } from './helpers/chatMessageStore.js';
import type { FakeChatMessage } from './helpers/clienteModule.types.js';
import { PANEL_WAID } from './helpers/messagesRoutesFixtures.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';
import type {
  ChatCursorInput,
  ChatMessageAtInput,
  ChatMessageIdInput,
  ChatMessagesRangeInput,
  ChatPageQueryInput,
  ExpectedChatPageInput
} from './helpers/panelRoutes.types.js';

const OTHER_WAID = '5215598765432';
const FIRST_AT = Date.parse('2026-12-01T10:00:00.000Z');
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };

/** El id del mensaje número `index` de ese chat (los del otro chat llevan otro prefijo): crece con el número. */
function chatMessageId(input: ChatMessageIdInput): Types.ObjectId {
  const prefix = input.waId === PANEL_WAID ? 'a' : 'b';
  return new Types.ObjectId(`${prefix}${input.index.toString(16).padStart(23, '0')}`);
}

/** Fecha del mensaje número `index`: uno por segundo desde FIRST_AT, o todos en FIRST_AT. */
function createdAtOf(input: ChatMessageAtInput): Date {
  return new Date(FIRST_AT + (input.sameInstant ? 0 : input.index * 1000));
}

/** Guarda los mensajes `from`..`to` del chat, con texto "m<n>". */
function givenChat(input: ChatMessagesRangeInput): void {
  const messages: FakeChatMessage[] = [];
  for (let index = input.from; index <= input.to; index += 1) {
    const createdAt = createdAtOf({ index, sameInstant: input.sameInstant });
    messages.push({ _id: chatMessageId({ index, waId: input.waId }), waId: input.waId, direction: 'incoming', type: 'text', text: `m${index}`, createdAt });
  }
  // Guardados en desorden: el orden lo pone la consulta, no la inserción.
  givenChatMessages({ messages: messages.reverse() });
}

/** La página que debe llegar al panel: los mensajes `from`..`to` como MessageDto (spec-08), del más viejo al más nuevo. */
function expectedPage(input: ExpectedChatPageInput) {
  const messages = [];
  for (let index = input.from; index <= input.to; index += 1) {
    messages.push({
      id: chatMessageId({ index, waId: PANEL_WAID }).toHexString(), waId: PANEL_WAID, direction: 'incoming', text: `m${index}`, type: 'text',
      location: null, deliveryError: null, createdAt: createdAtOf({ index, sameInstant: input.sameInstant }).toISOString()
    });
  }
  return { messages, hasMore: input.hasMore };
}

/** GET de una página del chat del panel con esa consulta; el status y el body. */
async function chatPage(input: ChatPageQueryInput) {
  const result = await panelRequest({ method: 'GET', path: `/messages/${PANEL_WAID}${input.query}` });
  const body: unknown = JSON.parse(result.text);
  return { status: result.status, body };
}

/** El id del mensaje número `index` del chat del panel, como lo manda el panel en `before`. */
function cursor(input: ChatCursorInput): string {
  return chatMessageId({ index: input.index, waId: PANEL_WAID }).toHexString();
}

describe('GET /api/messages/:waId · la primera página (como WhatsApp)', () => {
  it('120 mensajes → los últimos 50 (m71…m120), del más viejo al más nuevo, y hasMore', async () => {
    givenChat({ from: 1, to: 120, waId: PANEL_WAID });
    expect(await chatPage({ query: '' })).toStrictEqual({ status: 200, body: expectedPage({ from: 71, to: 120, hasMore: true }) });
  });

  it('exactamente 50 → los 50 y hasMore false; 51 → los últimos 50 y hasMore true', async () => {
    givenChat({ from: 1, to: 50, waId: PANEL_WAID });
    expect(await chatPage({ query: '' })).toStrictEqual({ status: 200, body: expectedPage({ from: 1, to: 50, hasMore: false }) });
    givenChat({ from: 51, to: 51, waId: PANEL_WAID });
    expect(await chatPage({ query: '' })).toStrictEqual({ status: 200, body: expectedPage({ from: 2, to: 51, hasMore: true }) });
  });

  it('chat sin mensajes → { messages: [], hasMore: false }', async () => {
    expect(await chatPage({ query: '' })).toStrictEqual({ status: 200, body: { messages: [], hasMore: false } });
  });

  it('los mensajes de otro chat no salen', async () => {
    givenChat({ from: 1, to: 3, waId: PANEL_WAID });
    givenChat({ from: 4, to: 9, waId: OTHER_WAID });
    expect(await chatPage({ query: '' })).toStrictEqual({ status: 200, body: expectedPage({ from: 1, to: 3, hasMore: false }) });
  });
});

describe('GET /api/messages/:waId?before=<id> · los anteriores, sin repetir ni saltar', () => {
  it('120 mensajes, subiendo con el más viejo de cada página: m21…m70 (hasMore), luego m1…m20 (sin más)', async () => {
    givenChat({ from: 1, to: 120, waId: PANEL_WAID });
    expect(await chatPage({ query: `?before=${cursor({ index: 71 })}` })).toStrictEqual({ status: 200, body: expectedPage({ from: 21, to: 70, hasMore: true }) });
    expect(await chatPage({ query: `?before=${cursor({ index: 21 })}` })).toStrictEqual({ status: 200, body: expectedPage({ from: 1, to: 20, hasMore: false }) });
  });

  it('7 mensajes con la MISMA fecha, de 3 en 3: m5…m7, m2…m4, m1 (el id desempata)', async () => {
    givenChat({ from: 1, to: 7, waId: PANEL_WAID, sameInstant: true });
    expect(await chatPage({ query: '?limit=3' })).toStrictEqual({ status: 200, body: expectedPage({ from: 5, to: 7, hasMore: true, sameInstant: true }) });
    expect(await chatPage({ query: `?limit=3&before=${cursor({ index: 5 })}` })).toStrictEqual({
      status: 200, body: expectedPage({ from: 2, to: 4, hasMore: true, sameInstant: true })
    });
    expect(await chatPage({ query: `?limit=3&before=${cursor({ index: 2 })}` })).toStrictEqual({
      status: 200, body: expectedPage({ from: 1, to: 1, hasMore: false, sameInstant: true })
    });
  });

  it('before del mensaje más viejo → página vacía, hasMore false', async () => {
    givenChat({ from: 1, to: 5, waId: PANEL_WAID });
    expect(await chatPage({ query: `?before=${cursor({ index: 1 })}` })).toStrictEqual({ status: 200, body: { messages: [], hasMore: false } });
  });

  it.each([
    ['de otro chat', () => chatMessageId({ index: 6, waId: OTHER_WAID }).toHexString()],
    ['que no existe', () => cursor({ index: 999 })]
  ])('before %s → { messages: [], hasMore: false }, sin mensajes de ningún chat', async (_label, beforeId) => {
    givenChat({ from: 1, to: 5, waId: PANEL_WAID });
    givenChat({ from: 6, to: 9, waId: OTHER_WAID });
    expect(await chatPage({ query: `?before=${beforeId()}` })).toStrictEqual({ status: 200, body: { messages: [], hasMore: false } });
  });
});

describe('GET /api/messages/:waId · limit (tope del servidor) y consulta inválida', () => {
  it('limit=100 (el tope) → hasta 100; limit=1 → solo el último', async () => {
    givenChat({ from: 1, to: 120, waId: PANEL_WAID });
    expect(await chatPage({ query: '?limit=100' })).toStrictEqual({ status: 200, body: expectedPage({ from: 21, to: 120, hasMore: true }) });
    expect(await chatPage({ query: '?limit=1' })).toStrictEqual({ status: 200, body: expectedPage({ from: 120, to: 120, hasMore: true }) });
  });

  it.each([
    ['limit=101 (pasa el tope)', '?limit=101'],
    ['limit=0', '?limit=0'],
    ['limit=-5', '?limit=-5'],
    ['limit=2.5', '?limit=2.5'],
    ['limit=abc', '?limit=abc'],
    ['before mal formado', '?before=no-es-un-id'],
    ['before vacío', '?before='],
    ['otra llave', '?after=64b7f0c2a1b2c3d4e5f60901'],
    ['before repetido', `?before=${cursor({ index: 1 })}&before=${cursor({ index: 2 })}`]
  ])('%s → 400 DATOS_INVALIDOS sin leer la base', async (_label, query) => {
    givenChat({ from: 1, to: 3, waId: PANEL_WAID });
    expect(await chatPage({ query })).toStrictEqual({ status: 400, body: INVALID_DATA });
    expect([chatFind.mock.calls, chatFindOne.mock.calls]).toStrictEqual([[], []]);
  });
});
