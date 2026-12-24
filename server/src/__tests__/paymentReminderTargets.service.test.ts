// Lecturas del barrido de recordatorios de pago (spec-50 E3, services/paymentReminderTargets.service.ts). Frontera: los
// modelos CreditPayment y PaymentProof y los bloqueos (contactBlock.service). Esperados literales del spec (Bordes 5,
// Q3, M1, "PAYMENT_REMINDER_LOOKAHEAD_DAYS" = 14):
// - pagos sin liquidar con día de pago hasta 14 días después de hoy (los atrasados entran todos);
// - el comprobante que cancela las 18:00: de ese crédito o de las 2 formas del teléfono (52 y 521), en pendiente,
//   validado o regresado por el cliente (rechazado y descartado no cuentan), de las 00:00 de México hasta ahora;
// - un número con un bloqueo activo está bloqueado;
// - el comprobante que apaga los avisos de atraso: de ese crédito o de las 2 formas del teléfono, solo en pendiente
//   (esperando validación), sin importar cuándo llegó (WD, 2026-12-24).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  paymentsLean: vi.fn((): Promise<object[]> => Promise.resolve([])),
  paymentFind: vi.fn((_filter: object) => ({ lean: fakes.paymentsLean })),
  proofExists: vi.fn((_filter: object): Promise<object | null> => Promise.resolve(null)),
  readActiveBlocks: vi.fn((_input: object): Promise<object[]> => Promise.resolve([]))
}));
vi.mock('../models/CreditPayment.js', () => ({ CreditPayment: { find: fakes.paymentFind } }));
vi.mock('../models/PaymentProof.js', () => ({ PaymentProof: { exists: fakes.proofExists } }));
vi.mock('../services/contactBlock.service.js', () => ({ readActiveBlocks: fakes.readActiveBlocks }));

import { hasProofInReview, hasProofToday, isBlockedContact, readUnsettledPayments } from '../services/paymentReminderTargets.service.js';

const NOW = new Date('2026-12-16T18:00:00-06:00');

beforeEach(() => {
  for (const fake of Object.values(fakes)) fake.mockClear();
});

describe('readUnsettledPayments', () => {
  it('sin liquidar y con día de pago hasta 14 días después (16 → 30 de diciembre)', async () => {
    await readUnsettledPayments({ day: '2026-12-16' });
    expect(fakes.paymentFind.mock.calls).toStrictEqual([[{ settledAt: null, dueDay: { $lte: '2026-12-30' } }]]);
  });
});

describe('hasProofToday', () => {
  it('busca por el crédito o las 2 formas del teléfono, en los estados que cancelan, de las 00:00 de México a ahora', async () => {
    await hasProofToday({ numeroCredito: '000123', waId: '525512345678', now: NOW });
    // toEqual: el inicio del día lo da date-fns/tz como su propia clase de fecha (mismo instante).
    expect(fakes.proofExists.mock.calls).toEqual([[{
      $or: [{ numeroCredito: '000123' }, { waId: { $in: ['525512345678', '5215512345678'] } }],
      status: { $in: ['pendiente', 'validado', 'regresado_por_cliente'] },
      createdAt: { $gte: new Date('2026-12-16T00:00:00-06:00'), $lte: NOW }
    }]]);
  });

  it('encontró uno → true; ninguno → false', async () => {
    fakes.proofExists.mockResolvedValueOnce({ _id: 'p1' });
    const found = await hasProofToday({ numeroCredito: '000123', waId: '525512345678', now: NOW });
    const none = await hasProofToday({ numeroCredito: '000123', waId: '525512345678', now: NOW });
    expect([found, none]).toStrictEqual([true, false]);
  });
});

describe('hasProofInReview', () => {
  it('busca por el crédito o las 2 formas del teléfono, solo en pendiente, sin límite de fecha', async () => {
    await hasProofInReview({ numeroCredito: '000123', waId: '525512345678' });
    expect(fakes.proofExists.mock.calls).toStrictEqual([[{
      $or: [{ numeroCredito: '000123' }, { waId: { $in: ['525512345678', '5215512345678'] } }],
      status: 'pendiente'
    }]]);
  });

  it('encontró uno → true; ninguno → false', async () => {
    fakes.proofExists.mockResolvedValueOnce({ _id: 'p1' });
    const found = await hasProofInReview({ numeroCredito: '000123', waId: '525512345678' });
    const none = await hasProofInReview({ numeroCredito: '000123', waId: '525512345678' });
    expect([found, none]).toStrictEqual([true, false]);
  });
});

describe('isBlockedContact', () => {
  it('con un bloqueo activo → true; sin bloqueos → false', async () => {
    fakes.readActiveBlocks.mockResolvedValueOnce([{ waId: '525512345678' }]);
    const blocked = await isBlockedContact({ waId: '525512345678' });
    const free = await isBlockedContact({ waId: '525512345678' });
    expect([blocked, free, fakes.readActiveBlocks.mock.calls[0]]).toStrictEqual([true, false, [{ waIds: ['525512345678'] }]]);
  });
});
