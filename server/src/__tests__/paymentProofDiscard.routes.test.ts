// "Descartar" un comprobante sin avisar (spec-40, Parte A): POST /api/payment-proofs/:id/discard y lo que eso le hace
// al PATCH de revisión, por HTTP con el router real. Frontera falsa: setup/clientes.setup.ts y CreditPayment
// (helpers/creditPaymentMocks.ts); controller, service y mappers corren reales. Esperados desde el spec (Parte A,
// "Decisiones con el inventario de Tests" 3, decisión 1 y la tabla de textos aprobada por WD):
// - solo un pendiente se descarta, en una sola escritura condicionada a `pendiente`: queda `descartado` con quién (del
//   token, nunca del body) y cuándo; no se le manda nada al cliente y no toca la cartera ni la racha;
// - validado, rechazado o regresado → 409 COMPROBANTE_NO_PENDIENTE "Este comprobante ya no está pendiente. Recarga la
//   lista."; no existe o id inválido → 404 COMPROBANTE_NO_ENCONTRADO; body con cualquier llave → 400; sin token → 401;
// - el descartado es final: un PATCH sobre él → el mismo 409; el PATCH no acepta `descartado` (su 400 de siempre).
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as harness from './helpers/clienteModuleMocks.js';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { parseJson } from './helpers/json.js';
import { discardProof, patchProof, PROOF_PANEL_USER } from './helpers/paymentProofRoutesHarness.js';
import './helpers/clienteQuietReset.js';

const { clienteMocks } = harness;
const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
const NOW = new Date('2026-12-10T18:00:00.000Z');
const NOT_PENDING = { message: 'Este comprobante ya no está pendiente. Recarga la lista.', code: 'COMPROBANTE_NO_PENDIENTE' };
const INVALID_STATUS = 'status debe ser uno de: pendiente, validado, rechazado, regresado_por_cliente';
const PROOF_LEAN = {
  _id: new Types.ObjectId(PROOF_ID), waId: '525512345678', numeroCredito: '000123', mediaUrl: '/uploads/x.jpg', mimeType: 'image/jpeg',
  status: 'pendiente', __v: 0, createdAt: new Date('2026-11-30T15:00:00.000Z'), updatedAt: new Date('2026-11-30T15:00:00.000Z')
};

beforeEach(() => {
  board.resetCreditPaymentDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

describe('POST /api/payment-proofs/:id/discard', () => {
  it('pendiente → 200 descartado con quién (del token) y cuándo; sin mensaje, sin cartera ni racha', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue({ ...PROOF_LEAN, status: 'descartado', discardedBy: PROOF_PANEL_USER, discardedAt: NOW });
    const res = await discardProof({ id: PROOF_ID });
    expect(res.status).toBe(200);
    expect(parseJson(res.text)).toMatchObject({ id: PROOF_ID, status: 'descartado', discardedBy: PROOF_PANEL_USER, discardedAt: '2026-12-10T18:00:00.000Z' });
    expect(clienteMocks.paymentProofWriteById.mock.calls).toStrictEqual([[
      { _id: PROOF_ID, status: 'pendiente' },
      { $set: { status: 'descartado', discardedBy: PROOF_PANEL_USER, discardedAt: NOW } },
      { returnDocument: 'after' }
    ]]);
    expect([clienteMocks.sendText.mock.calls, clienteMocks.sendButtons.mock.calls, clienteMocks.sendTemplate.mock.calls]).toStrictEqual([[], [], []]);
    expect([board.creditPaymentDb.findOne.mock.calls, board.creditPaymentDb.findOneAndUpdate.mock.calls]).toStrictEqual([[], []]);
  });

  it.each(['validado', 'rechazado', 'regresado_por_cliente', 'descartado'])('%s → 409 con el texto aprobado; no escribe nada más', async () => {
    clienteMocks.paymentProofExists.mockResolvedValue({ _id: PROOF_LEAN._id });
    const res = await discardProof({ id: PROOF_ID });
    expect([res.status, parseJson(res.text)]).toStrictEqual([409, NOT_PENDING]);
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'no existe', id: PROOF_ID },
    { label: 'id inválido', id: 'no-es-un-id' }
  ])('$label → 404 COMPROBANTE_NO_ENCONTRADO', async ({ id }) => {
    const res = await discardProof({ id });
    expect([res.status, parseJson(res.text).code]).toStrictEqual([404, 'COMPROBANTE_NO_ENCONTRADO']);
  });

  it.each([{ status: 'descartado' }, { discardedBy: 'otro-usuario' }, { motivo: 'x' }])('body %j → 400 sin escribir', async (body) => {
    const res = await discardProof({ id: PROOF_ID, body });
    expect(res.status).toBe(400);
    expect(clienteMocks.paymentProofWriteById).not.toHaveBeenCalled();
  });

  it('sin token → 401 sin escribir', async () => {
    const res = await discardProof({ id: PROOF_ID, withoutToken: true });
    expect(res.status).toBe(401);
    expect(clienteMocks.paymentProofWriteById).not.toHaveBeenCalled();
  });
});

describe('el descartado es final (PATCH de revisión)', () => {
  it('PATCH validar sobre un descartado → el mismo 409; no aplica a la cartera ni avisa', async () => {
    clienteMocks.paymentProofExists.mockResolvedValue({ _id: PROOF_LEAN._id });
    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 750 } });
    expect([res.status, parseJson(res.text)]).toStrictEqual([409, NOT_PENDING]);
    expect([board.creditPaymentDb.findOneAndUpdate.mock.calls, clienteMocks.sendText.mock.calls]).toStrictEqual([[], []]);
  });

  it('el PATCH no acepta "descartado" → su 400 de siempre, sin escribir', async () => {
    const res = await patchProof({ id: PROOF_ID, body: { status: 'descartado' } });
    expect([res.status, parseJson(res.text)]).toStrictEqual([400, { message: INVALID_STATUS }]);
    expect(clienteMocks.paymentProofWriteById).not.toHaveBeenCalled();
  });
});
