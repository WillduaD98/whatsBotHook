// Pestaña "Atención personalizada" del tablero, GET /api/funnel?tab=asesor: tarjetas, orden de la columna y contadores.
// Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts (Conversation y Message incluidos). Esperados
// desde spec-14:
// - A4a punto 7: la cola y las "Sin contestar"; cada tarjeta con conversationId, nombre, motivo, espera y estado.
// - A6b y "A6b: forma exacta": `pending: { count, oldestAt, last } | null`; primero las que tienen pendientes, por
//   `oldestAt` ascendente, y luego las demás en su orden (actividad más reciente primero, sort estable).
// - "A6b, precisiones" (a): el contador de la pestaña cuenta las que tienen pendientes; el `count` de la columna, todas.
// - "Inventario A6" (2) y (3): se lee la pestaña (con tope de 500, "NO PASA A6" punto 2); primero se ordena y después se
//   corta a 200 (literales, §4).
// - "A6c, forma exacta": en el tablero, `pending.last` (el más nuevo) y sin la lista.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { PendingRowFixtureInput } from './helpers/funnelTest.types.js';

const ATTENTION_TAB = { $or: [{ stage: 'ASESOR' }, { 'attention.unansweredAt': { $ne: null } }] };
const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';
const SINCE = new Date('2026-12-07T15:00:00.000Z');
const REQUEST = { name: 'Ana', reason: 'no me llegó mi depósito', reasonMessages: 1, asesorSince: SINCE };

/** Tres conversaciones como las devuelve la BD (actividad más reciente primero). */
const NEWEST = {
  _id: new Types.ObjectId(), waId: '525511111111', lastUserInteractionAt: new Date('2026-12-08T11:00:00.000Z'),
  attention: { ...REQUEST, status: 'WRITING', unansweredAt: null }
};
const MIDDLE = {
  _id: new Types.ObjectId(), waId: '525522222222', lastUserInteractionAt: new Date('2026-12-08T10:00:00.000Z'),
  attention: { ...REQUEST, status: null, unansweredAt: new Date('2026-12-08T10:30:00.000Z') }
};
const OLDEST = { _id: new Types.ObjectId(), waId: '525533333333', lastUserInteractionAt: new Date('2026-12-07T10:00:00.000Z') };

/** Fila del aggregate de pendientes: `count` entrantes, el más viejo en `oldestAt` y el más nuevo, un audio. */
function pendingRow(input: PendingRowFixtureInput) {
  const oldestAt = new Date(input.oldestAt);
  return { _id: input.waId, count: input.count, oldestAt, messages: [{ at: oldestAt, type: 'audio', text: '' }] };
}

const BOARD = { method: 'GET', path: '/funnel?tab=asesor' } as const;

describe('GET /api/funnel?tab=asesor · tarjetas', () => {
  it('la cola y las "Sin contestar" (hasta 500); cada tarjeta con su etapa del embudo, su solicitud y sus pendientes', async () => {
    const withRequest = { ...NEWEST, _id: new Types.ObjectId(CONVERSATION_ID), waId: LEAD_WAID };
    funnelBoardDb.conversation.listLean.mockResolvedValue([withRequest, OLDEST]);
    funnelBoardDb.messageAggregate.mockResolvedValue([pendingRow({ waId: LEAD_WAID, oldestAt: '2026-12-08T11:05:00.000Z', count: 2 })]);
    funnelDb.leadsLean.mockResolvedValue([leadAt({ stage: 'SOLICITUD_COMPLETA' })]);

    const body = JSON.parse((await funnelRequest(BOARD)).text);

    expect(funnelBoardDb.conversation.find).toHaveBeenCalledWith(ATTENTION_TAB, { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 });
    expect(funnelBoardDb.conversation.sort).toHaveBeenCalledWith({ lastUserInteractionAt: -1 });
    // "NO PASA A6" (2): la pestaña se lee con tope, las de actividad más reciente (MAX_ATTENTION_TAB_READ, literal).
    expect(funnelBoardDb.conversation.limit).toHaveBeenCalledWith(500);
    expect(funnelBoardDb.messageAggregate).toHaveBeenCalledTimes(1);
    const [first, oldQueue] = body.columns[0].items;
    expect([first.waId, first.stage, oldQueue.waId, oldQueue.stage]).toStrictEqual([LEAD_WAID, 'SOLICITUD_COMPLETA', '525533333333', null]);
    expect(first.attention).toStrictEqual({
      conversationId: CONVERSATION_ID, name: 'Ana', reason: 'no me llegó mi depósito', waitingSince: SINCE.toISOString(), status: 'WRITING',
      pending: { count: 2, oldestAt: '2026-12-08T11:05:00.000Z', last: { type: 'audio', text: null } }
    });
    // La cola vieja (sin solicitud): espera desde su último mensaje, sin nombre ni motivo, "En espera"; sin pendientes.
    expect(oldQueue.attention).toStrictEqual({
      conversationId: String(OLDEST._id), name: null, reason: null, waitingSince: '2026-12-07T10:00:00.000Z', status: 'QUEUED', pending: null
    });
  });

  // spec-16 "Corrección de WD": el título es el nombre del CSV (creditName) o el número; el nombre que dio al pedir
  // atención sigue en `attention.name` (el panel lo muestra como dato, nunca como título).
  it.each([
    ['con CSV', [{ _id: '525511111111', creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }], 'Ana Ruiz'],
    ['sin CSV', [], null]
  ])('cliente en atención que dijo llamarse "Ana", %s → creditName %j; displayName null; attention.name "Ana"', async (_label, credits, creditName) => {
    funnelBoardDb.conversation.listLean.mockResolvedValue([NEWEST]);
    funnelBoardDb.creditAggregate.mockResolvedValue(credits);
    const body = JSON.parse((await funnelRequest(BOARD)).text);
    const [card] = body.columns[0].items;
    expect([card.creditName, card.displayName, card.waId, card.attention.name]).toStrictEqual([creditName, null, '525511111111', 'Ana']);
  });

  it('pestaña vacía → no se leen mensajes; columna y contador en 0', async () => {
    const body = JSON.parse((await funnelRequest(BOARD)).text);
    expect(funnelBoardDb.messageAggregate).not.toHaveBeenCalled();
    expect([body.columns[0].count, body.columns[0].items, body.tabCounts.asesor]).toStrictEqual([0, [], 0]);
  });
});

describe('GET /api/funnel?tab=asesor · orden y contadores (A6b)', () => {
  it('primero las que tienen pendientes (la espera más vieja arriba); luego las demás en el orden de la BD', async () => {
    funnelBoardDb.conversation.listLean.mockResolvedValue([NEWEST, MIDDLE, OLDEST]);
    funnelBoardDb.messageAggregate.mockResolvedValue([
      pendingRow({ waId: '525511111111', oldestAt: '2026-12-08T11:30:00.000Z', count: 1 }),
      pendingRow({ waId: '525533333333', oldestAt: '2026-12-08T09:00:00.000Z', count: 4 })
    ]);
    const body = JSON.parse((await funnelRequest(BOARD)).text);
    expect(body.columns[0].items).toMatchObject([
      { waId: '525533333333', attention: { pending: { count: 4 } } },
      { waId: '525511111111', attention: { pending: { count: 1 } } },
      { waId: '525522222222', attention: { status: 'UNANSWERED', pending: null } }
    ]);
  });

  it('el contador de la pestaña cuenta las que tienen pendientes; el de la columna, todas', async () => {
    funnelBoardDb.conversation.listLean.mockResolvedValue([NEWEST, MIDDLE, OLDEST]);
    funnelBoardDb.messageAggregate.mockResolvedValue([pendingRow({ waId: '525522222222', oldestAt: '2026-12-08T10:45:00.000Z', count: 3 })]);
    const body = JSON.parse((await funnelRequest(BOARD)).text);
    expect([body.tabCounts.asesor, body.columns[0].count]).toStrictEqual([1, 3]);
    expect(funnelBoardDb.conversation.countDocuments).not.toHaveBeenCalled();
  });

  it('201 en la pestaña y la única con pendientes es la última de la BD → sale primero; se corta a 200 después de ordenar', async () => {
    const many = Array.from({ length: 201 }, (_unused, index) => ({ ...OLDEST, _id: new Types.ObjectId(), waId: `5255000${String(index).padStart(5, '0')}` }));
    const lastWaId = '525500000200';
    funnelBoardDb.conversation.listLean.mockResolvedValue(many);
    funnelBoardDb.messageAggregate.mockResolvedValue([pendingRow({ waId: lastWaId, oldestAt: '2026-12-08T09:00:00.000Z', count: 1 })]);
    const body = JSON.parse((await funnelRequest(BOARD)).text);
    const [column] = body.columns;
    expect([column.count, column.items.length, column.items[0].waId, body.tabCounts.asesor]).toStrictEqual([201, 200, lastWaId, 1]);
    expect(column.items[199].waId).toBe('525500000198');
  });
});
