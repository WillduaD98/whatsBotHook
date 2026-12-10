// Un crédito liquidado en la Cartera (spec-42, P6 y "Precisiones para Tests" 2): no recibe pagos ni cambios de monto
// ni recordatorios, por HTTP con el router real. Frontera falsa: setup/clientes.setup.ts y CreditPayment
// (helpers/creditPaymentMocks.ts); controller, services y mappers corren reales. Esperado literal (texto aprobado):
// 409 { message: "Este crédito ya está liquidado.", code: "CREDITO_LIQUIDADO" }, sin escribir ni mandar nada.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m, savedMessages } from './helpers/clienteModuleMocks.js';
import { portfolioRequest } from './helpers/portfolioRoutesHarness.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-08T18:00:00.000Z');
const NUMERO = '000123';
const SETTLED_AT = new Date('2026-12-07T18:00:00.000Z');
const SETTLED_ERROR = { message: 'Este crédito ya está liquidado.', code: 'CREDITO_LIQUIDADO' };
const CREDIT = { numeroCredito: NUMERO, nombre: 'Ana Ruiz', clabe: '012345678901234567', referencia: 'REF-0042', activo: true, waId: '525512345678' };
/** El último pago (8 de 8), cubierto el 07/12 y liquidado: se queda como el que toca (P6). */
const SETTLED = {
  _id: new Types.ObjectId(), numeroCredito: NUMERO, revision: 3, scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 750, amountChanges: [], history: [], shortfall: null, streakEffects: [],
  applications: [{ kind: 'PHYSICAL', proofId: null, amount: 750, paidOn: '2026-12-07', onTime: true, by: 'ana', at: SETTLED_AT }],
  progressBase: { totalPayments: 8, paymentsMade: 7, balance: 750, loadedAt: new Date('2026-12-01T18:00:00.000Z') },
  settledAt: SETTLED_AT, updatedAt: SETTLED_AT
};

beforeEach(() => {
  resetCreditPaymentDb();
  db.foundLean.mockResolvedValue(SETTLED);
  m.creditFindOne.mockResolvedValue(CREDIT);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('un crédito liquidado no recibe acciones de la Cartera', () => {
  it.each([
    { label: 'Pago físico', method: 'POST' as const, path: `/portfolio/${NUMERO}/physical-payment`, json: { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 100 } },
    { label: 'Actualizar monto', method: 'PATCH' as const, path: `/portfolio/${NUMERO}/amount`, json: { dueDay: '2026-12-07', amount: 900 } },
    { label: 'Recordatorio', method: 'POST' as const, path: `/portfolio/${NUMERO}/reminder`, json: { dueDay: '2026-12-07' } }
  ])('$label → 409 CREDITO_LIQUIDADO con su texto; no escribe ni manda', async ({ method, path, json }) => {
    const result = await portfolioRequest({ method, path, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, SETTLED_ERROR]);
    expect([db.findOneAndUpdate.mock.calls, m.sendTemplate.mock.calls, savedMessages()]).toStrictEqual([[], [], []]);
  });
});
