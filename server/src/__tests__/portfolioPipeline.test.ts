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
    const pipeline: PipelineStage[] = buildPortfolioPipeline({ tab, page: 1, pageSize: 20, q: '', today: '2026-12-08' });
    const facet = pipeline.at(-1);
    expect(facet).toMatchObject({ $facet: { items: [{ $match: { tab } }, LENGTH, { $sort: sort }, { $skip: 0 }, { $limit: 20 }, WITHOUT_LENGTH] } });
  });
});
