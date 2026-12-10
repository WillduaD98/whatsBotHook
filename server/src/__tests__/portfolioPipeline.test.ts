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
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab, page: 1, pageSize: 20, q: '', today: '2026-12-08', withProofs: false, onlyCredits: null });
    const facet = pipeline.at(-1);
    expect(facet).toMatchObject({ $facet: { items: [{ $match: { tab } }, LENGTH, { $sort: sort }, { $skip: 0 }, { $limit: 20 }, WITHOUT_LENGTH] } });
  });
});

// spec-37 (decisión 2 y "Bordes" (a)): "solo con comprobantes por revisar" filtra la página y su total por número de
// crédito; los conteos de las 3 pestañas y lo pendiente de los atrasados no dependen del filtro.
describe('buildPortfolioPipeline · solo los créditos con comprobantes por revisar', () => {
  it('filtra la página y el total, no los conteos de las pestañas ni lo pendiente', () => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab: 'late', page: 1, pageSize: 20, q: '', today: '2026-12-08', withProofs: true, onlyCredits: ['000123', '000456'] });
    const inTab = { $match: { tab: 'late', numeroCredito: { $in: ['000123', '000456'] } } };
    const facet = pipeline.at(-1);
    expect(facet).toMatchObject({ $facet: { total: [inTab, { $count: 'count' }], tabCounts: [{ $group: { _id: '$tab', count: { $sum: 1 } } }] } });
    expect(facet).toHaveProperty(['$facet', 'items', 0], inTab);
    expect(facet).toHaveProperty(['$facet', 'latePending', 0], { $match: { tab: 'late' } });
  });

  it('sin filtro (null) → la pestaña sin número de crédito en el $match', () => {
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab: 'today', page: 1, pageSize: 20, q: '', today: '2026-12-08', withProofs: false, onlyCredits: null });
    expect(pipeline.at(-1)).toMatchObject({ $facet: { total: [{ $match: { tab: 'today' } }, { $count: 'count' }] } });
    expect(JSON.stringify(pipeline)).not.toContain('"$in":');
  });
});
