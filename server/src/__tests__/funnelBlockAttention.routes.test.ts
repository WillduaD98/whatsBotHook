// La marca de atención en el panel (spec-35 ronda 3, WD 2026-12-10): la tarjeta, la ficha, "Bloquear"/"Desbloquear"
// después de la marca y el aviso de morosos detectados. Frontera falsa: setup/funnel.setup.ts y
// setup/funnelRoutes.setup.ts; router, flows, services y mappers corren reales. La marca se pone con
// `markContactBlockAttention`, como la pone la detección. Esperados desde el spec (puntos 7-9, "Bordes de la ronda 3"):
// - tarjeta y ficha: `blockAttention: { at: ISO }` junto a `block` (null); el historial muestra el registro ATTENTION;
// - un bloqueo posterior la reemplaza (sello rojo, `blockAttention: null`) y un desbloqueo posterior la quita;
// - el aviso: cada elemento con su acción (`BLOCK` | `ATTENTION` = no bloqueado), lo más reciente primero, misma
//   ventana de 7 días (7 días exactos: sale; 7 días y 1 ms: no).
import { describe, expect, it, vi } from 'vitest';
import { markContactBlockAttention } from '../services/contactBlock.service.js';
import { givenContactBlock } from './helpers/contactBlockStore.js';
import type { GivenMarkedInput } from './helpers/contactBlockTest.types.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';

const NOW = new Date('2026-12-09T18:00:00.000Z');
const MARKED_AT = new Date('2026-12-09T15:00:00.000Z');
const LOST = leadAt({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'CALIFICANDO' });
const ATTENTION_ENTRY = { action: 'ATTENTION', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT', username: null }, at: '2026-12-09T15:00:00.000Z' };

/** Desbloqueado a mano y marcado por la detección a las `at`; el reloj en NOW. */
async function givenMarked(input: GivenMarkedInput): Promise<void> {
  givenContactBlock({ waId: input.waId, active: false, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
  await markContactBlockAttention({ waId: input.waId, reason: 'CLIENTE_MOROSO', source: 'AUTO', actor: { kind: 'BOT' }, at: input.at });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
}

describe('la tarjeta y la ficha de un moroso marcado', () => {
  it('GET /api/funnel/:id → sin sello rojo, con la marca desde cuándo; el historial muestra el registro ATTENTION', async () => {
    await givenMarked({ waId: LEAD_WAID, at: MARKED_AT });
    funnelDb.leadByIdLean.mockResolvedValue(LOST);
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect([body.card.block, body.card.blockAttention, body.blockHistory]).toStrictEqual([null, { at: '2026-12-09T15:00:00.000Z' }, [ATTENTION_ENTRY]]);
  });

  it('GET /api/funnel?tab=perdidos → la tarjeta marcada lleva su marca (la persona guardada con 521); otra tarjeta, null', async () => {
    await givenMarked({ waId: LEAD_WAID, at: MARKED_AT });
    const mobile = { ...LOST, waId: '5215512345678' };
    const other = { ...LOST, waId: '525598765432' };
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CLIENTE_MOROSO', count: 2, leads: [mobile, other] }]);
    const columns = JSON.parse((await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' })).text).columns;
    const column = columns.find((candidate: { key: string }) => candidate.key === 'CLIENTE_MOROSO');
    expect(column.items.map((card: object) => [Reflect.get(card, 'waId'), Reflect.get(card, 'block'), Reflect.get(card, 'blockAttention')])).toStrictEqual([
      ['5215512345678', null, { at: '2026-12-09T15:00:00.000Z' }],
      ['525598765432', null, null]
    ]);
  });

  it('"Bloquear" después de la marca → sello rojo y sin marca; desbloquear después → sin ninguno de los dos', async () => {
    await givenMarked({ waId: LEAD_WAID, at: MARKED_AT });
    funnelDb.leadByIdLean.mockResolvedValue(LOST);
    funnelDb.leadFoundLean.mockResolvedValue(LOST);
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
    const blocked = JSON.parse((await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/block`, json: { reason: 'CLIENTE_MOROSO' } })).text);
    expect([blocked.card.block, blocked.card.blockAttention]).toStrictEqual([{ reason: 'CLIENTE_MOROSO', source: 'PANEL', blockedAt: '2026-12-09T18:00:00.000Z' }, null]);
    const unblocked = JSON.parse((await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/unblock`, json: {} })).text);
    expect([unblocked.card.block, unblocked.card.blockAttention]).toStrictEqual([null, null]);
    expect(unblocked.blockHistory.map((change: { action: string }) => change.action)).toStrictEqual(['UNBLOCK', 'BLOCK', 'ATTENTION']);
  });
});

describe('el aviso de morosos detectados con marcas', () => {
  it('bloqueados y marcados, lo más reciente primero, cada uno con su acción; un bloqueo del panel no sale', async () => {
    await givenMarked({ waId: '525598765432', at: MARKED_AT });
    givenContactBlock({ waId: LEAD_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date('2026-12-09T12:00:00.000Z') });
    givenContactBlock({ waId: '525511112222', reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: new Date('2026-12-09T17:00:00.000Z') });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: '/funnel-blocks/auto-notice' })).text);
    expect([body.total, body.items.map(({ action, card }: { action: string; card: object }) => [action, Reflect.get(card, 'waId')])]).toStrictEqual([
      2, [['ATTENTION', '525598765432'], ['BLOCK', LEAD_WAID]]
    ]);
  });

  it.each([
    { label: 'marcado hace 7 días exactos', at: '2026-12-02T18:00:00.000Z', total: 1 },
    { label: 'marcado hace 7 días y 1 ms', at: '2026-12-02T17:59:59.999Z', total: 0 }
  ])('$label → total $total', async ({ at, total }) => {
    await givenMarked({ waId: LEAD_WAID, at: new Date(at) });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: '/funnel-blocks/auto-notice' })).text);
    expect([body.total, body.items.length]).toStrictEqual([total, total]);
  });
});
