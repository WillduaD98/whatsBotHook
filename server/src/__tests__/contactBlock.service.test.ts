// Acceso a datos del bloqueo de contactos (services/contactBlock.service.ts, spec-35) sobre la BD falsa de
// helpers/contactBlockStore.ts (la semántica de Mongo que usa: `waId` único y escrituras condicionales). Esperados:
// - "Decisiones del inventario": un bloqueo por teléfono, con su historial inmutable; se busca en los dos formatos del
//   teléfono (52 y 521);
// - §12: bloquear y desbloquear son una sola escritura condicional: dos a la vez → solo una gana y deja historial;
// - "Decisiones de WD" 1: el neutro se aparta como máximo una vez cada 24 h, de forma atómica; "Bordes de Tests": al
//   volver a bloquear se conserva `lastNeutralReplyAt` (desbloquear y volver a bloquear no se salta las 24 h).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const blocks = await vi.hoisted(async () => import('./helpers/contactBlockStore.js'));
vi.mock('../models/ContactBlock.js', () => blocks.fakeContactBlockModule);
vi.mock('../models/ContactBlockChange.js', () => blocks.fakeContactBlockChangeModule);

import {
  activateContactBlock,
  claimNeutralReply,
  deactivateContactBlock,
  isContactBlocked,
  readActiveBlocks,
  readContactBlockHistory
} from '../services/contactBlock.service.js';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';

const SAVED_WAID = '525512345678';
const MOBILE_WAID = '5215512345678';
const AT = new Date('2026-12-09T18:00:00.000Z');
const PANEL = { kind: 'PANEL', username: 'panel-embudo' } as const;

beforeEach(() => {
  blocks.resetContactBlockDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('bloquear y desbloquear', () => {
  it('llega con 521 → se guarda una vez en el formato interno y se encuentra con cualquiera de los dos', async () => {
    expect(await activateContactBlock({ waId: MOBILE_WAID, reason: 'SOSPECHA_FRAUDE', source: 'PANEL', note: null, actor: PANEL, at: AT })).toBe(true);
    expect(contactBlockDb.blocks.map((block) => block.waId)).toStrictEqual([SAVED_WAID]);
    expect([await isContactBlocked({ waId: SAVED_WAID }), await isContactBlocked({ waId: MOBILE_WAID })]).toStrictEqual([true, true]);
  });

  it('dos bloqueos a la vez → solo uno gana; una sola entrada en el historial', async () => {
    const block = { waId: SAVED_WAID, source: 'PANEL', note: null, actor: PANEL, at: AT } as const;
    const results = await Promise.all([
      activateContactBlock({ ...block, reason: 'SOSPECHA_FRAUDE' }),
      activateContactBlock({ ...block, reason: 'CLIENTE_MOROSO' })
    ]);
    expect([results, contactBlockDb.blocks.length, contactBlockDb.changes.length]).toStrictEqual([[true, false], 1, 1]);
  });

  it('desbloqueado y vuelto a bloquear → el mismo documento, activo con el motivo nuevo', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false, reason: 'SOSPECHA_FRAUDE' });
    expect(await activateContactBlock({ waId: SAVED_WAID, reason: 'CLIENTE_MOROSO', source: 'PANEL', note: null, actor: PANEL, at: AT })).toBe(true);
    expect(contactBlockDb.blocks.map(({ active, reason, blockedAt }) => ({ active, reason, blockedAt }))).toStrictEqual([
      { active: true, reason: 'CLIENTE_MOROSO', blockedAt: AT }
    ]);
  });

  it('desbloqueado y vuelto a bloquear → conserva cuándo recibió el último neutro; dentro de las 24 h no se aparta otro', async () => {
    const lastNeutral = new Date('2026-12-09T10:00:00.000Z');
    givenContactBlock({ waId: SAVED_WAID, active: false, lastNeutralReplyAt: lastNeutral });
    await activateContactBlock({ waId: SAVED_WAID, reason: 'SOSPECHA_FRAUDE', source: 'PANEL', note: null, actor: PANEL, at: AT });
    expect(storedContactBlock({ waId: SAVED_WAID })?.lastNeutralReplyAt).toStrictEqual(lastNeutral);
    expect(await claimNeutralReply({ waId: SAVED_WAID, now: AT })).toBe(false);
  });

  it('dos desbloqueos a la vez → solo uno gana; el historial guarda el motivo que se quitó', async () => {
    givenContactBlock({ waId: SAVED_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
    const unblock = { waId: MOBILE_WAID, note: 'Pagó', actor: PANEL, at: AT };
    expect(await Promise.all([deactivateContactBlock(unblock), deactivateContactBlock(unblock)])).toStrictEqual([true, false]);
    expect(contactBlockDb.changes.map(({ _id, ...change }) => change)).toStrictEqual([
      { waId: SAVED_WAID, action: 'UNBLOCK', reason: 'CLIENTE_MOROSO', note: 'Pagó', actor: PANEL, at: AT }
    ]);
    expect(await isContactBlocked({ waId: SAVED_WAID })).toBe(false);
  });
});

describe('el mensaje neutro · como máximo uno cada 24 h', () => {
  it.each([
    { label: 'nunca lo recibió', last: null, expected: true },
    { label: 'lo recibió hace 24 h menos 1 ms', last: new Date('2026-12-08T18:00:00.001Z'), expected: false },
    { label: 'lo recibió hace 24 h exactas', last: new Date('2026-12-08T18:00:00.000Z'), expected: true }
  ])('$label → $expected', async ({ last, expected }) => {
    givenContactBlock({ waId: SAVED_WAID, lastNeutralReplyAt: last });
    expect(await claimNeutralReply({ waId: MOBILE_WAID, now: AT })).toBe(expected);
    expect(storedContactBlock({ waId: SAVED_WAID })?.lastNeutralReplyAt).toStrictEqual(expected ? AT : last);
  });

  it('dos a la vez → solo uno lo aparta', async () => {
    givenContactBlock({ waId: SAVED_WAID });
    expect(await Promise.all([claimNeutralReply({ waId: SAVED_WAID, now: AT }), claimNeutralReply({ waId: SAVED_WAID, now: AT })])).toStrictEqual([true, false]);
  });

  it.each([
    ['no está bloqueado', () => undefined],
    ['se desbloqueó', () => givenContactBlock({ waId: SAVED_WAID, active: false })]
  ])('%s → no se aparta', async (_label, seed) => {
    seed();
    expect(await claimNeutralReply({ waId: SAVED_WAID, now: AT })).toBe(false);
  });
});

describe('lecturas de la ficha, las tarjetas y el chat', () => {
  it('readActiveBlocks: solo los activos de esos teléfonos (en cualquier formato); sin teléfonos, no consulta', async () => {
    givenContactBlock({ waId: SAVED_WAID, reason: 'CLIENTE_MOROSO', blockedAt: AT });
    givenContactBlock({ waId: '525598765432', active: false });
    givenContactBlock({ waId: '525511112222' });
    expect(await readActiveBlocks({ waIds: [MOBILE_WAID, '525598765432'] })).toStrictEqual([
      { waId: SAVED_WAID, active: true, reason: 'CLIENTE_MOROSO', source: 'PANEL', blockedAt: AT, lastAttentionAt: null }
    ]);
    blocks.contactBlockModel.find.mockClear();
    expect([await readActiveBlocks({ waIds: [] }), blocks.contactBlockModel.find.mock.calls]).toStrictEqual([[], []]);
  });

  it('readContactBlockHistory: lo más reciente primero, por cualquiera de los dos formatos', async () => {
    const block = { waId: SAVED_WAID, reason: 'SOSPECHA_FRAUDE', source: 'PANEL', note: null, actor: PANEL } as const;
    await activateContactBlock({ ...block, at: new Date('2026-12-09T14:00:00.000Z') });
    await deactivateContactBlock({ waId: SAVED_WAID, note: null, actor: PANEL, at: new Date('2026-12-09T16:00:00.000Z') });
    const history = await readContactBlockHistory({ waId: MOBILE_WAID });
    expect(history.map((change) => [change.action, change.at.toISOString()])).toStrictEqual([
      ['UNBLOCK', '2026-12-09T16:00:00.000Z'],
      ['BLOCK', '2026-12-09T14:00:00.000Z']
    ]);
  });
});
