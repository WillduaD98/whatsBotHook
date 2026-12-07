// Tests puros de mappers/paymentProof.mapper.ts (spec-05 E4). Sin BD ni envío. Reglas (las mismas que tenía el
// controller antes de E4):
// - Listado: estado opcional (vacío = todos); uno que no existe → mensaje 400. Paginación: la de utils/pagination.
// - Revisión: solo status y monto; al validar, monto número > 0 (texto, 0, negativos, NaN o Infinity no); con otro
//   estado el monto se ignora.
// - Aviso: solo si el estado CAMBIÓ y es validado o rechazado.
// - Mensajes: monto con separador de miles de México; sin teléfono, "con nosotros".
import { describe, expect, it } from 'vitest';
import {
  buildRejectedMessage,
  buildValidatedMessage,
  toPaymentProofListInput,
  toPaymentProofReviewInput,
  toReviewResult
} from '../mappers/paymentProof.mapper.js';

const INVALID_STATUS = 'status debe ser uno de: pendiente, validado, rechazado, regresado_por_cliente';
const INVALID_MONTO = 'monto es obligatorio al validar y debe ser un número mayor que 0';

describe('toPaymentProofListInput', () => {
  it.each([
    [undefined, null],
    ['', null],
    ['  ', null],
    [' rechazado ', 'rechazado'],
    ['regresado_por_cliente', 'regresado_por_cliente']
  ])('status %j → filtro %j (página 1 de 20)', (status, expected) => {
    expect(toPaymentProofListInput({ page: undefined, pageSize: undefined, status })).toEqual({
      ok: true,
      input: { page: 1, pageSize: 20, status: expected }
    });
  });

  it.each(['aprobado', 'PENDIENTE'])('status %j → 400', (status) => {
    expect(toPaymentProofListInput({ page: undefined, pageSize: undefined, status })).toEqual({ ok: false, message: INVALID_STATUS });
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
    ['55 1234 5678', '❌ Tu comprobante de pago fue rechazado. Por favor comunícate al 55 1234 5678 para más información.'],
    ['  ', '❌ Tu comprobante de pago fue rechazado. Por favor comunícate con nosotros para más información.']
  ])('rechazado (tel %j) → %j', (contactTel, expected) => {
    expect(buildRejectedMessage({ contactTel })).toBe(expected);
  });
});
