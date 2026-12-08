// La solicitud de atención en la tarjeta (mappers/attentionCardDto.mapper.ts), sin BD. Esperados desde spec-14:
// - "A4: alcance final aprobado" punto 7: conversationId, nombre, motivo, cuánto lleva esperando y su estado
//   (Escribiendo… / En espera / Sin contestar).
// - A6b y "A6b, precisiones": pendientes = entrantes con fecha estrictamente mayor (`>`) que
//   max(asesorSince, lastPanelReplyAt); la cola vieja sin `attention` cuenta desde su último saliente ("Inventario A6",
//   opción a).
// - "A6b: forma exacta": `pending: { count, oldestAt } | null` (null con 0 pendientes); la columna, primero las que
//   tienen pendientes por `oldestAt` ascendente y luego las demás en su orden (sort estable).
// - "A6c, forma exacta": el tablero trae `pending.last: { type, text }` (el más nuevo); la ficha, `pending.messages`
//   (`{ type, text, at }`, del más viejo al más nuevo). `text` = el texto, o el caption, o null; sin etiquetas.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  pendingMessageOf,
  pendingReference,
  sortAttentionConversations,
  toAttentionCardDto,
  toAttentionPendingDto,
  toPendingByWaId
} from '../mappers/attentionCardDto.mapper.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const ID = '64b7f0c2a1b2c3d4e5f66001';
const LAST = new Date('2026-12-08T10:00:00.000Z');
const SINCE = new Date('2026-12-08T09:00:00.000Z');
const REPLY = new Date('2026-12-08T11:00:00.000Z');
const BASE = { _id: new Types.ObjectId(ID), waId: '525512345678', lastUserInteractionAt: LAST };
const REQUEST = { name: 'Ana', reason: 'mi depósito', reasonMessages: 1, asesorSince: SINCE };

/** Tres pendientes: un texto, una foto con caption y un audio (sin texto). */
const PENDING = {
  count: 3,
  oldestAt: new Date('2026-12-08T09:30:00.000Z'),
  messages: [
    { type: 'text', text: 'ya les mandé el comprobante', at: new Date('2026-12-08T09:30:00.000Z') },
    { type: 'image', text: 'este es', at: new Date('2026-12-08T09:31:00.000Z') },
    { type: 'audio', text: null, at: new Date('2026-12-08T09:40:00.000Z') }
  ]
};
const PENDING_SUMMARY = { count: 3, oldestAt: '2026-12-08T09:30:00.000Z', last: { type: 'audio', text: null } };

describe('toAttentionCardDto · la solicitud en la tarjeta', () => {
  it.each([
    ['escribiendo', { status: 'WRITING' as const, unansweredAt: null }, 'WRITING'],
    ['en espera', { status: 'QUEUED' as const, unansweredAt: null }, 'QUEUED'],
    ['sin contestar (aunque siga escribiendo)', { status: 'WRITING' as const, unansweredAt: NOW }, 'UNANSWERED'],
    ['liberada, sin estado y sin contestar', { status: null, unansweredAt: NOW }, 'UNANSWERED']
  ])('%s → %s; sin pendientes, pending null', (_label, attention, status) => {
    const conversation = { ...BASE, attention: { ...attention, ...REQUEST } };
    expect(toAttentionCardDto({ conversation, pending: null, withMessages: false })).toStrictEqual({
      conversationId: ID, name: 'Ana', reason: 'mi depósito', waitingSince: SINCE.toISOString(), status, pending: null
    });
  });

  it('el panel le contestó después de entrar a la cola → la espera que se muestra sigue desde asesorSince', () => {
    const attention = { ...REQUEST, status: 'QUEUED' as const, unansweredAt: null, lastPanelReplyAt: REPLY };
    expect(toAttentionCardDto({ conversation: { ...BASE, attention }, pending: null, withMessages: false }).waitingSince).toBe(SINCE.toISOString());
  });

  it('cola vieja sin solicitud → sin nombre ni motivo, espera desde su último mensaje, "En espera"', () => {
    expect(toAttentionCardDto({ conversation: BASE, pending: null, withMessages: false })).toStrictEqual({
      conversationId: ID, name: null, reason: null, waitingSince: LAST.toISOString(), status: 'QUEUED', pending: null
    });
  });

  it('con pendientes, en el tablero → cuántos, el más viejo y el más nuevo (sin la lista)', () => {
    const conversation = { ...BASE, attention: { ...REQUEST, status: 'QUEUED' as const, unansweredAt: null } };
    expect(toAttentionCardDto({ conversation, pending: PENDING, withMessages: false }).pending).toStrictEqual(PENDING_SUMMARY);
  });
});

describe('toAttentionPendingDto · los pendientes para el panel', () => {
  it('sin pendientes → null (tablero y ficha)', () => {
    expect([
      toAttentionPendingDto({ pending: null, withMessages: false }),
      toAttentionPendingDto({ pending: null, withMessages: true })
    ]).toStrictEqual([null, null]);
  });

  it('en la ficha → además la lista, del más viejo al más nuevo, con su hora en ISO', () => {
    expect(toAttentionPendingDto({ pending: PENDING, withMessages: true })).toStrictEqual({
      ...PENDING_SUMMARY,
      messages: [
        { type: 'text', text: 'ya les mandé el comprobante', at: '2026-12-08T09:30:00.000Z' },
        { type: 'image', text: 'este es', at: '2026-12-08T09:31:00.000Z' },
        { type: 'audio', text: null, at: '2026-12-08T09:40:00.000Z' }
      ]
    });
  });

  it('1 pendiente → count 1, y el más viejo y el más nuevo son el mismo', () => {
    const one = { count: 1, oldestAt: LAST, messages: [{ type: 'text', text: 'hola?', at: LAST }] };
    expect(toAttentionPendingDto({ pending: one, withMessages: false })).toStrictEqual({
      count: 1, oldestAt: LAST.toISOString(), last: { type: 'text', text: 'hola?' }
    });
  });
});

describe('pendingReference · desde cuándo cuentan los pendientes', () => {
  it.each([
    ['solo entró a la cola', { asesorSince: SINCE, lastPanelReplyAt: null }, SINCE],
    ['el panel le contestó después → la respuesta reinicia la cuenta', { asesorSince: SINCE, lastPanelReplyAt: REPLY }, REPLY],
    ['respuesta vieja, de antes de volver a la cola → cuenta desde que entró', { asesorSince: REPLY, lastPanelReplyAt: SINCE }, REPLY]
  ])('%s', (_label, marks, expected) => {
    const conversation = { ...BASE, attention: { ...REQUEST, ...marks, status: 'QUEUED' as const, unansweredAt: null } };
    expect(pendingReference({ conversation })).toStrictEqual(expected);
  });

  it('cola vieja sin solicitud → null (cuenta desde su último saliente)', () => {
    expect(pendingReference({ conversation: BASE })).toBeNull();
  });
});

describe('pendingMessageOf · tipo y texto de un pendiente, sin etiquetas', () => {
  it.each([
    ['texto', { type: 'text', text: 'hola', caption: null }, { type: 'text', text: 'hola' }],
    ['foto con caption (text vacío, el default del modelo)', { type: 'image', text: '', caption: 'mi INE' }, { type: 'image', text: 'mi INE' }],
    ['foto sin caption', { type: 'image', text: '', caption: null }, { type: 'image', text: null }],
    ['audio', { type: 'audio', text: '' }, { type: 'audio', text: null }],
    ['ubicación', { type: 'location', text: null, caption: null }, { type: 'location', text: null }]
  ])('%s', (_label, row, expected) => {
    expect(pendingMessageOf({ message: { ...row, at: LAST } })).toStrictEqual({ ...expected, at: LAST });
  });

  // spec-14 "Bordes de A6c" (decisión del Arquitecto): solo espacios cuenta como sin texto (null); sin tipo guardado
  // cuenta como "text" (el default de `Message.type`).
  it.each([
    ['texto con solo espacios', { type: 'text', text: '   ', caption: null }, { type: 'text', text: null }],
    ['sin tipo guardado', { text: 'hola' }, { type: 'text', text: 'hola' }]
  ])('%s', (_label, row, expected) => {
    expect(pendingMessageOf({ message: { ...row, at: LAST } })).toStrictEqual({ ...expected, at: LAST });
  });
});

describe('toPendingByWaId · las filas del aggregate por teléfono', () => {
  it('cada teléfono con cuántos, el más viejo y sus mensajes (con texto o caption)', () => {
    const rows = [{ _id: '525512345678', count: 7, oldestAt: SINCE, messages: [{ at: LAST, type: 'image', text: '', caption: 'listo' }] }];
    expect([...toPendingByWaId({ rows })]).toStrictEqual([
      ['525512345678', { count: 7, oldestAt: SINCE, messages: [{ type: 'image', text: 'listo', at: LAST }] }]
    ]);
  });
});

describe('sortAttentionConversations · el orden de la columna', () => {
  const OLDER = { count: 1, oldestAt: SINCE, messages: [{ type: 'text', text: 'hola', at: SINCE }] };
  const NEWER = { count: 1, oldestAt: REPLY, messages: [{ type: 'text', text: 'hola', at: REPLY }] };

  it('primero las que tienen pendientes (la espera más vieja arriba); luego las demás en el orden recibido', () => {
    const conversations = ['A', 'B', 'C', 'D', 'E'].map((waId) => ({ ...BASE, waId }));
    const pendingByWaId = new Map([['B', NEWER], ['D', OLDER]]);
    const sorted = sortAttentionConversations({ conversations, pendingByWaId });
    expect(sorted.map((conversation) => conversation.waId)).toStrictEqual(['D', 'B', 'A', 'C', 'E']);
  });

  it('empate en la espera más vieja → se quedan en el orden recibido (estable)', () => {
    const conversations = ['A', 'B', 'C'].map((waId) => ({ ...BASE, waId }));
    const pendingByWaId = new Map([['C', OLDER], ['B', OLDER]]);
    expect(sortAttentionConversations({ conversations, pendingByWaId }).map((conversation) => conversation.waId)).toStrictEqual(['B', 'C', 'A']);
  });

  it('ninguna con pendientes → el orden recibido', () => {
    const conversations = ['A', 'B', 'C'].map((waId) => ({ ...BASE, waId }));
    expect(sortAttentionConversations({ conversations, pendingByWaId: new Map() }).map((conversation) => conversation.waId)).toStrictEqual(['A', 'B', 'C']);
  });
});
