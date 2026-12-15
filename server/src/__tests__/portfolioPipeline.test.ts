// El orden de las 3 pestañas de la Cartera (services/portfolioPipeline.ts), sin BD. Esperados desde spec-21 "B
// corregida": antes del `$sort` se agrega el largo del número de crédito y se ordena por largo y luego por texto (que
// equivale al orden numérico: solo dígitos, sin ceros a la izquierda); el largo calculado se quita antes de salir.
// El orden por pestaña (fecha para atrasados y al corriente, nombre para "Vence hoy") viene de spec-18 ("Bordes de Tests" 4).
import type { PipelineStage } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { buildPortfolioPipeline } from '../services/portfolioPipeline.js';

const LENGTH = { $addFields: { numeroCreditoLength: { $strLenCP: '$numeroCredito' } } };
const WITHOUT_LENGTH = { $project: { numeroCreditoLength: 0 } };

describe('buildPortfolioPipeline · orden numérico del número de crédito en las 3 pestañas', () => {
  it.each([
    ['late', { dueDay: 1, numeroCreditoLength: 1, numeroCredito: 1 }],
    ['today', { creditName: 1, numeroCreditoLength: 1, numeroCredito: 1 }],
    ['current', { dueDay: 1, numeroCreditoLength: 1, numeroCredito: 1 }]
  ] as const)('pestaña %s → largo antes del $sort %j, y el largo no sale', (tab, sort) => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab, page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null });
    const facet = pipeline.at(-1);
    const items = [{ $match: { tab } }, LENGTH, { $sort: sort }, { $skip: 0 }, { $limit: 20 }, WITHOUT_LENGTH];
    items.forEach((stage, index) => expect(facet).toHaveProperty(['$facet', 'items', index], stage));
  });
});

// spec-37 (decisión 2 y "Bordes" (a)): "solo con comprobantes por revisar" filtra la página y su total por número de
// crédito; los conteos de las 3 pestañas y lo pendiente de los atrasados no dependen del filtro.
describe('buildPortfolioPipeline · solo los créditos con comprobantes por revisar', () => {
  it('filtra la página y el total, no los conteos de las pestañas ni lo pendiente', () => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: true, onlyCredits: ['000123', '000456'] });
    const inTab = { $match: { tab: 'late', numeroCredito: { $in: ['000123', '000456'] } } };
    const facet = pipeline.at(-1);
    expect(facet).toMatchObject({ $facet: { total: [inTab, { $count: 'count' }], tabCounts: [{ $group: { _id: '$tab', count: { $sum: 1 } } }] } });
    expect(facet).toHaveProperty(['$facet', 'items', 0], inTab);
    expect(facet).toHaveProperty(['$facet', 'latePending', 0], { $match: { tab: 'late' } });
  });

  it('sin filtro (null) → la pestaña sin número de crédito en el $match', () => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab: 'today', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null });
    expect(pipeline.at(-1)).toMatchObject({ $facet: { total: [{ $match: { tab: 'today' } }, { $count: 'count' }] } });
    expect(JSON.stringify(pipeline)).not.toContain('"$in":');
  });
});

// spec-40 (decisión 4 y punto 11): el último recordatorio de la Cartera de cada renglón sale en la MISMA lectura de la
// página: un $lookup por numeroCredito (localField/foreignField, sin $expr) a los mensajes, el más reciente, después
// del $skip/$limit (solo para los renglones de la página); sin recordatorio → null.
describe('buildPortfolioPipeline · el último recordatorio de cada renglón', () => {
  it('después del tope: $lookup por numeroCredito al más reciente (estatus, error y fecha) y lastReminder o null', () => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab: 'late', page: 2, pageSize: 10, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null });
    const facet = pipeline.at(-1);
    expect(facet).toHaveProperty(['$facet', 'items', 4], { $limit: 10 });
    expect(facet).toHaveProperty(['$facet', 'items', 6], {
      $lookup: {
        from: 'messages',
        localField: 'numeroCredito',
        foreignField: 'numeroCredito',
        pipeline: [
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { _id: 0, status: { $ifNull: ['$status', null] }, deliveryError: { $ifNull: ['$deliveryError', null] }, createdAt: 1 } }
        ],
        as: 'lastReminder'
      }
    });
    expect(facet).toHaveProperty(['$facet', 'items', 7], { $addFields: { lastReminder: { $ifNull: [{ $first: '$lastReminder' }, null] } } });
    // spec-42 (cambio declarado): después del último recordatorio va la racha (abajo); ya no es lo último.
    expect(facet).toHaveProperty(['$facet', 'items', 8]);
  });
});

// spec-42 (adición "la racha en la Cartera" y Bordes 5): la racha del perfil del piloto con el mismo número de crédito
// Y el mismo teléfono (H2 de spec-41: si se quedó con otro teléfono no sale), leída después del tope; exactamente un
// perfil → su racha, 0 o varios → null. spec-55 E3a (cambio declarado, "Bordes de E3a" 7): del mismo perfil sale su
// nivel, y del catálogo de niveles su nombre y su recompensa (null si no hay nivel o no está en el catálogo).
describe('buildPortfolioPipeline · la racha y el nivel de cada renglón (spec-42 y spec-55 E3a)', () => {
  it('después del último recordatorio: el perfil único (racha y nivel) y el nombre y la recompensa de su nivel; nada más después', () => {
    const facet = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null }).at(-1);
    const stages = [
      {
        $lookup: {
          from: 'clientecreditos',
          localField: 'numeroCredito',
          foreignField: 'numeroCredito',
          let: { waId: '$waId' },
          pipeline: [{ $match: { $expr: { $eq: ['$waId', '$$waId'] } } }, { $limit: 2 }, { $project: { _id: 0, racha: 1, nivel: 1 } }],
          as: 'pilotoProfiles'
        }
      },
      { $addFields: { pilotoProfile: { $cond: [{ $eq: [{ $size: '$pilotoProfiles' }, 1] }, { $first: '$pilotoProfiles' }, null] } } },
      { $addFields: { streak: { $ifNull: ['$pilotoProfile.racha', null] }, level: { $ifNull: ['$pilotoProfile.nivel', null] } } },
      {
        $lookup: {
          from: 'loyaltylevels',
          localField: 'level',
          foreignField: 'number',
          pipeline: [{ $limit: 1 }, { $project: { _id: 0, name: 1, reward: 1 } }],
          as: 'levelEntries'
        }
      },
      { $addFields: { levelName: { $ifNull: [{ $first: '$levelEntries.name' }, null] }, levelReward: { $ifNull: [{ $first: '$levelEntries.reward' }, null] } } },
      { $project: { levelEntries: 0 } },
      { $project: { pilotoProfiles: 0, pilotoProfile: 0 } }
    ];
    stages.forEach((stage, index) => expect(facet).toHaveProperty(['$facet', 'items', 8 + index], stage));
    expect(facet).not.toHaveProperty(['$facet', 'items', 8 + stages.length]);
  });
});

// spec-42 (punto 4, Bordes 4, punto 8 y P6): Renovaciones = créditos con avance y 2 pagos restantes o menos (0 incluido),
// ordenada por restantes; se cruza con las pestañas de fecha y cuenta aparte; un liquidado no tiene pestaña de fecha.
describe('buildPortfolioPipeline · Renovaciones y liquidados (spec-42)', () => {
  const RENEWALS = { remainingPayments: { $ne: null, $lte: 2 } };

  it('la pestaña renewals: sus renglones por restantes (≤ 2, con avance), los que menos tienen arriba', () => {
    const facet = buildPortfolioPipeline({ tab: 'renewals', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null }).at(-1);
    expect(facet).toHaveProperty(['$facet', 'items', 0], { $match: RENEWALS });
    expect(facet).toHaveProperty(['$facet', 'items', 2], { $sort: { remainingPayments: 1, numeroCreditoLength: 1, numeroCredito: 1 } });
  });

  it('el conteo de Renovaciones va aparte (cruzado: no quita a nadie de su pestaña de fecha)', () => {
    const facet = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null }).at(-1);
    expect(facet).toHaveProperty(['$facet', 'renewalCount'], [{ $match: RENEWALS }, { $count: 'count' }]);
    expect(facet).toHaveProperty(['$facet', 'tabCounts'], [{ $group: { _id: '$tab', count: { $sum: 1 } } }]);
  });

  it('cada renglón: un liquidado tiene la pestaña "settled" (antes que la de su fecha) y sus restantes salen del avance', () => {
    const stages = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-08', lastBusinessDay: '2026-12-08', withProofs: false, onlyCredits: null });
    const fields = Reflect.get(stages[3] ?? {}, '$addFields');
    expect(Reflect.get(fields, 'tab')).toHaveProperty(['$switch', 'branches', 0], { case: { $ne: [{ $ifNull: ['$settledAt', null] }, null] }, then: 'settled' });
    expect(Reflect.get(fields, 'remainingPayments')).toStrictEqual({ $ifNull: ['$progress.remainingPayments', null] });
  });
});

// spec-50 E4 (alcance del Arquitecto y Bordes 6): la pestaña de cada pago es la única copia de la regla. Liquidado →
// "settled"; anterior al último día hábil que no pasa de hoy → "late"; de ese día a hoy → "today"; si no, "current".
// Domingo 13/12/2026: el último día hábil es el viernes 11, así que el pago del viernes 11 sigue en "Hoy".
describe('buildPortfolioPipeline · la pestaña en días hábiles (spec-50 E4)', () => {
  it('domingo 13/12 con último día hábil el viernes 11 → late antes del 11, today del 11 al 13, si no current', () => {
    const stages = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-13', lastBusinessDay: '2026-12-11', withProofs: false, onlyCredits: null });
    expect(Reflect.get(Reflect.get(stages[3] ?? {}, '$addFields'), 'tab')).toStrictEqual({
      $switch: {
        branches: [
          { case: { $ne: [{ $ifNull: ['$settledAt', null] }, null] }, then: 'settled' },
          { case: { $lt: ['$dueDay', '2026-12-11'] }, then: 'late' },
          { case: { $lte: ['$dueDay', '2026-12-13'] }, then: 'today' }
        ],
        default: 'current'
      }
    });
  });
});
