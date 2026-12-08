// El tope de consultas a la IA por número (services/aiRouterLimitPipeline.ts, spec-23), sin BD: la actualización con
// pipeline que el service manda en UNA escritura atómica. Esperados desde spec-23 "Precisiones" (b) e "Inventario:
// correcciones": ventana fija de 1 h (3 600 000 ms, literal) que empieza con la 1.ª llamada; sin ventana o vencida
// (≥ 1 h) → ventana nueva con 1 llamada; si no, suma 1 (cada llamada cuenta), con un techo de 10 + 1 para que el
// service sepa que ya pasó el tope (10, literal). Los campos pueden no existir todavía: se leen con $ifNull.
import { describe, expect, it } from 'vitest';
import { buildAiRouterCallUpdate } from '../services/aiRouterLimitPipeline.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('buildAiRouterCallUpdate · ventana fija de 1 h, máximo 10', () => {
  it('la forma literal: abre ventana nueva (calls 1) si no hay o venció; si no, suma 1 con techo 11', () => {
    const expired = {
      $or: [
        { $eq: [{ $ifNull: ['$aiRouterWindowStartedAt', null] }, null] },
        { $gte: [{ $subtract: [NOW, '$aiRouterWindowStartedAt'] }, 3_600_000] }
      ]
    };
    expect(buildAiRouterCallUpdate({ now: NOW, windowMs: 3_600_000, maxCalls: 10 })).toStrictEqual([
      {
        $set: {
          aiRouterWindowStartedAt: { $cond: [expired, NOW, '$aiRouterWindowStartedAt'] },
          aiRouterCalls: { $cond: [expired, 1, { $min: [{ $add: [{ $ifNull: ['$aiRouterCalls', 0] }, 1] }, 11] }] }
        }
      }
    ]);
  });

  it('es una sola etapa $set (una escritura atómica con pipeline)', () => {
    const update = buildAiRouterCallUpdate({ now: NOW, windowMs: 3_600_000, maxCalls: 10 });
    expect(update.map((stage) => Object.keys(stage))).toStrictEqual([['$set']]);
  });
});
