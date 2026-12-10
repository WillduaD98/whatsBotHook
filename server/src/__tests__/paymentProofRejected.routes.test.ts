// Comprobante rechazado con botón de Atención personalizada (spec-19), por HTTP con el router real. Frontera falsa:
// setup/clientes.setup.ts y CreditPayment (helpers/creditPaymentMocks.ts). Esperados desde spec-19:
// - "Mensaje aprobado" y sus variantes (texto exacto; la fecha "lun 7 dic"), con UN botón de respuesta.
// - "Precisiones": el id del botón es `PROOF_REJECTED:<proofId>`. "Inventario" (1): `rejectedPaymentDay` se calcula
//   ANTES del `findByIdAndUpdate` y va en el mismo `$set` del rechazo; si falla, `null` con un warn sin PII. (4): el
//   título "Atención personal" (17 caracteres; confirmado por WD el 2026-12-10). "La fecha del pago" sale del pago al que se aplicó o
//   del que tocaba (spec-18).
// - "Hoy" (se conserva): primero la conversación sale de "comprobante en revisión" y luego sale el aviso; fuera de la
//   ventana de 24 h no sale y se registra; la revisión responde 200.
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as harness from './helpers/clienteModuleMocks.js';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { WAID } from './helpers/incomingMessageFixtures.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { patchProof } from './helpers/paymentProofRoutesHarness.js';
import './helpers/clienteQuietReset.js';

const { clienteMocks, testEnv } = harness;
const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
/** spec-40 (cambio declarado): la revisión escribe por id solo si el comprobante no está descartado (es final). */
const BY_ID = { _id: PROOF_ID, status: { $ne: 'descartado' } };
const BUTTON = [{ id: `PROOF_REJECTED:${PROOF_ID}`, title: 'Atención personal' }];
const PROOF_LEAN = {
  _id: new Types.ObjectId(PROOF_ID), waId: '5215512345678', numeroCredito: '000123', mediaUrl: '/uploads/x.jpg', mimeType: 'image/jpeg',
  status: 'pendiente', __v: 0, createdAt: new Date('2026-12-07T18:00:00.000Z'), updatedAt: new Date('2026-12-07T18:00:00.000Z')
};
const WITH_DAY = '❌ Tu comprobante del pago del lun 7 dic no pudo validarse.';
const WITHOUT_DAY = '❌ Tu comprobante de pago no pudo validarse.';
const CALL_TEL = 'Por favor llámanos hoy al 55 1234 5678, o toca el botón para recibir atención personalizada por aquí.';
const CALL_NO_TEL = 'Por favor llámanos hoy, o toca el botón para recibir atención personalizada por aquí.';

beforeEach(() => {
  board.resetCreditPaymentDb();
});

/** El comprobante pendiente se lee antes de rechazarlo y el rechazo devuelve el estado anterior. */
function givenPendingProof(): void {
  clienteMocks.paymentProofFindById.mockResolvedValue(PROOF_LEAN);
  clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
}

describe('rechazar → el aviso con el botón de Atención personalizada', () => {
  it.each([
    ['con pago ligado y teléfono', '2026-12-07', '55 1234 5678', `${WITH_DAY}\n${CALL_TEL}`],
    ['con pago ligado, sin teléfono', '2026-12-07', '', `${WITH_DAY}\n${CALL_NO_TEL}`],
    ['sin pago ligado, con teléfono', null, '55 1234 5678', `${WITHOUT_DAY}\n${CALL_TEL}`],
    ['sin pago ligado ni teléfono', null, '', `${WITHOUT_DAY}\n${CALL_NO_TEL}`]
  ])('%s → el texto aprobado y UN botón; el día va en el $set', async (_label, dueDay, tel, text) => {
    testEnv.CONTACTO_TEL = tel;
    givenPendingProof();
    if (dueDay) board.creditPaymentDb.manyLean.mockResolvedValue([{ numeroCredito: '000123', dueDay }]);

    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });

    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: dueDay } });
    expect(clienteMocks.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: text, buttons: BUTTON, senderPhoneNumberId: undefined }]]);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(clienteMocks.paymentProofFindById.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.paymentProofWriteById.mock.invocationCallOrder[0] ?? 0);
  });

  it('primero sale de la revisión; después el aviso', async () => {
    givenPendingProof();
    await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(clienteMocks.conversationUpdateOne.mock.calls[0]).toStrictEqual([
      { waId: WAID, stage: 'CLIENTE:comprobante_pendiente' },
      { $set: { stage: 'start', lastIntent: 'SALUDO' }, $unset: { 'slots.cliente': '' } }
    ]);
    expect(clienteMocks.conversationUpdateOne.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.sendButtons.mock.invocationCallOrder[0] ?? 0);
  });

  it('el comprobante ya estaba aplicado a un pago (cerrado) → la fecha de ESE pago', async () => {
    givenPendingProof();
    const closed = { dueDay: '2026-11-30', applications: [{ proofId: PROOF_ID }] };
    board.creditPaymentDb.foundLean.mockResolvedValueOnce({ dueDay: '2026-12-07', applications: [], history: [closed] });
    await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(board.creditPaymentDb.findOne.mock.calls[0]?.[0]).toStrictEqual({
      $or: [{ 'applications.proofId': PROOF_ID }, { 'history.applications.proofId': PROOF_ID }]
    });
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: '2026-11-30' } });
  });

  it('ya estaba rechazado → conserva el día guardado y no se vuelve a avisar', async () => {
    const rejected = { ...PROOF_LEAN, status: 'rechazado', rejectedPaymentDay: '2026-11-30' };
    clienteMocks.paymentProofFindById.mockResolvedValue(rejected);
    clienteMocks.paymentProofWriteById.mockResolvedValue(rejected);
    await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: '2026-11-30' } });
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });
});

describe('rechazar · fallas', () => {
  it('falla la lectura del pago → día null (aviso sin fecha), warn sin PII y 200', async () => {
    givenPendingProof();
    // Solo la primera lectura (la del día del pago); la del DTO, después del rechazo, responde normal.
    board.creditPaymentDb.manyLean.mockRejectedValueOnce(new Error('Mongo caído'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: null } });
    expect(clienteMocks.sendButtons.mock.calls[0]?.[0]?.bodyText).toContain(WITHOUT_DAY);
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toMatchObject([{ proofId: PROOF_ID }]);
    expect(JSON.stringify(warns)).not.toContain('5512345678');
  });

  it('falla la lectura del crédito del teléfono (parte del cálculo del día) → día null y 200', async () => {
    givenPendingProof();
    // Solo la primera lectura (la del cálculo del día, antes del rechazo).
    clienteMocks.creditAggregate.mockRejectedValueOnce(new Error('Mongo caído'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: null } });
  });

  it('el aviso no sale (fuera de las 24 h) → 200; se registra sin el teléfono', async () => {
    givenPendingProof();
    clienteMocks.sendButtons.mockRejectedValue(new Error('(#131047) Re-engagement message'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(200);
    expect(JSON.stringify(loggedLinesAt({ level: 'warn' }))).not.toContain('5512345678');
  });
});
