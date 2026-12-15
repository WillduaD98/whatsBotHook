// Créditos de prueba para la traducción del número de cliente (spec-56 E1c): un `CreditLean` completo como lo deja la
// app (números en solo dígitos, teléfono 52, activo), con fechas fijas. Lo comparten los tests del mapper de la
// traducción y de los créditos ligados a un comprobante.
import { Types } from 'mongoose';
import type { CreditLean } from '../../types/credit.types.js';
import type { CreditLeanFixtureInput } from './clientNumberTest.types.js';

const SAVED_AT = new Date('2026-12-01T12:00:00.000Z');

/** Un crédito guardado con esos números y ese teléfono. */
export function creditLeanOf(input: CreditLeanFixtureInput): CreditLean {
  return {
    _id: new Types.ObjectId(),
    numeroCredito: input.numeroCredito,
    numeroCliente: input.numeroCliente,
    waId: input.waId,
    nombre: 'Ana Ruiz',
    clabe: '012180001234567890',
    referencia: 'REF-1',
    activo: input.activo ?? true,
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT
  };
}
