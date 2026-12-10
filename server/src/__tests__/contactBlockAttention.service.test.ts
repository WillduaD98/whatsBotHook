// Marca de atención del bloqueo de contactos (spec-35 ronda 3, services/contactBlock.service.ts) sobre la BD falsa de
// helpers/contactBlockStore.ts. Esperados desde el spec (WD 2026-12-10, puntos 7-9 y "Bordes de la ronda 3"):
// - el desbloqueo manual gana: un desbloqueado a mano (bloqueo inactivo) no se vuelve a bloquear; se le pone la marca;
// - la marca deja un registro `ATTENTION` (motivo CLIENTE_MOROSO, origen AUTO, actor BOT, sin nota) con el teléfono
//   guardado; como mucho uno cada 24 h (24 h menos 1 ms: no; 24 h exactas: sí), también con dos mensajes juntos;
// - bloquear y desbloquear borran la marca; desbloquear la reinicia (punto 9) y `lastNeutralReplyAt` se conserva;
// - la tarjeta y la ficha leen los bloqueados y los marcados; el aviso, los bloqueados por la detección y los marcados
//   desde el inicio de la ventana, lo más reciente primero, con el total aunque pase el tope (20).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const blocks = await vi.hoisted(async () => import('./helpers/contactBlockStore.js'));
vi.mock('../models/ContactBlock.js', () => blocks.fakeContactBlockModule);
vi.mock('../models/ContactBlockChange.js', () => blocks.fakeContactBlockChangeModule);

import {
  activateContactBlock,
  claimNeutralReply,
  deactivateContactBlock,
  isManuallyUnblocked,
  markContactBlockAttention,
  readCardBlocks,
  readRecentAutoBlocks
} from '../services/contactBlock.service.js';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';

const SAVED_WAID = '525512345678';
const MOBILE_WAID = '5215512345678';
const AT = new Date('2026-12-10T13:00:00.000Z');
const BOT = { kind: 'BOT' } as const;
const PANEL = { kind: 'PANEL', username: 'panel-embudo' } as const;
const MARK = { reason: 'CLIENTE_MOROSO', source: 'AUTO', actor: BOT } as const;

beforeEach(() => {
  blocks.resetContactBlockDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('¿lo desbloquearon a mano?', () => {
  it.each([
    { label: 'desbloqueado (guardado con 52, buscado con 521)', seed: () => givenContactBlock({ waId: SAVED_WAID, active: false }), expected: true },
    { label: 'bloqueado', seed: () => givenContactBlock({ waId: SAVED_WAID }), expected: false },
    { label: 'nunca bloqueado', seed: () => undefined, expected: false }
  ])('$label → $expected', async ({ seed, expected }) => {
    seed();
    expect(await isManuallyUnblocked({ waId: MOBILE_WAID })).toBe(expected);
  });
});

describe('la marca de atención', () => {
  it('desbloqueado → se marca: la fecha en su bloqueo (sigue desbloqueado) y UN registro ATTENTION con el teléfono guardado', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false, reason: 'CLIENTE_MOROSO' });
    expect(await markContactBlockAttention({ waId: MOBILE_WAID, ...MARK, at: AT })).toBe(true);
    expect([storedContactBlock({ waId: SAVED_WAID })?.active, storedContactBlock({ waId: SAVED_WAID })?.lastAttentionAt]).toStrictEqual([false, AT]);
    expect(contactBlockDb.changes.map(({ _id, ...change }) => change)).toStrictEqual([
      { waId: SAVED_WAID, action: 'ATTENTION', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT' }, at: AT }
    ]);
  });

  it('dos mensajes juntos → un solo registro', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false });
    const results = await Promise.all([markContactBlockAttention({ waId: SAVED_WAID, ...MARK, at: AT }), markContactBlockAttention({ waId: MOBILE_WAID, ...MARK, at: AT })]);
    expect([results, contactBlockDb.changes.length]).toStrictEqual([[true, false], 1]);
  });

  it.each([
    { label: 'marcado hace 24 h menos 1 ms', last: new Date('2026-12-09T13:00:00.001Z'), expected: false },
    { label: 'marcado hace 24 h exactas', last: new Date('2026-12-09T13:00:00.000Z'), expected: true }
  ])('$label → $expected', async ({ last, expected }) => {
    givenContactBlock({ waId: SAVED_WAID, active: false, lastAttentionAt: last });
    expect(await markContactBlockAttention({ waId: SAVED_WAID, ...MARK, at: AT })).toBe(expected);
    expect([storedContactBlock({ waId: SAVED_WAID })?.lastAttentionAt, contactBlockDb.changes.length]).toStrictEqual(expected ? [AT, 1] : [last, 0]);
  });

  it.each([
    { label: 'bloqueado', seed: () => givenContactBlock({ waId: SAVED_WAID }) },
    { label: 'nunca bloqueado', seed: () => undefined }
  ])('$label → no se marca ni deja registro', async ({ seed }) => {
    seed();
    expect([await markContactBlockAttention({ waId: SAVED_WAID, ...MARK, at: AT }), contactBlockDb.changes]).toStrictEqual([false, []]);
  });

  it('punto 9: marca 10:00, bloqueo 11:00, desbloqueo 12:00 → a las 13:00 sí hay marca nueva; el neutro de 11:00 se conserva', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false, reason: 'CLIENTE_MOROSO' });
    const neutralAt = new Date('2026-12-10T11:00:00.000Z');
    await markContactBlockAttention({ waId: SAVED_WAID, ...MARK, at: new Date('2026-12-10T10:00:00.000Z') });
    await activateContactBlock({ waId: SAVED_WAID, reason: 'CLIENTE_MOROSO', source: 'PANEL', note: null, actor: PANEL, at: neutralAt });
    expect(storedContactBlock({ waId: SAVED_WAID })?.lastAttentionAt).toBeNull();
    expect(await claimNeutralReply({ waId: SAVED_WAID, now: neutralAt })).toBe(true);
    await deactivateContactBlock({ waId: SAVED_WAID, note: null, actor: PANEL, at: new Date('2026-12-10T12:00:00.000Z') });
    expect(await markContactBlockAttention({ waId: SAVED_WAID, ...MARK, at: AT })).toBe(true);
    expect(contactBlockDb.changes.map((change) => change.action)).toStrictEqual(['ATTENTION', 'BLOCK', 'UNBLOCK', 'ATTENTION']);
    expect(storedContactBlock({ waId: SAVED_WAID })?.lastNeutralReplyAt).toStrictEqual(neutralAt);
  });
});

describe('lecturas de la tarjeta, la ficha y el aviso', () => {
  it('readCardBlocks: los bloqueados y los marcados de esos teléfonos (cualquier formato); un desbloqueado sin marca, no', async () => {
    givenContactBlock({ waId: SAVED_WAID, reason: 'CLIENTE_MOROSO' });
    givenContactBlock({ waId: '525598765432', active: false, lastAttentionAt: AT });
    givenContactBlock({ waId: '525511112222', active: false });
    const read = await readCardBlocks({ waIds: [MOBILE_WAID, '5215598765432', '525511112222'] });
    expect(read.map(({ waId, active, lastAttentionAt }) => [waId, active, lastAttentionAt])).toStrictEqual([
      [SAVED_WAID, true, null],
      ['525598765432', false, AT]
    ]);
    blocks.contactBlockModel.find.mockClear();
    expect([await readCardBlocks({ waIds: [] }), blocks.contactBlockModel.find.mock.calls]).toStrictEqual([[], []]);
  });

  it('readRecentAutoBlocks: bloqueados por la detección y marcados desde `since`, lo más reciente primero; ni panel ni viejos', async () => {
    const since = new Date('2026-12-03T13:00:00.000Z');
    givenContactBlock({ waId: '525500000001', reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date('2026-12-08T13:00:00.000Z') });
    givenContactBlock({ waId: '525500000002', active: false, lastAttentionAt: new Date('2026-12-09T13:00:00.000Z') });
    givenContactBlock({ waId: '525500000003', reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: new Date('2026-12-09T15:00:00.000Z') });
    givenContactBlock({ waId: '525500000004', active: false, lastAttentionAt: new Date('2026-12-03T12:59:59.999Z') });
    givenContactBlock({ waId: '525500000005', active: false, source: 'AUTO', blockedAt: new Date('2026-12-09T16:00:00.000Z') });
    const notice = await readRecentAutoBlocks({ since });
    expect([notice.total, notice.blocks.map(({ waId, active }) => [waId, active])]).toStrictEqual([
      2, [['525500000002', false], ['525500000001', true]]
    ]);
  });

  it('readRecentAutoBlocks: 21 en la ventana → la lista llega hasta 20 y el total es 21; nadie → total 0 y lista vacía', async () => {
    expect(await readRecentAutoBlocks({ since: AT })).toStrictEqual({ blocks: [], total: 0 });
    for (let index = 10; index <= 30; index += 1) {
      givenContactBlock({ waId: `5255000000${index}`, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date(`2026-12-10T13:${index}:00.000Z`) });
    }
    const notice = await readRecentAutoBlocks({ since: AT });
    expect([notice.total, notice.blocks.length, notice.blocks[0]?.waId, notice.blocks[19]?.waId]).toStrictEqual([21, 20, '525500000030', '525500000011']);
  });
});
