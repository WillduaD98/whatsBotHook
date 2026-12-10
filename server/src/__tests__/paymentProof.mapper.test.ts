// Tests puros de mappers/paymentProof.mapper.ts (spec-05 E4). Sin BD ni envío. Reglas (las mismas que tenía el
// controller antes de E4):
// - Listado (spec-37): un crédito o "Sin crédito ligado", exactamente uno; el resto → 400. Paginación: utils/pagination.
// - Revisión: solo status y monto; al validar, monto número > 0 (texto, 0, negativos, NaN o Infinity no); con otro
//   estado el monto se ignora.
// - Aviso: solo si el estado CAMBIÓ y es validado o rechazado.
// - Mensajes: monto con separador de miles de México. spec-19 "Mensaje aprobado": el rechazo con su fecha "lun 7 dic"
//   y sus 2 variantes (sin pago ligado, sin CONTACTO_TEL); "Precisiones": el botón `PROOF_REJECTED:<proofId>` y el
//   motivo de la atención; "Inventario" (1) y (4): el día va en el $set del rechazo; el título "Atención personal".
import { describe, expect, it } from 'vitest';
import {
  buildRejectedMessage,
  readRejectedProofButton,
  rejectedProofButton,
  rejectedProofReason,
  buildValidatedMessage,
  toPaymentProofListInput,
  toPaymentProofReviewInput,
  toReviewChanges,
  toReviewResult
} from '../mappers/paymentProof.mapper.js';

const INVALID_STATUS = 'status debe ser uno de: pendiente, validado, rechazado, regresado_por_cliente';
const INVALID_MONTO = 'monto es obligatorio al validar y debe ser un número mayor que 0';

// spec-37 ("Bordes para Tests" y "Precisiones", cambio declarado): la lista pide exactamente uno de `numeroCredito`
// (los de ese crédito) o `unlinked=true` ("Sin crédito ligado"); sin ninguno, con los dos, `unlinked` distinto de
// "true" o el viejo `status` (schema estricto, confirmado por el Implementador) → 400. La paginación y el tope de 100,
// igual que antes. El texto del 400 no está aprobado: solo se fija que no pasa.
describe('toPaymentProofListInput', () => {
  it.each([
    { label: 'un crédito, sin página', query: { numeroCredito: '000123' }, expected: { page: 1, pageSize: 20, scope: { kind: 'credit', numeroCredito: '000123' } } },
    { label: '"Sin crédito ligado", página 2 de 500 (tope 100)', query: { unlinked: 'true', page: '2', pageSize: '500' }, expected: { page: 2, pageSize: 100, scope: { kind: 'unlinked' } } }
  ])('$label', ({ query, expected }) => {
    expect(toPaymentProofListInput({ query })).toStrictEqual({ ok: true, input: expected });
  });

  it.each([
    { label: 'sin ninguno', query: {} },
    { label: 'con los dos', query: { numeroCredito: '000123', unlinked: 'true' } },
    { label: 'unlinked=false', query: { unlinked: 'false' } },
    { label: 'unlinked=1', query: { unlinked: '1' } },
    { label: 'el viejo status', query: { numeroCredito: '000123', status: 'pendiente' } },
    { label: 'solo el viejo status (nunca "todos")', query: { status: 'pendiente' } }
  ])('$label → 400', ({ query }) => {
    expect(toPaymentProofListInput({ query })).toMatchObject({ ok: false });
  });
});

describe('toPaymentProofReviewInput', () => {
  it.each([
    [{ status: 'rechazado' }, { id: 'abc', status: 'rechazado' }],
    [{ status: 'rechazado', monto: 1500 }, { id: 'abc', status: 'rechazado' }],
    [{ status: ' pendiente ' }, { id: 'abc', status: 'pendiente' }],
    [{ status: 'validado', monto: 1500.5 }, { id: 'abc', status: 'validado', monto: 1500.5 }]
  ])('body %j → %j', (body, expected) => {
    expect(toPaymentProofReviewInput({ id: 'abc', body })).toEqual({ ok: true, input: expected });
  });

  it.each([
    [{ status: 'validado' }, INVALID_MONTO],
    [{ status: 'validado', monto: '1500' }, INVALID_MONTO],
    [{ status: 'validado', monto: 0 }, INVALID_MONTO],
    [{ status: 'validado', monto: -1 }, INVALID_MONTO],
    [{ status: 'validado', monto: Number.NaN }, INVALID_MONTO],
    [{ status: 'validado', monto: Number.POSITIVE_INFINITY }, INVALID_MONTO],
    [{ status: 'otro' }, INVALID_STATUS],
    [{}, INVALID_STATUS]
  ])('body %j → 400 %j', (body, message) => {
    expect(toPaymentProofReviewInput({ id: 'abc', body })).toEqual({ ok: false, message });
  });
});

describe('toReviewResult (¿se avisa al cliente?)', () => {
  it('pendiente → validado: se avisa con el monto', () => {
    expect(toReviewResult({ review: { id: 'x', status: 'validado', monto: 1500 }, previousStatus: 'pendiente' })).toEqual({
      status: 'validado',
      monto: 1500
    });
  });

  it('pendiente → rechazado: se avisa', () => {
    expect(toReviewResult({ review: { id: 'x', status: 'rechazado' }, previousStatus: 'pendiente' })).toEqual({ status: 'rechazado' });
  });

  it.each([
    ['validado' as const, { id: 'x', status: 'validado', monto: 1500 } as const],
    ['rechazado' as const, { id: 'x', status: 'rechazado' } as const],
    ['rechazado' as const, { id: 'x', status: 'pendiente' } as const],
    ['pendiente' as const, { id: 'x', status: 'regresado_por_cliente' } as const]
  ])('anterior %s → %j: no se avisa (sin cambio, o no es validar/rechazar)', (previousStatus, review) => {
    expect(toReviewResult({ review, previousStatus })).toBeNull();
  });
});

describe('mensajes al cliente', () => {
  it.each([
    [1500, '✅ Tu comprobante de pago fue validado por $1,500. ¡Gracias!'],
    [1500.5, '✅ Tu comprobante de pago fue validado por $1,500.5. ¡Gracias!'],
    [750, '✅ Tu comprobante de pago fue validado por $750. ¡Gracias!']
  ])('validado %d → %j', (monto, expected) => {
    expect(buildValidatedMessage({ monto })).toBe(expected);
  });

  it.each([
    ['55 1234 5678', '2026-12-07', '❌ Tu comprobante del pago del lun 7 dic no pudo validarse.\nPor favor llámanos hoy al 55 1234 5678, o toca el botón para recibir atención personalizada por aquí.'],
    ['  ', '2026-12-07', '❌ Tu comprobante del pago del lun 7 dic no pudo validarse.\nPor favor llámanos hoy, o toca el botón para recibir atención personalizada por aquí.'],
    ['55 1234 5678', null, '❌ Tu comprobante de pago no pudo validarse.\nPor favor llámanos hoy al 55 1234 5678, o toca el botón para recibir atención personalizada por aquí.'],
    ['', null, '❌ Tu comprobante de pago no pudo validarse.\nPor favor llámanos hoy, o toca el botón para recibir atención personalizada por aquí.']
  ])('rechazado (tel %j, pago %j) → %j', (contactTel, paymentDay, expected) => {
    expect(buildRejectedMessage({ contactTel, paymentDay })).toBe(expected);
  });
});

describe('spec-19 · botón, motivo y lo que se guarda al rechazar', () => {
  it('el botón: id PROOF_REJECTED:<proofId> y título "Atención personal"', () => {
    expect(rejectedProofButton({ proofId: '64b7f0c2a1b2c3d4e5f60801' })).toStrictEqual({ id: 'PROOF_REJECTED:64b7f0c2a1b2c3d4e5f60801', title: 'Atención personal' });
  });

  it.each([
    ['PROOF_REJECTED:64b7f0c2a1b2c3d4e5f60801', '64b7f0c2a1b2c3d4e5f60801'],
    ['PROOF_REJECTED:', ''],
    ['NAV_MENU', null],
    [undefined, null]
  ])('botón tocado %j → comprobante %j', (interactiveBtnId, proofId) => {
    expect(readRejectedProofButton({ interactiveBtnId })).toBe(proofId);
  });

  it.each([
    ['2026-12-07', 'Comprobante rechazado del pago del lun 7 dic'],
    [null, 'Comprobante rechazado']
  ])('motivo con pago %j → %j', (paymentDay, reason) => {
    expect(rejectedProofReason({ paymentDay })).toBe(reason);
  });

  it.each([
    [{ id: 'x', status: 'validado' as const, monto: 750 }, '2026-12-07', { status: 'validado', monto: 750 }],
    [{ id: 'x', status: 'rechazado' as const }, '2026-12-07', { status: 'rechazado', rejectedPaymentDay: '2026-12-07' }],
    [{ id: 'x', status: 'rechazado' as const }, null, { status: 'rechazado', rejectedPaymentDay: null }],
    [{ id: 'x', status: 'pendiente' as const }, '2026-12-07', { status: 'pendiente' }]
  ])('revisión %j (día %j) → $set %j', (review, rejectedPaymentDay, changes) => {
    expect(toReviewChanges({ review, rejectedPaymentDay })).toStrictEqual(changes);
  });
});
