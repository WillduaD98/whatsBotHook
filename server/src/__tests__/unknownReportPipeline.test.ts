// Las 2 consultas del reporte de "no te entendí" (services/unknownReportPipeline.ts, spec-23 paso 1), sin BD.
// Esperados desde spec-23: "Paso 1" (fuente: los salientes con UNKNOWN_INTENT_TEXT y los del 3.º, y el entrante
// anterior de esa conversación; solo lectura, sin waId en la salida); "Decisiones" (inventario: texto exacto y prefijo,
// `$lookup` al entrante anterior; 3: ventana de 10 min, 600 000 ms literal; 4: `--since`); "Precisiones" (a): días en
// hora de México; (c) cliente = tiene un Credit (`$lookup` a credits por waId).
import { describe, expect, it } from 'vitest';
import { buildIncomingTextDaysPipeline, buildUnknownReplyPipeline } from '../services/unknownReportPipeline.js';

const UNKNOWN = 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇';
const MEXICO_DAY = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'America/Mexico_City' } };
const SINCE = new Date('2026-12-01T06:00:00.000Z');

describe('buildUnknownReplyPipeline · cada "no te entendí" con su entrante anterior', () => {
  const pipeline = buildUnknownReplyPipeline({ since: null });

  it('salientes con el texto exacto de "no te entendí" o que empiezan con el del 3.º, más recientes primero', () => {
    const [match, sort] = pipeline;
    expect(match).toMatchObject({ $match: { direction: 'outgoing', $or: [{ text: UNKNOWN }, { text: expect.any(RegExp) }] } });
    expect(sort).toStrictEqual({ $sort: { createdAt: -1 } });
  });

  it.each([
    ['el 3.º con teléfono', 'Parece que no te estoy entendiendo 🙏 Puedes llamarnos al 477 123 4567, o pedir atención personalizada aquí mismo.', true],
    ['el 3.º sin teléfono', 'Parece que no te estoy entendiendo 🙏 Puedes pedir atención personalizada aquí mismo.', true],
    ['otro texto que lo contiene sin empezar con él', 'Hola. Parece que no te estoy entendiendo 🙏', false],
    ['"no te entendí"', UNKNOWN, false]
  ])('el prefijo del 3.º · %s → %j', (_label, text, matches) => {
    const prefix = Reflect.get(Reflect.get(pipeline[0] ?? {}, '$match'), '$or')[1].text;
    expect(prefix instanceof RegExp && prefix.test(text)).toBe(matches);
  });

  it('el entrante anterior del mismo teléfono en los 10 min antes (600 000 ms), el más reciente, solo tipo y texto', () => {
    expect(pipeline[2]).toStrictEqual({
      $lookup: {
        from: 'messages',
        let: { waId: '$waId', at: '$createdAt' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$waId', '$$waId'] },
                  { $eq: ['$direction', 'incoming'] },
                  { $lt: ['$createdAt', '$$at'] },
                  { $gte: ['$createdAt', { $subtract: ['$$at', 600_000] }] }
                ]
              }
            }
          },
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { _id: 0, type: 1, text: 1 } }
        ],
        as: 'incoming'
      }
    });
  });

  it('cliente = tiene un crédito con ese waId ($lookup a credits)', () => {
    expect(pipeline[3]).toStrictEqual({
      $lookup: {
        from: 'credits',
        let: { waId: '$waId' },
        pipeline: [{ $match: { $expr: { $eq: ['$waId', '$$waId'] } } }, { $limit: 1 }, { $project: { _id: 1 } }],
        as: 'credit'
      }
    });
  });

  it('la salida: el día de México, si fue el 3.º, el entrante y si es cliente; sin _id ni waId', () => {
    expect(pipeline[4]).toStrictEqual({
      $project: {
        _id: 0,
        day: MEXICO_DAY,
        escalated: { $ne: ['$text', UNKNOWN] },
        incomingType: { $ifNull: [{ $arrayElemAt: ['$incoming.type', 0] }, null] },
        incomingText: { $ifNull: [{ $arrayElemAt: ['$incoming.text', 0] }, null] },
        isClient: { $gt: [{ $size: '$credit' }, 0] }
      }
    });
    expect(pipeline).toHaveLength(5);
    expect(JSON.stringify(pipeline[4])).not.toContain('"waId"');
  });

  it('--since → solo desde ese momento', () => {
    expect(buildUnknownReplyPipeline({ since: SINCE })[0]).toMatchObject({ $match: { direction: 'outgoing', createdAt: { $gte: SINCE } } });
  });
});

describe('buildIncomingTextDaysPipeline · entrantes de texto por día de México', () => {
  it.each([
    [null, { direction: 'incoming', type: 'text' }],
    [SINCE, { direction: 'incoming', type: 'text', createdAt: { $gte: SINCE } }]
  ])('since %j → filtro %j y conteo por día', (since, filter) => {
    expect(buildIncomingTextDaysPipeline({ since })).toStrictEqual([{ $match: filter }, { $group: { _id: MEXICO_DAY, count: { $sum: 1 } } }]);
  });
});
