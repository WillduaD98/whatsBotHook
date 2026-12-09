// Tests de GET /api/payment-proofs y PATCH /api/payment-proofs/:id (spec-05 E4): handlers delgados → service →
// mappers, de punta a punta por HTTP. Reglas:
// - Listado: más recientes primero; página ≥ 1, tamaño 1–100 (20 por defecto); filtro opcional por estado (el mismo
//   para la página y el total); un estado que no existe → 400. Cada comprobante sale como DTO: id, waId,
//   numeroCredito|null, mediaUrl, mimeType|null, status y createdAt ISO (sin _id, __v, updatedAt ni monto). spec-16
//   ("Dónde se muestra" 4, "Inventario" 3–5): más `creditName` y `creditNumber` del CSV de ese teléfono (null si no
//   está), leídos en una sola consulta por página; sin CLABE ni referencia.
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
import { getProofs, patchProof } from './helpers/paymentProofRoutesHarness.js';

const { clienteMocks, OUT_IDS, savedMessages, testEnv } = harness;

const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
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

describe('GET /api/payment-proofs', () => {
  it('sin parámetros → todos, más recientes primero, página 1 de 20; cada uno como DTO', async () => {
    clienteMocks.paymentProofLean.mockResolvedValue([PROOF_LEAN, { ...PROOF_LEAN, numeroCredito: undefined, mimeType: undefined }]);
    clienteMocks.paymentProofCountDocuments.mockResolvedValue(2);

    const res = await getProofs({ query: '' });

    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofFind).toHaveBeenCalledWith({});
    expect(clienteMocks.paymentProofCountDocuments).toHaveBeenCalledWith({});
    expect(clienteMocks.paymentProofSort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(clienteMocks.paymentProofSkip).toHaveBeenCalledWith(0);
    expect(clienteMocks.paymentProofLimit).toHaveBeenCalledWith(20);
    const dto = {
      id: PROOF_ID, waId: '5215512345678', numeroCredito: '000123', mediaUrl: PROOF_LEAN.mediaUrl, mimeType: 'image/jpeg', status: 'pendiente',
      createdAt: '2026-11-30T15:00:00.000Z', creditName: null, creditNumber: null, duePayment: null
    };
    expect(parseJson(res.text)).toStrictEqual({
      items: [dto, { ...dto, numeroCredito: null, mimeType: null }],
      total: 2,
      page: 1,
      pageSize: 20
    });
  });

  it('el teléfono está en el CSV ("521…" encuentra al de "52…") → creditName y creditNumber; una sola lectura por página', async () => {
    const other = { ...PROOF_LEAN, _id: new Types.ObjectId(), waId: '525598765432' };
    clienteMocks.paymentProofLean.mockResolvedValue([PROOF_LEAN, other, PROOF_LEAN]);
    clienteMocks.paymentProofCountDocuments.mockResolvedValue(3);
    clienteMocks.creditAggregate.mockResolvedValue([{ _id: '525512345678', creditName: 'Ana Ruiz', creditNumber: '000777' }]);

    const body = parseJson((await getProofs({ query: '' })).text);

    expect(body).toMatchObject({
      items: [
        { waId: '5215512345678', numeroCredito: '000123', creditName: 'Ana Ruiz', creditNumber: '000777' },
        { waId: '525598765432', creditName: null, creditNumber: null },
        { waId: '5215512345678', creditName: 'Ana Ruiz', creditNumber: '000777' }
      ]
    });
    expect(clienteMocks.creditAggregate).toHaveBeenCalledTimes(1);
    expect(clienteMocks.creditAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { waId: { $in: ['525512345678', '525598765432'] } } });
  });

  it.each(['clabe', 'referencia'])('el DTO del comprobante no trae %s', async (field) => {
    clienteMocks.paymentProofLean.mockResolvedValue([PROOF_LEAN]);
    clienteMocks.creditAggregate.mockResolvedValue([{ _id: '525512345678', creditName: 'Ana Ruiz', creditNumber: '000777' }]);
    const body = parseJson((await getProofs({ query: '' })).text);
    expect(body).toMatchObject({ items: [{ creditName: 'Ana Ruiz' }] });
    expect(body).not.toHaveProperty(['items', 0, field]);
  });

  it('status=pendiente → el mismo filtro para la página y el total', async () => {
    await getProofs({ query: 'status=pendiente' });
    expect(clienteMocks.paymentProofFind).toHaveBeenCalledWith({ status: 'pendiente' });
    expect(clienteMocks.paymentProofCountDocuments).toHaveBeenCalledWith({ status: 'pendiente' });
  });

  it('page=2&pageSize=500 → tope de 100: salta 100 y trae 100', async () => {
    const res = await getProofs({ query: 'page=2&pageSize=500' });
    expect(clienteMocks.paymentProofSkip).toHaveBeenCalledWith(100);
    expect(clienteMocks.paymentProofLimit).toHaveBeenCalledWith(100);
    expect(parseJson(res.text)).toMatchObject({ page: 2, pageSize: 100 });
  });

  it('status desconocido → 400 sin consultar BD', async () => {
    const res = await getProofs({ query: 'status=aprobado' });
    expect(res.status).toBe(400);
    expect(parseJson(res.text)).toStrictEqual({ message: INVALID_STATUS });
    expect(clienteMocks.paymentProofFind).not.toHaveBeenCalled();
  });

  it('BD falla → 500 con el mensaje seguro', async () => {
    clienteMocks.paymentProofCountDocuments.mockRejectedValue(new Error('connection lost'));
    const res = await getProofs({ query: '' });
    expect(res.status).toBe(500);
    expect(parseJson(res.text)).toStrictEqual({ message: 'Error interno del servidor' });
  });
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
    expect(clienteMocks.paymentProofFindByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('id que no es ObjectId → 404 sin tocar BD (antes 500; cambio declarado en E4)', async () => {
    const res = await patchProof({ id: 'no-es-un-id', body: { status: 'rechazado' } });
    expect(res.status).toBe(404);
    expect(parseJson(res.text)).toStrictEqual({ message: 'Comprobante no encontrado' });
    expect(clienteMocks.paymentProofFindByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('id válido que no existe → 404 y sin aviso', async () => {
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(404);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/payment-proofs/:id · revisión y aviso', () => {
  it('validar con monto → se guarda status + monto en una sola operación; sale de la espera y luego el aviso; 200 con el DTO', async () => {
    clienteMocks.paymentProofFindByIdAndUpdate.mockResolvedValue(PROOF_LEAN);

    const res = await patchProof({ id: PROOF_ID, body: { status: 'validado', monto: 1500, waId: 'no-se-usa' } });

    expect(clienteMocks.paymentProofFindByIdAndUpdate).toHaveBeenCalledWith(PROOF_ID, { $set: { status: 'validado', monto: 1500 } });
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
      createdAt: '2026-11-30T15:00:00.000Z',
      creditName: null,
      creditNumber: null,
      duePayment: null
    });
  });

  // spec-19: el aviso del rechazo (texto, variantes y botón) se fija en paymentProofRejected.routes.test.ts.
  it('rechazar → se guarda el status y el día de su pago (aquí sin pago: null); el monto del body se ignora; un aviso', async () => {
    testEnv.CONTACTO_TEL = CONTACTO_TEL;
    clienteMocks.paymentProofFindByIdAndUpdate.mockResolvedValue(PROOF_LEAN);

    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado', monto: 1500 } });

    expect(clienteMocks.paymentProofFindByIdAndUpdate).toHaveBeenCalledWith(PROOF_ID, { $set: { status: 'rechazado', rejectedPaymentDay: null } });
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
    clienteMocks.paymentProofFindByIdAndUpdate.mockResolvedValue({ ...PROOF_LEAN, status: previousStatus });
    const res = await patchProof({ id: PROOF_ID, body });
    expect(res.status).toBe(200);
    expect(clienteMocks.paymentProofFindByIdAndUpdate.mock.calls).toStrictEqual([[PROOF_ID, { $set: set }]]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
    expect(clienteMocks.creditFind).not.toHaveBeenCalled();
  });

  it.each([
    ['validar uno ya validado', 'validado', { status: 'validado', monto: 1500 }],
    ['rechazar uno ya rechazado', 'rechazado', { status: 'rechazado' }],
    ['regresarlo a pendiente', 'rechazado', { status: 'pendiente' }],
    ['marcarlo regresado_por_cliente', 'pendiente', { status: 'regresado_por_cliente' }]
  ])('%s → 200 sin aviso ni cambios a la conversación', async (_label, previousStatus, body) => {
    clienteMocks.paymentProofFindByIdAndUpdate.mockResolvedValue({ ...PROOF_LEAN, status: previousStatus });
    const res = await patchProof({ id: PROOF_ID, body });
    expect(res.status).toBe(200);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(clienteMocks.conversationUpdateOne).not.toHaveBeenCalled();
  });

  it('si el aviso falla (p. ej. pasaron 24 h) → se registra y la respuesta sigue siendo 200', async () => {
    clienteMocks.paymentProofFindByIdAndUpdate.mockResolvedValue(PROOF_LEAN);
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
    clienteMocks.paymentProofFindByIdAndUpdate.mockRejectedValue(new Error('connection lost'));
    const res = await patchProof({ id: PROOF_ID, body: { status: 'rechazado' } });
    expect(res.status).toBe(500);
    expect(parseJson(res.text)).toStrictEqual({ message: 'Error interno del servidor' });
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
  });
});
