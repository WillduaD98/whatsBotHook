// Si un teléfono tiene pagos atrasados en la Cartera (hasLatePayment, services/portfolio.service.ts, spec-35): la regla
// de la detección de morosos. Esperados desde "Confirmaciones pendientes de WD" 2 (confirmado: "pagos atrasados" son los
// de la pestaña "Atrasados" de la Cartera) y "Decisiones del inventario" (misma regla de la pestaña, sin copiarla; los
// dos formatos del teléfono). Frontera falsa: los modelos Credit y CreditPayment y config/env (valores de prueba).
// La regla de la pestaña (vence antes de hoy en México) ya la fijan portfolioPipeline.test.ts y portfolio.routes.test.ts;
// aquí: qué créditos se leen, que el "hoy" es el de México y que solo cuenta la pestaña "Atrasados".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  creditDistinct: vi.fn((_field: string, _filter: object): Promise<string[]> => Promise.resolve([])),
  paymentAggregate: vi.fn((_pipeline: object[]): Promise<object[]> => Promise.resolve([]))
}));
vi.mock('../config/env.js', () => ({ env: { WHATSAPP_TOKEN: 'test-whatsapp-token', PHONE_NUMBER_ID: 'test-phone-number-id', GRAPH_VERSION: 'v0.0' } }));
vi.mock('../models/Credit.js', () => ({ Credit: { distinct: fakes.creditDistinct } }));
vi.mock('../models/CreditPayment.js', () => ({ CreditPayment: { aggregate: fakes.paymentAggregate } }));

import { hasLatePayment } from '../services/portfolio.service.js';

/** 23:30 del 9 de diciembre en México (ya 10 de diciembre en UTC). */
const NOW = new Date('2026-12-10T05:30:00.000Z');

beforeEach(() => {
  fakes.creditDistinct.mockReset();
  fakes.creditDistinct.mockResolvedValue([]);
  fakes.paymentAggregate.mockReset();
  fakes.paymentAggregate.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('hasLatePayment · detección de morosos', () => {
  it('sin crédito activo en ninguno de los dos formatos → false, sin leer la Cartera', async () => {
    expect(await hasLatePayment({ waId: '5215512345678', now: NOW })).toBe(false);
    expect(fakes.creditDistinct.mock.calls).toStrictEqual([['numeroCredito', { waId: { $in: ['525512345678', '5215512345678'] }, activo: true }]]);
    expect(fakes.paymentAggregate).not.toHaveBeenCalled();
  });

  it('con créditos activos → lee solo su Cartera, con "hoy" en México, y se queda con la pestaña "Atrasados" (uno basta)', async () => {
    fakes.creditDistinct.mockResolvedValue(['000123', '000456']);
    await hasLatePayment({ waId: '525512345678', now: NOW });
    const [[pipeline = []]] = fakes.paymentAggregate.mock.calls;
    expect(pipeline[0]).toStrictEqual({ $match: { numeroCredito: { $in: ['000123', '000456'] } } });
    expect(pipeline.slice(-2)).toStrictEqual([{ $match: { tab: 'late' } }, { $limit: 1 }]);
    expect(JSON.stringify(pipeline)).toContain('{"$lt":["$dueDay","2026-12-09"]}');
  });

  it.each([
    ['tiene un pago en "Atrasados"', [{ numeroCredito: '000123', tab: 'late' }], true],
    ['ninguno en "Atrasados"', [], false]
  ])('%s → %s', async (_label, rows, expected) => {
    fakes.creditDistinct.mockResolvedValue(['000123']);
    fakes.paymentAggregate.mockResolvedValue(rows);
    expect(await hasLatePayment({ waId: '525512345678', now: NOW })).toBe(expected);
  });
});
