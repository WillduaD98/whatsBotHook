// Si un teléfono tiene pagos atrasados en la Cartera (hasLatePayment, services/portfolio.service.ts, spec-35): la regla
// de la detección de morosos. Esperados desde "Confirmaciones pendientes de WD" 2 (confirmado: "pagos atrasados" son los
// de la pestaña "Atrasados" de la Cartera) y "Decisiones del inventario" (misma regla de la pestaña, sin copiarla; los
// dos formatos del teléfono). Frontera falsa: los modelos Credit y CreditPayment y config/env (valores de prueba).
// La regla de la pestaña ya la fijan portfolioPipeline.test.ts y portfolio.routes.test.ts; aquí: qué créditos se leen,
// que el "hoy" es el de México y que solo cuenta la pestaña "Atrasados". spec-50 E4 (WD 2026-12-12, respuesta (i)): el
// bloqueo de moroso sigue a "Atrasados" en días hábiles: pago el viernes 11/12/2026 → el sábado 12 y el domingo 13 el
// corte sigue en el viernes 11 (ese pago no es atrasado, no hay bloqueo); desde el lunes 14 el corte es el 14 (sí).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  creditDistinct: vi.fn((_field: string, _filter: object): Promise<string[]> => Promise.resolve([])),
  paymentAggregate: vi.fn((_pipeline: object[]): Promise<object[]> => Promise.resolve([]))
}));
vi.mock('../config/env.js', () => ({ env: { WHATSAPP_TOKEN: 'test-whatsapp-token', PHONE_NUMBER_ID: 'test-phone-number-id', GRAPH_VERSION: 'v0.0' } }));
vi.mock('../models/Credit.js', () => ({ Credit: { distinct: fakes.creditDistinct } }));
vi.mock('../models/CreditPayment.js', () => ({ CreditPayment: { aggregate: fakes.paymentAggregate } }));

import { hasLatePayment, readLateWaIds } from '../services/portfolio.service.js';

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

  it.each([
    ['sábado 12/12', '2026-12-12T12:00:00-06:00', '2026-12-11', '2026-12-12'],
    ['domingo 13/12', '2026-12-13T12:00:00-06:00', '2026-12-11', '2026-12-13'],
    ['lunes 14/12', '2026-12-14T12:00:00-06:00', '2026-12-14', '2026-12-14']
  ])('pago el viernes 11 visto el %s → atrasado antes del %s, "Hoy" hasta el %s', async (_label, now, lastBusinessDay, today) => {
    fakes.creditDistinct.mockResolvedValue(['000123']);
    await hasLatePayment({ waId: '525512345678', now: new Date(now) });
    const pipeline = JSON.stringify(fakes.paymentAggregate.mock.calls[0]?.[0]);
    expect(pipeline).toContain(`{"case":{"$lt":["$dueDay","${lastBusinessDay}"]},"then":"late"}`);
    expect(pipeline).toContain(`{"case":{"$lte":["$dueDay","${today}"]},"then":"today"}`);
  });
});

// spec-55 E2 ("Inventario de E2" y correcciones del Revisor): el gancho no sale a un teléfono con atraso en cualquiera de
// sus créditos; la misma regla de la pestaña que `hasLatePayment`, de una vez para todos los teléfonos candidatos.
describe('readLateWaIds · teléfonos con algo en "Atrasados" (spec-55 E2)', () => {
  it('sin teléfonos → conjunto vacío, sin leer nada', async () => {
    expect(await readLateWaIds({ waIds: [], now: NOW })).toStrictEqual(new Set());
    expect([fakes.creditDistinct.mock.calls.length, fakes.paymentAggregate.mock.calls.length]).toStrictEqual([0, 0]);
  });

  it('busca los créditos activos de todos (en sus dos formatos), toda la pestaña "Atrasados" sin tope, y regresa el teléfono en formato interno', async () => {
    fakes.creditDistinct.mockResolvedValue(['000123', '000456']);
    fakes.paymentAggregate.mockResolvedValue([
      { numeroCredito: '000123', tab: 'late', waId: '5215511110000' },
      { numeroCredito: '000456', tab: 'late', waId: null }
    ]);
    expect(await readLateWaIds({ waIds: ['525511110000', '525522220000'], now: NOW })).toStrictEqual(new Set(['525511110000']));
    expect(fakes.creditDistinct.mock.calls[0]?.[1]).toStrictEqual({
      waId: { $in: expect.arrayContaining(['525511110000', '5215511110000', '525522220000', '5215522220000']) }, activo: true
    });
    const [[pipeline = []]] = fakes.paymentAggregate.mock.calls;
    expect(pipeline.at(-1)).toStrictEqual({ $match: { tab: 'late' } });
    expect(JSON.stringify(pipeline)).toContain('{"case":{"$lt":["$dueDay","2026-12-09"]},"then":"late"}');
  });

  it('sin crédito activo → conjunto vacío, sin leer la Cartera', async () => {
    expect(await readLateWaIds({ waIds: ['525511110000'], now: NOW })).toStrictEqual(new Set());
    expect(fakes.paymentAggregate).not.toHaveBeenCalled();
  });
});
