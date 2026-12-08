// Frontera falsa del modelo CreditPayment para los tests de la Cartera (spec-18 B1): `aggregate` (la pestaña y el
// renglón), `findOne().lean()` (el pago que toca) y `findOneAndUpdate().lean()` (la escritura con `revision`). El test
// lo monta con `vi.mock('../models/CreditPayment.js', …)`. Este archivo NO importa código de la app.
import { vi } from 'vitest';

/** Un `vi.fn` por lectura/escritura de CreditPayment. */
export const creditPaymentDb = {
  aggregate: vi.fn((_pipeline: object[]): Promise<object[]> => Promise.resolve([])),
  foundLean: vi.fn((): Promise<object | null> => Promise.resolve(null)),
  findOne: vi.fn((_filter: object) => ({ lean: creditPaymentDb.foundLean })),
  updatedLean: vi.fn((): Promise<object | null> => Promise.resolve(null)),
  findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: creditPaymentDb.updatedLean })),
  // El pago que toca de varios créditos a la vez (la línea de contexto de los comprobantes): `find({ $in }).lean()`.
  manyLean: vi.fn((): Promise<object[]> => Promise.resolve([])),
  find: vi.fn((_filter: object) => ({ lean: creditPaymentDb.manyLean }))
};

/** Módulo falso de models/CreditPayment.ts. */
export const fakeCreditPaymentModule = { CreditPayment: creditPaymentDb };

/** Cada caso arranca sin cartera. */
export function resetCreditPaymentDb(): void {
  for (const fake of Object.values(creditPaymentDb)) fake.mockClear();
  creditPaymentDb.aggregate.mockResolvedValue([]);
  creditPaymentDb.foundLean.mockResolvedValue(null);
  creditPaymentDb.updatedLean.mockResolvedValue(null);
  creditPaymentDb.manyLean.mockResolvedValue([]);
}
