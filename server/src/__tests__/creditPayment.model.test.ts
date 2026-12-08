// La cartera de cada crédito (models/CreditPayment.ts, spec-18 B1), sin BD: se lee el schema. Esperados desde spec-18:
// "Inventario B1": uno por crédito (`numeroCredito` único); "Bug de Tests": quitar un comprobante lo busca por su id en
// `applications` y en `history.applications`, con índice en esos campos.
import { describe, expect, it } from 'vitest';
import { CreditPayment } from '../models/CreditPayment.js';

const { schema } = CreditPayment;

describe('CreditPayment · schema', () => {
  it('uno por crédito: numeroCredito único', () => {
    expect(schema.path('numeroCredito').options.unique).toBe(true);
  });

  it.each([{ 'applications.proofId': 1 }, { 'history.applications.proofId': 1 }])('índice %j para encontrar dónde quedó un comprobante', (keys) => {
    expect(schema.indexes().map(([indexKeys]) => indexKeys)).toContainEqual(keys);
  });
});
