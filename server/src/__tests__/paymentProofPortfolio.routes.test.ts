// Comprobantes y cartera (spec-18 B1): lo que la revisión de un comprobante le hace al pago que toca de su crédito, por
// HTTP con el router real. Frontera falsa: setup/clientes.setup.ts y CreditPayment (helpers/creditPaymentMocks.ts);
// controller, services y mappers corren reales. Esperados desde spec-18:
// - "Aprobación": al validar, el monto se aplica solo al pago que toca del crédito ligado (por el número del comprobante
//   o por el del teléfono); el listado suma la línea de contexto ("Pago del {fecha} · toca $ · pendiente $"); sin
//   crédito ligado se valida como hoy; un rechazado no aplica nada.
// - "Quién validó": el actor sale del token, nunca del cuerpo. Regla 4 y "Precisiones": a tiempo si llegó (createdAt)
//   en el día de su fecha en hora de México. Decisión 6: si falla la cartera, 200 y un warn con el id, sin PII.
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as harness from './helpers/clienteModuleMocks.js';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { parseJson } from './helpers/json.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { getProofs, patchProof, PROOF_PANEL_USER } from './helpers/paymentProofRoutesHarness.js';
import './helpers/clienteQuietReset.js';

const { clienteMocks } = harness;
const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
/** Llegó el lunes 07/12/2026 a las 23:30 de México (05:30 UTC del martes): a tiempo para el pago de ese día. */
const ARRIVED = new Date('2026-12-08T05:30:00.000Z');
const PROOF_LEAN = {
  _id: new Types.ObjectId(PROOF_ID), waId: '5215512345678', numeroCredito: '000123', mediaUrl: '/uploads/x.jpg', mimeType: 'image/jpeg',
  status: 'pendiente', __v: 0, createdAt: ARRIVED, updatedAt: ARRIVED
};
const PAYMENT = {
  _id: new Types.ObjectId(), numeroCredito: '000123', scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750, currentAmount: null,
  amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, revision: 4, updatedAt: ARRIVED
};

beforeEach(() => {
  board.resetCreditPaymentDb();
});

describe('GET /api/payment-proofs · la línea de contexto', () => {
  // spec-37 (cambio declarado): la lista ya no se pide sin parámetro; aquí, los de un crédito de la Cartera. El
  // esperado de duePayment no cambia; el comprobante de otro teléfono sin crédito ya no es de este crédito.
  it('comprobante con crédito en cartera → duePayment { día, lo que toca, pendiente }; una lectura del pago por página', async () => {
    clienteMocks.creditPhonesLean.mockResolvedValue([{ waId: '525512345678' }]);
    clienteMocks.paymentProofLean.mockResolvedValue([PROOF_LEAN]);
    board.creditPaymentDb.distinct.mockResolvedValue(['000123']);
    board.creditPaymentDb.manyLean.mockResolvedValue([{ ...PAYMENT, currentAmount: 900, appliedTotal: 300 }]);
    const body = parseJson(await getProofs({ query: 'numeroCredito=000123' }).then((res) => res.text));
    expect(body).toMatchObject({ items: [{ duePayment: { dueDay: '2026-12-07', amountDue: 900, pending: 600 } }] });
    const dueReads = board.creditPaymentDb.find.mock.calls.filter(([filter]) => !('$or' in filter));
    expect(dueReads).toStrictEqual([[{ numeroCredito: { $in: ['000123'] } }]]);
  });

  it('comprobante sin crédito con cartera ("Sin crédito ligado") → duePayment null', async () => {
    clienteMocks.paymentProofLean.mockResolvedValue([{ ...PROOF_LEAN, numeroCredito: null, waId: '525598765432' }]);
    const body = parseJson(await getProofs({ query: 'unlinked=true' }).then((res) => res.text));
    expect(body).toMatchObject({ items: [{ duePayment: null }] });
  });
});

describe('PATCH /api/payment-proofs/:id · aplicar a la cartera', () => {
  it('validar → se aplica al pago que toca, a tiempo, con el usuario del token (no el del cuerpo); escritura condicionada', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    board.creditPaymentDb.foundLean.mockResolvedValue(PAYMENT);
    board.creditPaymentDb.updatedLean.mockResolvedValue({ ...PAYMENT, revision: 5 });

    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 300, username: 'otro-usuario' } });

    expect(res.status).toBe(200);
    expect(board.creditPaymentDb.findOne).toHaveBeenCalledWith({ numeroCredito: '000123' });
    const [[filter, update]] = board.creditPaymentDb.findOneAndUpdate.mock.calls;
    expect(filter).toStrictEqual({ _id: PAYMENT._id, revision: 4 });
    expect(update).toMatchObject({
      $set: { appliedTotal: 300, applications: [{ kind: 'PROOF', proofId: PROOF_ID, amount: 300, paidOn: '2026-12-07', onTime: true, by: PROOF_PANEL_USER }] },
      $inc: { revision: 1 }
    });
  });

  it('rechazar uno pendiente → no aplica nada a la cartera', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    board.creditPaymentDb.foundLean.mockResolvedValue(PAYMENT);
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(200);
    expect(board.creditPaymentDb.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('sin crédito ligado (sin cartera) → se valida como hoy; nada se escribe en la cartera', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 300 } });
    expect(res.status).toBe(200);
    expect(board.creditPaymentDb.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('falla la cartera → 200 igual; warn con el id del comprobante, sin teléfono ni monto', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    board.creditPaymentDb.foundLean.mockRejectedValue(new Error('Mongo caído'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 300 } });
    expect(res.status).toBe(200);
    const warns = loggedLinesAt({ level: 'warn' }).filter((line) => line.module === 'creditPayment');
    expect(warns).toMatchObject([{ proofId: PROOF_ID }]);
    expect(JSON.stringify(warns)).not.toContain('5512345678');
  });
});

// spec-42 (P6 y "Precisiones para Tests" 2): validar un comprobante cuyo crédito (el primero ligado con cartera) ya
// está liquidado → 409 CREDITO_LIQUIDADO ANTES de guardar: el comprobante sigue pendiente. Rechazarlo sí se permite.
describe('PATCH /api/payment-proofs/:id · el crédito ya está liquidado (spec-42)', () => {
  const SETTLED_AT = new Date('2026-12-07T18:00:00.000Z');

  beforeEach(() => {
    clienteMocks.paymentProofFindById.mockResolvedValue(PROOF_LEAN);
    board.creditPaymentDb.manyLean.mockResolvedValue([{ numeroCredito: '000123', settledAt: SETTLED_AT }]);
  });

  it('validar → 409 "Este crédito ya está liquidado." y el comprobante no se guarda (sigue pendiente); no se avisa', async () => {
    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 750 } });
    expect([res.status, parseJson(res.text)]).toStrictEqual([409, { message: 'Este crédito ya está liquidado.', code: 'CREDITO_LIQUIDADO' }]);
    expect([clienteMocks.paymentProofWriteById.mock.calls, clienteMocks.sendText.mock.calls, board.creditPaymentDb.findOneAndUpdate.mock.calls]).toStrictEqual([[], [], []]);
  });

  it('rechazar sí se permite: se guarda el rechazo', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledTimes(1);
  });
});
