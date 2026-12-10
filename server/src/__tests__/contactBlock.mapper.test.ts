// Formas del bloqueo de contactos (spec-35, puras): mappers/contactBlock.mapper.ts y mappers/autoBlockNotice.mapper.ts.
// Esperados desde el spec: "Reglas de seguridad" (lista blanca: solo motivo y nota; quién lo hizo nunca sale del body),
// "Aprobado por WD" 1 (dos motivos y nota opcional; la nota con tope de 500, limits.constants), §3 (fechas en ISO) y
// "Decisiones del inventario" (un bloqueo por teléfono, que se encuentra venga como 52 o 521; el aviso usa la misma
// tarjeta del tablero, con su persona del embudo si la tiene) y la ronda 3 (WD 2026-12-10, puntos 7-9 y "Bordes de la
// ronda 3"): el desbloqueado a mano con marca de atención lleva su sello `{ at }` y no el rojo; en el aviso sale como
// `ATTENTION` (no bloqueado), el bloqueado como `BLOCK`.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { toAutoBlockNoticeItems } from '../mappers/autoBlockNotice.mapper.js';
import {
  activeBlockOf,
  blockAttentionOf,
  toBlocksByWaId,
  toContactBlockAttentionDto,
  toContactBlockBody,
  toContactBlockChangeDto,
  toContactBlockDto,
  toContactUnblockBody
} from '../mappers/contactBlock.mapper.js';
import { leadAt } from './helpers/funnelFixtures.js';

const AT = new Date('2026-12-09T18:00:00.000Z');
const BLOCK = { waId: '525512345678', active: true, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: AT, lastAttentionAt: null } as const;
/** Desbloqueado a mano y marcado por la detección (ronda 3): inactivo, con la fecha de la marca. */
const ATTENTION_AT = new Date('2026-12-10T09:00:00.000Z');
const MARKED = { ...BLOCK, waId: '525598765432', active: false, lastAttentionAt: ATTENTION_AT } as const;
const NO_SUPPORT = {
  prospectsByWaId: new Map(), cityNameByWaId: new Map(), campaignByWaId: new Map(), conversationIdByWaId: new Map(), creditContactByWaId: new Map(),
  coverageByWaId: new Map(), blockByWaId: new Map(),
  // spec-36: cuándo escribió por última vez cada teléfono (la ventana de 24 h de la marca "Por confirmar").
  lastUserInteractionByWaId: new Map()
};

describe('el body de "Bloquear" y "Desbloquear"', () => {
  it('solo el motivo y la nota (recortada); cualquier otra clave se descarta', () => {
    const body = { reason: 'SOSPECHA_FRAUDE', note: '  INE alterada  ', username: 'otro', waId: '520000000000', source: 'AUTO', active: false };
    expect(toContactBlockBody({ body })).toStrictEqual({ reason: 'SOSPECHA_FRAUDE', note: 'INE alterada' });
    expect(toContactUnblockBody({ body: { note: ' Pagó ', reason: 'CLIENTE_MOROSO' } })).toStrictEqual({ note: 'Pagó' });
  });

  it.each([null, 'SOSPECHA_FRAUDE', { reason: 'NO_CONTESTA' }, { reason: 'CLIENTE_MOROSO', note: 7 }, { reason: 'CLIENTE_MOROSO', note: 'x'.repeat(501) }])(
    'toContactBlockBody(%j) → 400 datos inválidos',
    (body) => {
      expect(() => toContactBlockBody({ body })).toThrow(expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' }));
    }
  );

  it('toContactUnblockBody con una nota de 501 → 400; sin nota → {}', () => {
    expect(() => toContactUnblockBody({ body: { note: 'x'.repeat(501) } })).toThrow(expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' }));
    expect(toContactUnblockBody({ body: {} })).toStrictEqual({});
  });
});

describe('el bloqueo activo de cada teléfono', () => {
  it('guardado con 521 o buscado con 521 → se encuentra; otro teléfono → null', () => {
    const blocks = toBlocksByWaId({ blocks: [{ ...BLOCK, waId: '5215598765432' }, BLOCK] });
    expect([
      activeBlockOf({ blocks, waId: '525598765432' })?.waId,
      activeBlockOf({ blocks, waId: '5215512345678' })?.waId,
      activeBlockOf({ blocks, waId: '525500000000' })
    ]).toStrictEqual(['5215598765432', '525512345678', null]);
  });

  it.each([
    { label: 'bloqueado', block: BLOCK, expected: { block: BLOCK, attention: null } },
    { label: 'desbloqueado a mano con marca de atención', block: MARKED, expected: { block: null, attention: ATTENTION_AT } },
    { label: 'desbloqueado sin marca', block: { ...MARKED, lastAttentionAt: null }, expected: { block: null, attention: null } }
  ] as const)('$label → sello rojo y sello de atención', ({ block, expected }) => {
    const blocks = toBlocksByWaId({ blocks: [block] });
    const waId = block.waId;
    expect({ block: activeBlockOf({ blocks, waId }), attention: blockAttentionOf({ blocks, waId }) }).toStrictEqual(expected);
  });

  it('marca de atención de quien no tiene bloqueo → null; el sello de atención: desde cuándo (ISO)', () => {
    expect(blockAttentionOf({ blocks: toBlocksByWaId({ blocks: [MARKED] }), waId: '525500000000' })).toBeNull();
    expect(toContactBlockAttentionDto({ at: ATTENTION_AT })).toStrictEqual({ at: '2026-12-10T09:00:00.000Z' });
  });

  it('el sello: motivo, de dónde vino y desde cuándo (ISO)', () => {
    expect(toContactBlockDto({ block: BLOCK })).toStrictEqual({ reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: '2026-12-09T18:00:00.000Z' });
  });

  it.each([
    {
      label: 'bloqueo del bot (detección)',
      change: { action: 'BLOCK', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT' } },
      expected: { action: 'BLOCK', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT', username: null }, at: '2026-12-09T18:00:00.000Z' }
    },
    {
      label: 'desbloqueo del panel (sin origen)',
      change: { action: 'UNBLOCK', reason: 'SOSPECHA_FRAUDE', note: 'Se aclaró', actor: { kind: 'PANEL', username: 'panel' } },
      expected: { action: 'UNBLOCK', reason: 'SOSPECHA_FRAUDE', source: null, note: 'Se aclaró', actor: { kind: 'PANEL', username: 'panel' }, at: '2026-12-09T18:00:00.000Z' }
    },
    {
      label: 'marca de atención del bot (ronda 3)',
      change: { action: 'ATTENTION', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT' } },
      expected: { action: 'ATTENTION', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT', username: null }, at: '2026-12-09T18:00:00.000Z' }
    }
  ] as const)('historial: $label', ({ change, expected }) => {
    expect(toContactBlockChangeDto({ change: { ...change, _id: new Types.ObjectId(), waId: '525512345678', at: AT } })).toStrictEqual(expected);
  });
});

describe('el aviso de morosos detectados', () => {
  it('un elemento por moroso, en su orden; con su persona del embudo aunque esté guardada con 521; un cliente, sin ella', () => {
    const lead = { ...leadAt({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'CALIFICANDO' }), waId: '5215512345678' };
    const items = toAutoBlockNoticeItems({ blocks: [BLOCK, MARKED], leads: [lead], support: NO_SUPPORT });
    expect(items.map(({ action, card }) => [action, card.waId, card.lead?._id ?? null])).toStrictEqual([
      ['BLOCK', '5215512345678', lead._id],
      ['ATTENTION', '525598765432', null]
    ]);
  });
});
