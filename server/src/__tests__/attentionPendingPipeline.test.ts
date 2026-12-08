// Pipeline de los mensajes sin responder (services/attentionPendingPipeline.ts, spec-14 A6b/A6c), sin BD: se fija la
// agregación que manda el servicio. Esperados desde spec-14:
// - "A6b, precisiones" (b): pendiente = entrante con `createdAt` estrictamente mayor (`$gt`) que la referencia.
// - "Inventario A6": las respuestas automáticas del bot no cuentan (con referencia solo se leen entrantes); cola vieja
//   sin `attention` (opción a): la referencia es su último saliente; si nunca hubo uno, todos sus entrantes cuentan.
//   Índice `{ waId, direction, createdAt }` (el `$match` con referencia lo usa).
// - "NO PASA A6: decisiones del Arquitecto": en la cola vieja la referencia es el último saliente de cualquier tipo (en
//   ASESOR el bot no contesta) y solo se leen los mensajes de los últimos 7 días (LEGACY_PENDING_WINDOW_MS, literal, §4):
//   el inicio de la ventana va literal (NOW − 7 días); sin BD no se corre el `$match` contra mensajes reales.
// - "A6b: forma exacta": cuántos y el más viejo; "A6c, forma exacta": los 5 más nuevos (MAX_PENDING_MESSAGES_LISTED,
//   literal, §4), del más viejo al más nuevo; las conversaciones sin pendientes no salen.
import { describe, expect, it } from 'vitest';
import { buildAttentionPendingPipeline } from '../services/attentionPendingPipeline.js';

const SINCE = new Date('2026-12-08T09:00:00.000Z');
const NOW = new Date('2026-12-08T12:00:00.000Z');
/** Inicio de la ventana de la cola vieja: 7 días antes de NOW. */
const WINDOW_START = new Date('2026-12-01T12:00:00.000Z');

/** Del `$group` en adelante, igual para cualquier mezcla de conversaciones. */
const AFTER_MATCH = [
  { $sort: { createdAt: 1 } },
  {
    $group: {
      _id: '$waId',
      lastOutgoingAt: { $max: { $cond: [{ $eq: ['$direction', 'outgoing'] }, '$createdAt', null] } },
      incoming: {
        $push: {
          $cond: [{ $eq: ['$direction', 'incoming'] }, { at: '$createdAt', type: '$type', text: '$text', caption: '$caption' }, null]
        }
      }
    }
  },
  {
    $project: {
      pending: {
        $filter: {
          input: '$incoming',
          as: 'entry',
          cond: { $and: [{ $ne: ['$$entry', null] }, { $gt: ['$$entry.at', { $ifNull: ['$lastOutgoingAt', new Date(0)] }] }] }
        }
      }
    }
  },
  {
    $project: {
      count: { $size: '$pending' },
      oldestAt: { $arrayElemAt: ['$pending.at', 0] },
      messages: { $slice: ['$pending', -5] }
    }
  },
  { $match: { count: { $gt: 0 } } }
];

describe('buildAttentionPendingPipeline · una sola agregación para toda la pestaña', () => {
  it('con referencia → solo sus entrantes estrictamente después; cola vieja → todo su chat de los últimos 7 días (para hallar el último saliente)', () => {
    const references = [
      { waId: '525511111111', after: SINCE },
      { waId: '525522222222', after: null }
    ];
    expect(buildAttentionPendingPipeline({ references, now: NOW })).toStrictEqual([
      {
        $match: {
          $or: [
            { waId: '525511111111', direction: 'incoming', createdAt: { $gt: SINCE } },
            { waId: '525522222222', createdAt: { $gte: WINDOW_START } }
          ]
        }
      },
      ...AFTER_MATCH
    ]);
  });

  it('cola vieja que nunca recibió un saliente → sin saliente leído, la referencia es el inicio (cuentan todos)', () => {
    const [, , , filterStage] = buildAttentionPendingPipeline({ references: [{ waId: '525522222222', after: null }], now: NOW });
    expect(filterStage).toStrictEqual(AFTER_MATCH[2]);
  });
});
