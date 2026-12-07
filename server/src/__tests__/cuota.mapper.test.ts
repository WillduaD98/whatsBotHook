// Tests de la cuota semanal estimada (método flat al 2.5% semanal).
// Los esperados salen de la tabla real del negocio: $5,000 → 4 sem = $5,500 · 8 = $6,000 · 12 = $6,500 · 16 = $7,000 en total.
import { describe, it, expect } from 'vitest';
import { calculateWeeklyPayment } from '../mappers/cuota.mapper';
import { round2 } from '../utils/money';
import type { PlazoSemanas } from '../shared/clienteCredito.constants';

describe('calculateWeeklyPayment', () => {
  const tablaDelNegocio: Array<[PlazoSemanas, number]> = [
    [4, 5500],
    [8, 6000],
    [12, 6500],
    [16, 7000]
  ];

  it.each(tablaDelNegocio)('$5,000 a %i semanas: cuota = total de la tabla ($%i) / semanas', (plazoSemanas, totalTabla) => {
    expect(calculateWeeklyPayment({ amount: 5000, termWeeks: plazoSemanas, weeklyRate: 0.025 })).toBe(round2(totalTabla / plazoSemanas));
  });

  it('ejemplo del spec: $8,000 a 8 semanas → $1,200/semana', () => {
    expect(calculateWeeklyPayment({ amount: 8000, termWeeks: 8, weeklyRate: 0.025 })).toBe(1200);
  });

  it('cuota que no cierra en centavos se redondea: $5,000 a 12 semanas → 6,500 / 12 = 541.67', () => {
    expect(calculateWeeklyPayment({ amount: 5000, termWeeks: 12, weeklyRate: 0.025 })).toBe(541.67);
  });

  it('sin tasa, la cuota es solo el monto entre las semanas', () => {
    expect(calculateWeeklyPayment({ amount: 6000, termWeeks: 4, weeklyRate: 0 })).toBe(1500);
  });
});

