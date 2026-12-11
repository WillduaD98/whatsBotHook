// Estadísticas del panel (spec-49 M7 Q4; reescrito con el mismo resultado de spec-12): stats.service +
// stats.mapper reales, como los usa GET /api/stats/prospectos, sobre una BD falsa de `Conversation` (el `find` encadenado
// respeta orden y límite; los conteos del `$facet` los da el caso, porque los calcula Mongo). Esperados literales:
// - el detalle trae a lo más 500 conversaciones (MAX_STATS_ITEMS), las de última interacción más reciente, y
//   `itemsTruncated` dice si había más; los conteos y totales son de TODAS (no los recorta el tope);
// - la respuesta de siempre: etiquetas, orden de los conteos, claves normalizadas (vacío o falta → UNKNOWN; estado que
//   no es texto → NONE "Sin verificar") y una conversación sin `stage` cuenta y sale como "start" / "Menú principal".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeStatsConversation, GivenStatsConversationsInput } from './helpers/statsTest.types.js';

const fake = vi.hoisted(() => {
  const conversations: FakeStatsConversation[] = [];
  const limits: number[] = [];
  return {
    conversations,
    limits,
    aggregate: vi.fn((_pipeline: object[]): Promise<object[]> => Promise.resolve([{ byStage: [], byIntent: [], byStatus: [] }])),
    find: vi.fn((_filter: object) => ({
      select: (_fields: object) => ({
        sort: (_sort: object) => ({
          limit: (count: number) => {
            limits.push(count);
            const newestFirst = [...conversations].sort((left, right) => right.lastUserInteractionAt.getTime() - left.lastUserInteractionAt.getTime());
            return { lean: () => Promise.resolve(newestFirst.slice(0, count)) };
          }
        })
      })
    }))
  };
});
vi.mock('../models/Conversation.js', () => ({ Conversation: { aggregate: fake.aggregate, find: fake.find } }));

import { toProspectStatsDto } from '../mappers/stats.mapper.js';
import { getProspectStats } from '../services/stats.service.js';

const FIRST_AT = Date.parse('2026-12-01T00:00:00.000Z');
const MINUTE_MS = 60_000;
const NO_RANGE = { from: null, to: null };

/** Guarda `count` conversaciones "sin verificar", con la última interacción una por minuto (la n-ésima en el minuto n). */
function givenConversations(input: GivenStatsConversationsInput): void {
  for (let index = 1; index <= input.count; index += 1) {
    const at = new Date(FIRST_AT + index * MINUTE_MS);
    fake.conversations.push({ waId: `52155000${String(index).padStart(5, '0')}`, stage: 'start', lastIntent: 'SALUDO', verificationStatus: 'NONE', lastUserInteractionAt: at, createdAt: at, updatedAt: at });
  }
}

beforeEach(() => {
  fake.conversations.length = 0;
  fake.limits.length = 0;
  fake.aggregate.mockClear();
  fake.find.mockClear();
});

describe('el detalle con tope (500 más recientes) y los conteos de todas', () => {
  it('501 conversaciones → 500 en el detalle (de la 501 a la 2, la más reciente primero) e itemsTruncated', async () => {
    givenConversations({ count: 501 });
    const stats = await getProspectStats(NO_RANGE);
    expect([stats.items.length, stats.items[0]?.waId, stats.items[499]?.waId, stats.itemsTruncated]).toStrictEqual([500, '5215500000501', '5215500000002', true]);
    expect(fake.limits.every((count) => count <= 501)).toBe(true);
  });

  it('exactamente 500 → las 500 y itemsTruncated false', async () => {
    givenConversations({ count: 500 });
    const stats = await getProspectStats(NO_RANGE);
    expect([stats.items.length, stats.itemsTruncated]).toStrictEqual([500, false]);
  });

  it('los totales salen de los conteos de Mongo (las 1200), no del detalle recortado', async () => {
    givenConversations({ count: 1200 });
    fake.aggregate.mockResolvedValueOnce([{ byStage: [{ _id: 'start', count: 1200 }], byIntent: [{ _id: 'SALUDO', count: 1200 }], byStatus: [{ _id: 'NONE', count: 1200 }] }]);
    const dto = toProspectStatsDto({ stats: await getProspectStats(NO_RANGE) });
    expect([dto.totals, dto.counts.byLastStage, dto.items.length, dto.itemsTruncated]).toStrictEqual([
      { prospects: 1200, sinVerificar: 1200 }, [{ key: 'start', label: 'Menú principal', count: 1200 }], 500, true
    ]);
  });

  it('el rango filtra por última interacción en los conteos y en el detalle; `to` llega al fin de su día', async () => {
    const range = { from: new Date('2026-12-01T00:00:00.000Z'), to: new Date('2026-12-05T23:59:59.999Z') };
    await getProspectStats(range);
    const filter = { lastUserInteractionAt: { $gte: range.from, $lte: range.to } };
    expect([fake.aggregate.mock.calls[0]?.[0][0], fake.find.mock.calls[0]?.[0]]).toStrictEqual([{ $match: filter }, filter]);
  });

  it('la BD falla → el error sube', async () => {
    fake.aggregate.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(getProspectStats(NO_RANGE)).rejects.toThrow('Mongo caído');
  });
});

describe('la respuesta de siempre (spec-12)', () => {
  it('etiquetas, orden y claves normalizadas en los conteos; totales del estado de verificación', async () => {
    fake.aggregate.mockResolvedValueOnce([{
      byStage: [{ _id: 'ZETA', count: 1 }, { _id: ' start', count: 1 }, { _id: 'ASESOR', count: 1 }, { _id: 'start', count: 2 }, { _id: '', count: 1 }, { _id: null, count: 1 }],
      byIntent: [{ _id: 'FAQ_MENU', count: 1 }, { _id: 'UNKNOWN', count: 1 }, { _id: 'REQUISITOS', count: 2 }, { _id: 'SALUDO', count: 3 }, { _id: '', count: 1 }],
      byStatus: [{ _id: 'VERIFIED', count: 2 }, { _id: null, count: 3 }, { _id: 'NONE', count: 1 }]
    }]);
    const dto = toProspectStatsDto({ stats: await getProspectStats(NO_RANGE) });
    expect([dto.range, dto.totals, dto.counts]).toStrictEqual([
      { from: null, to: null },
      { prospects: 6, sinVerificar: 4 },
      {
        byLastStage: [
          { key: 'start', label: 'Menú principal', count: 3 },
          { key: 'ASESOR', label: 'Asesor', count: 1 },
          { key: 'UNKNOWN', label: 'UNKNOWN', count: 2 },
          { key: 'ZETA', label: 'ZETA', count: 1 }
        ],
        byLastIntent: [
          { key: 'SALUDO', label: 'Menú inicial', count: 3 },
          { key: 'REQUISITOS', label: 'Requisitos', count: 2 },
          { key: 'UNKNOWN', label: 'Unknown', count: 2 },
          { key: 'FAQ_MENU', label: 'Menú FAQ', count: 1 }
        ],
        byVerificationStatus: [
          { key: 'NONE', label: 'Sin verificar', count: 4 },
          { key: 'VERIFIED', label: 'VERIFIED', count: 2 }
        ]
      }
    ]);
  });

  it('una conversación sin stage → "start" en el detalle (y la agregación la cuenta como "start", $ifNull)', async () => {
    const at = new Date('2026-12-02T10:00:00.000Z');
    fake.conversations.push({ waId: '5215512345678', lastUserInteractionAt: at, createdAt: at, updatedAt: at });
    const dto = toProspectStatsDto({ stats: await getProspectStats(NO_RANGE) });
    expect(dto.items).toStrictEqual([{
      waId: '5215512345678', verificationStatus: 'NONE', lastStage: 'start', lastIntent: 'UNKNOWN',
      lastUserInteractionAt: '2026-12-02T10:00:00.000Z', createdAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z'
    }]);
    expect(fake.aggregate.mock.calls[0]?.[0][1]).toMatchObject({ $facet: { byStage: [{ $group: { _id: { $ifNull: ['$stage', 'start'] } } }] } });
  });
});
