// Types de los tests del número de cliente (spec-56 E1a). Solo types (CLAUDE.md §2).
import type { ExistingCreditNumbersLean, ExistingPaymentNumbersLean } from '../../types/clientNumber.types.js';
import type { FakeCredit } from './clienteModule.types.js';

/**
 * Entrada de `row` (clientNumber.mapper.test.ts): el número de cliente y el número de crédito de la fila del CSV, y el
 * nombre solo cuando el caso es una fila con una columna de siempre vacía (si no viene, la fila trae uno válido).
 */
export type ClientNumberRowInput = {
  numeroCliente: string;
  numeroCredito: string;
  nombre?: string;
};

/** Un crédito guardado para la decisión; `activo` es true si el caso no dice otra cosa (así los deja el CSV). */
export type ExistingCreditFixture = Omit<ExistingCreditNumbersLean, 'activo'> & {
  activo?: boolean;
};

/** Entrada de `existingOf`: los créditos guardados, sus carteras y cuáles están liquidados (si el caso los trae). */
export type ExistingOfInput = {
  credits: readonly ExistingCreditFixture[];
  payments?: readonly ExistingPaymentNumbersLean[];
  settled?: readonly string[];
};

/** Entrada de `decide`: las filas del CSV (cliente, crédito) y lo guardado (créditos, carteras y liquidados). */
export type DecideRowsInput = ExistingOfInput & {
  rows: readonly ClientNumberRowInput[];
};

/** Entrada de `creditLeanOf`: el crédito como lo guarda la app (números ya en solo dígitos y su teléfono 52). */
export type CreditLeanFixtureInput = {
  numeroCredito: string;
  numeroCliente: string | null;
  waId: string;
  activo?: boolean;
};

/** Entrada de `givenClientCredits` (cliente.flow.verification.test.ts): los créditos de su número de cliente 1234. */
export type ClientCreditsInput = {
  numerosCredito: string[];
};

/** Entrada de `givenClientCredits` (paymentProofList.routes.test.ts): los créditos del número de cliente 1234 y su teléfono. */
export type ClientCreditsOfPhoneInput = ClientCreditsInput & {
  waId: string;
};

/** Entrada de `givenCredits` (paymentProofPortfolio.routes.test.ts): el NumeroCliente del crédito 000123 (null si no tiene). */
export type LinkedCreditsInput = {
  clientNumber: string | null;
};

/** Entrada de `givenPhoneCredits` (cliente.flow.phoneRecognition.test.ts): los créditos de su WhatsApp y los liquidados. */
export type PhoneCreditsInput = {
  credits: PhoneCreditFixture[];
  settled: string[];
};

/** Un crédito de su WhatsApp como lo guarda la app (con su NumeroCliente), para `givenPhoneCredits`. */
export type PhoneCreditFixture = FakeCredit & {
  numeroCliente: string;
};
