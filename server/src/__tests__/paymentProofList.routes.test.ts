// La lista de comprobantes dentro de la Cartera (spec-37): GET /api/payment-proofs, de punta a punta por HTTP con el
// router real. Frontera falsa: setup/clientes.setup.ts (PaymentProof, Credit) y CreditPayment
// (helpers/creditPaymentMocks.ts); controller, services (la liga incluida) y mappers corren reales. Esperados desde el
// spec ("Bordes para Tests", "Precisiones", "Decisiones del Arquitecto" 1, 2 y 4; cambio declarado: la lista general
// sin parámetro ya no existe):
// - exactamente uno de `numeroCredito` o `unlinked=true`; sin ninguno, con los dos, `unlinked` distinto de "true" o el
//   viejo `status` → 400 sin consultar la BD (texto aprobado en spec-56, punto 15); un crédito que no existe → 404
//   "Crédito no encontrado" con code CREDITO_NO_ENCONTRADO (texto aprobado por WD);
// - los de un crédito: los que la regla de la liga le cuenta a él (no los que cuenta otro crédito de su teléfono);
//   "Sin crédito ligado": los que no salen en ninguna fila de la Cartera (sin crédito con cartera, o de un crédito
//   inactivo);
// - (d) primero los pendientes, después los más nuevos; misma paginación y tope de 100; el DTO con su monto, el
//   crédito del CSV de su teléfono (spec-16) y sin CLABE ni referencia.
// - spec-56 E1c (borde 8, "Bordes de E1c" 3): el número que mandó y que es su número de cliente se traduce a su único
//   crédito sin liquidar de su mismo teléfono; ambiguo (dos sin liquidar) no se traduce y queda "Sin crédito ligado".
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as harness from './helpers/clienteModuleMocks.js';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { parseJson } from './helpers/json.js';
import { getProofs } from './helpers/paymentProofRoutesHarness.js';
import './helpers/clienteQuietReset.js';
import type { ClientCreditsOfPhoneInput } from './helpers/clientNumberTest.types.js';
import type { ListedProofsInput, ProofLeanInput } from './helpers/creditPaymentTest.types.js';

const { clienteMocks } = harness;
const CREDIT = '000123';
const PHONE = '525512345678';
const UNKNOWN_PHONE = '525599990000';

/** Un comprobante guardado (con los campos internos que el DTO no expone). */
function proofLean(input: ProofLeanInput) {
  const at = new Date(input.createdAt);
  return { _id: new Types.ObjectId(), mediaUrl: '/uploads/x.jpg', mimeType: 'image/jpeg', __v: 0, updatedAt: at, ...input, createdAt: at };
}

/** Lo que el panel ve de cada comprobante de la lista: su estado, cuándo llegó y su número. */
function listed(input: ListedProofsInput) {
  return JSON.parse(input.text).items.map((item: { status: string; createdAt: string; numeroCredito: string | null }) => [item.status, item.createdAt, item.numeroCredito]);
}

beforeEach(() => {
  board.resetCreditPaymentDb();
});

describe('qué pide la lista', () => {
  it.each([
    { label: 'sin ninguno', query: '' },
    { label: 'con los dos', query: `numeroCredito=${CREDIT}&unlinked=true` },
    { label: 'unlinked=false', query: 'unlinked=false' },
    { label: 'el viejo status', query: `numeroCredito=${CREDIT}&status=pendiente` },
    { label: 'solo el viejo status (nunca "todos")', query: 'status=pendiente' }
  ])('$label → 400 con el texto de WD, sin consultar la BD', async ({ query }) => {
    const res = await getProofs({ query });
    // spec-56 "Lista literal aprobada por WD" punto 15: ya hay texto aprobado.
    expect([res.status, parseJson(res.text)]).toStrictEqual([400, { message: 'Pide los comprobantes de un NumeroCredito válido o unlinked=true (solo uno)' }]);
    expect([clienteMocks.paymentProofFind.mock.calls, clienteMocks.creditFind.mock.calls]).toStrictEqual([[], []]);
  });

  it('un crédito que no existe → 404 "Crédito no encontrado" (CREDITO_NO_ENCONTRADO), sin leer comprobantes', async () => {
    const res = await getProofs({ query: 'numeroCredito=000999' });
    // Texto aprobado por WD (2026-12-10, "acepto los textos").
    expect([res.status, parseJson(res.text)]).toStrictEqual([404, { message: 'Crédito no encontrado', code: 'CREDITO_NO_ENCONTRADO' }]);
    expect(clienteMocks.paymentProofFind).not.toHaveBeenCalled();
  });

  it('la BD falla → 500 con el mensaje seguro', async () => {
    clienteMocks.paymentProofLean.mockRejectedValue(new Error('connection lost'));
    const res = await getProofs({ query: 'unlinked=true' });
    expect([res.status, parseJson(res.text)]).toStrictEqual([500, { message: 'Error interno del servidor' }]);
  });
});

describe('los comprobantes de un cliente de la Cartera', () => {
  it('solo los que la regla le liga; primero los pendientes y luego los más nuevos; el DTO con su monto y su crédito del CSV', async () => {
    clienteMocks.creditPhonesLean.mockResolvedValue([{ waId: PHONE }]);
    clienteMocks.creditAggregate.mockResolvedValue([{ _id: PHONE, creditName: 'Ana Ruiz', creditNumber: CREDIT }]);
    clienteMocks.paymentProofLean.mockResolvedValue([
      proofLean({ waId: '5215512345678', numeroCredito: CREDIT, status: 'pendiente', createdAt: '2026-12-01T10:00:00.000Z' }),
      proofLean({ waId: PHONE, status: 'validado', createdAt: '2026-12-08T10:00:00.000Z', monto: 750 }),
      proofLean({ waId: PHONE, status: 'pendiente', createdAt: '2026-12-05T10:00:00.000Z' }),
      // Mandó el número de su otro crédito, que también tiene cartera: cuenta para ese, no para este.
      proofLean({ waId: PHONE, numeroCredito: '000456', status: 'pendiente', createdAt: '2026-12-09T10:00:00.000Z' })
    ]);
    board.creditPaymentDb.distinct.mockResolvedValue([CREDIT, '000456']);

    const res = await getProofs({ query: `numeroCredito=${CREDIT}` });

    expect(res.status).toBe(200);
    expect(listed({ text: res.text })).toStrictEqual([
      ['pendiente', '2026-12-05T10:00:00.000Z', null],
      ['pendiente', '2026-12-01T10:00:00.000Z', CREDIT],
      ['validado', '2026-12-08T10:00:00.000Z', null]
    ]);
    const body = JSON.parse(res.text);
    expect([body.total, body.page, body.pageSize]).toStrictEqual([3, 1, 20]);
    expect(body.items[2]).toMatchObject({ monto: 750, creditName: 'Ana Ruiz', creditNumber: CREDIT, mimeType: 'image/jpeg' });
    expect(body.items[0].monto).toBeNull();
    for (const field of ['clabe', 'referencia', '_id', '__v', 'updatedAt']) expect(body.items[0]).not.toHaveProperty(field);
  });
});

describe('"Sin crédito ligado"', () => {
  it('los que no salen en ninguna fila de la Cartera: sin crédito con cartera o de un crédito inactivo; uno activo, no', async () => {
    clienteMocks.paymentProofLean.mockResolvedValue([
      proofLean({ waId: UNKNOWN_PHONE, numeroCredito: CREDIT, status: 'pendiente', createdAt: '2026-12-02T10:00:00.000Z' }),
      proofLean({ waId: UNKNOWN_PHONE, status: 'pendiente', createdAt: '2026-12-03T10:00:00.000Z' }),
      proofLean({ waId: UNKNOWN_PHONE, numeroCredito: '000555', status: 'rechazado', createdAt: '2026-12-04T10:00:00.000Z' })
    ]);
    board.creditPaymentDb.distinct.mockResolvedValue([CREDIT, '000555']);
    clienteMocks.creditDistinct.mockResolvedValue([CREDIT]);

    const res = await getProofs({ query: 'unlinked=true' });

    expect(listed({ text: res.text })).toStrictEqual([
      ['pendiente', '2026-12-03T10:00:00.000Z', null],
      ['rechazado', '2026-12-04T10:00:00.000Z', '000555']
    ]);
    expect(JSON.parse(res.text).total).toBe(2);
  });

  it('página 2 de 500 → tope de 100: con 150, trae los últimos 50 y el total real', async () => {
    const proofs = Array.from({ length: 150 }, (_unused, index) =>
      proofLean({ waId: UNKNOWN_PHONE, status: 'pendiente', createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString() })
    );
    clienteMocks.paymentProofLean.mockResolvedValue(proofs);
    const body = JSON.parse((await getProofs({ query: 'unlinked=true&page=2&pageSize=500' })).text);
    expect([body.page, body.pageSize, body.total, body.items.length, body.items[0].createdAt]).toStrictEqual([2, 100, 150, 50, '2026-12-01T00:49:00.000Z']);
  });
});

describe('spec-56 E1c · el comprobante con su número de cliente', () => {
  /** Créditos de su número de cliente 1234 (activos, de ese teléfono) para la traducción; los teléfonos de un crédito, PHONE. */
  function givenClientCredits(input: ClientCreditsOfPhoneInput): void {
    const credits = input.numerosCredito.map((numeroCredito) => ({ numeroCredito, numeroCliente: '1234', waId: input.waId, activo: true, nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1' }));
    clienteMocks.creditPhonesLean.mockImplementation((filter) => Promise.resolve('numeroCliente' in filter ? credits : 'activo' in filter ? [] : [{ waId: input.waId }]));
    board.creditPaymentDb.distinct.mockResolvedValue([...input.numerosCredito, CREDIT]);
    clienteMocks.creditDistinct.mockResolvedValue([...input.numerosCredito, CREDIT]);
  }

  it('mandó "1234" (su número de cliente) → cuenta para su crédito sin liquidar 007777, no para el 000123 de su teléfono', async () => {
    givenClientCredits({ numerosCredito: ['007777'], waId: PHONE });
    clienteMocks.creditAggregate.mockResolvedValue([{ _id: PHONE, creditName: 'Ana Ruiz', creditNumber: CREDIT, clientNumber: null }]);
    clienteMocks.paymentProofLean.mockResolvedValue([proofLean({ waId: PHONE, numeroCredito: '1234', status: 'pendiente', createdAt: '2026-12-05T10:00:00.000Z' })]);
    const [ofClientCredit, ofPhoneCredit] = await Promise.all([getProofs({ query: 'numeroCredito=007777' }), getProofs({ query: `numeroCredito=${CREDIT}` })]);
    expect([listed({ text: ofClientCredit.text }), listed({ text: ofPhoneCredit.text })]).toStrictEqual([[['pendiente', '2026-12-05T10:00:00.000Z', '1234']], []]);
  });

  it('mandó "1234" con dos créditos sin liquidar (ambiguo) → no se traduce: "Sin crédito ligado"', async () => {
    givenClientCredits({ numerosCredito: ['007777', '008888'], waId: UNKNOWN_PHONE });
    clienteMocks.paymentProofLean.mockResolvedValue([proofLean({ waId: UNKNOWN_PHONE, numeroCredito: '1234', status: 'pendiente', createdAt: '2026-12-05T10:00:00.000Z' })]);
    const res = await getProofs({ query: 'unlinked=true' });
    expect(listed({ text: res.text })).toStrictEqual([['pendiente', '2026-12-05T10:00:00.000Z', '1234']]);
  });
});
