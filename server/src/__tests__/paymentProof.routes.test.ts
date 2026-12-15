// Tests de PATCH /api/payment-proofs/:id (spec-05 E4): handlers delgados → service → mappers, de punta a punta por
// HTTP. La lista (GET) va en paymentProofList.routes.test.ts (spec-37). Reglas:
// - Revisión: solo `status` y `monto` del body. Validar exige monto número > 0 (texto "1500" no). Un id que no es de un
//   comprobante → 404 (antes, un id inválido daba 500: cambio declarado). Se guarda en una sola operación y solo se
//   escribe el monto al validar.
// - Aviso al cliente: SOLO si el estado cambió a validado o rechazado. Antes de avisar, su conversación sale de
//   "comprobante en revisión". Si el aviso falla, se registra y la respuesta sigue siendo 200.
// - spec-18 "Quién validó": las rutas van con asyncHandler; los 400 y 404 se conservan y el 500 sale con el mensaje
//   seguro del errorHandler. La cartera (el pago que toca y aplicar/restar) va en paymentProofPortfolio.routes.test.ts.
// Router real (requireAuth incluido). Frontera aislada: setup/clientes.setup.ts y CreditPayment (spec-18).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as harness from './helpers/clienteModuleMocks.js';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { WAID } from './helpers/incomingMessageFixtures.js';
import { parseJson } from './helpers/json.js';
import { patchProof } from './helpers/paymentProofRoutesHarness.js';

const { clienteMocks, OUT_IDS, savedMessages, testEnv } = harness;

const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
/** spec-40 (cambio declarado): la revisión escribe por id solo si el comprobante no está descartado (es final). */
const BY_ID = { _id: PROOF_ID, status: { $ne: 'descartado' } };
const CREATED_AT = new Date('2026-11-30T15:00:00.000Z');
const INVALID_STATUS = 'status debe ser uno de: pendiente, validado, rechazado, regresado_por_cliente';
const INVALID_MONTO = 'monto es obligatorio al validar y debe ser un número mayor que 0';
const VALIDATED_TEXT = '✅ Tu comprobante de pago fue validado por $1,500. ¡Gracias!';
const CONTACTO_TEL = '55 1234 5678';

/** Comprobante como sale de BD (con los campos internos que el DTO no expone). */
const PROOF_LEAN = {
  _id: new Types.ObjectId(PROOF_ID),
  waId: '5215512345678',
  numeroCredito: '000123',
  mediaUrl: '/uploads/525512345678-1-img.jpg',
  mimeType: 'image/jpeg',
  status: 'pendiente',
  monto: 900,
  __v: 0,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT
};

beforeEach(() => {
  harness.resetClienteMocks();
  board.resetCreditPaymentDb();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PATCH /api/payment-proofs/:id · 400 y 404', () => {
  it.each([
    [{ status: 'aprobado' }, INVALID_STATUS],
    [{}, INVALID_STATUS],
    [{ status: 'validado' }, INVALID_MONTO],
    [{ status: 'validado', monto: '1500' }, INVALID_MONTO],
    [{ status: 'validado', monto: 0 }, INVALID_MONTO],
    [{ status: 'validado', monto: -5 }, INVALID_MONTO]
  ])('body %j → 400 %j sin tocar BD', async (body, message) => {
    const res = await patchProof({ id: PROOF_ID, body });
    expect(res.status).toBe(400);
    expect(parseJson(res.text)).toStrictEqual({ message });
    expect(clienteMocks.paymentProofWriteById).not.toHaveBeenCalled();
  });

  it('id que no es ObjectId → 404 sin tocar BD (antes 500; cambio declarado en E4)', async () => {
    const res = await patchProof({ id: 'no-es-un-id', body: { status: 'rechazado' } });
    expect(res.status).toBe(404);
    expect(parseJson(res.text)).toStrictEqual({ message: 'Comprobante no encontrado' });
    expect(clienteMocks.paymentProofWriteById).not.toHaveBeenCalled();
  });

  it('id válido que no existe → 404 y sin aviso', async () => {
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(404);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/payment-proofs/:id · revisión y aviso', () => {
  it('validar con monto → se guarda status + monto en una sola operación; sale de la espera y luego el aviso; 200 con el DTO', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);

    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 1500, waId: 'no-se-usa' } });

    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'validado', monto: 1500 } });
    expect(clienteMocks.conversationUpdateOne).toHaveBeenCalledWith(
      { waId: WAID, stage: 'CLIENTE:comprobante_pendiente' },
      { $set: { stage: 'start', lastIntent: 'SALUDO' }, $unset: { 'slots.cliente': '' } }
    );
    expect(clienteMocks.sendText.mock.calls).toEqual([[{ to: WAID, text: VALIDATED_TEXT }]]);
    expect(clienteMocks.conversationUpdateOne.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.sendText.mock.invocationCallOrder[0]);
    expect(savedMessages()).toMatchObject([{ waId: WAID, text: VALIDATED_TEXT, messageId: OUT_IDS.text }]);
    expect(res.status).toBe(200);
    expect(parseJson(res.text)).toStrictEqual({
      id: PROOF_ID,
      waId: '5215512345678',
      numeroCredito: '000123',
      mediaUrl: PROOF_LEAN.mediaUrl,
      mimeType: 'image/jpeg',
      status: 'validado',
      // spec-37 "Aprobado" 1 (cambio declarado): el panel muestra el monto del comprobante.
      monto: 1500,
      // spec-40 (cambio declarado): quién y cuándo lo descartó; null si no se descartó.
      discardedBy: null,
      discardedAt: null,
      createdAt: '2026-11-30T15:00:00.000Z',
      creditName: null,
      creditNumber: null,
      duePayment: null,
      // spec-56 E1c punto 8 (cambio declarado): a qué crédito quedó ligado (el primero con cartera); aquí ninguno.
      linkedCredit: null
    });
  });

  // spec-19: el aviso del rechazo (texto, variantes y botón) se fija en paymentProofRejected.routes.test.ts.
  it('rechazar → se guarda el status y el día de su pago (aquí sin pago: null); el monto del body se ignora; un aviso', async () => {
    testEnv.CONTACTO_TEL = CONTACTO_TEL;
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);

    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado', monto: 1500 } });

    expect(clienteMocks.paymentProofWriteById).toHaveBeenCalledWith(BY_ID, { $set: { status: 'rechazado', rejectedPaymentDay: null } });
    expect(clienteMocks.sendButtons).toHaveBeenCalledTimes(1);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
  });

  // Línea base de spec-18 ("Hoy"): no hay cartera. Validar o rechazar solo cambia el comprobante (no toca créditos; el
  // crédito solo se LEE para el DTO, spec-16), y pasar un validado a rechazado no regresa ni borra su monto.
  it.each([
    ['validar con monto', 'pendiente', { status: 'validado', monto: 750 }, { status: 'validado', monto: 750 }],
    ['rechazar uno ya validado', 'validado', { status: 'rechazado' }, { status: 'rechazado', rejectedPaymentDay: null }]
  ])('%s → solo $set del comprobante; nada se escribe en créditos', async (_label, previousStatus, body, set) => {
    clienteMocks.paymentProofWriteById.mockResolvedValue({ ...PROOF_LEAN, status: previousStatus });
    const res = await patchProof({ id: PROOF_ID, body });
    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofWriteById.mock.calls).toStrictEqual([[BY_ID, { $set: set }]]);
    // spec-56 E1c (lectura nueva declarada): el comprobante ahora LEE la traducción de su número (Credit.find); lo que
    // cuida este caso es que no se ESCRIBE nada en créditos.
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
    expect(clienteMocks.creditUpdateOne).not.toHaveBeenCalled();
  });

  it.each([
    ['validar uno ya validado', 'validado', { status: 'validado', monto: 1500 }],
    ['rechazar uno ya rechazado', 'rechazado', { status: 'rechazado' }],
    ['regresarlo a pendiente', 'rechazado', { status: 'pendiente' }],
    ['marcarlo regresado_por_cliente', 'pendiente', { status: 'regresado_por_cliente' }]
  ])('%s → 200 sin aviso ni cambios a la conversación', async (_label, previousStatus, body) => {
    clienteMocks.paymentProofWriteById.mockResolvedValue({ ...PROOF_LEAN, status: previousStatus });
    const res = await patchProof({ id: PROOF_ID, body });
    expect(res.status).toBe(200);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(clienteMocks.conversationUpdateOne).not.toHaveBeenCalled();
  });

  it('si el aviso falla (p. ej. pasaron 24 h) → se registra y la respuesta sigue siendo 200', async () => {
    clienteMocks.paymentProofWriteById.mockResolvedValue(PROOF_LEAN);
    clienteMocks.sendButtons.mockRejectedValue(new Error('Meta 131047'));
    const stderrLines: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
      stderrLines.push(String(chunk));
      return true;
    });

    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });

    expect(res.status).toBe(200);
    expect(parseJson(res.text)).toMatchObject({ status: 'rechazado' });
    expect(stderrLines.map((line) => parseJson(line))).toMatchObject([
      { level: 'warn', module: 'paymentProof', message: 'No se pudo avisar al cliente el resultado de su comprobante', status: 'rechazado' }
    ]);
  });

  it('BD falla al guardar → 500 con el mensaje seguro y sin aviso', async () => {
    clienteMocks.paymentProofWriteById.mockRejectedValue(new Error('connection lost'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(500);
    expect(parseJson(res.text)).toStrictEqual({ message: 'Error interno del servidor' });
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
  });
});
