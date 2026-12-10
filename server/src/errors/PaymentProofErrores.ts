// Errores de los comprobantes de pago del panel (spec-37): culpa de quien llama, con su texto y su código HTTP. El
// errorHandler central los convierte en la respuesta. Sin datos de la persona en el mensaje.
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { PaymentProofErrorCode, PaymentProofErrorInput } from "../types/paymentProof.types.js";
import { DomainError } from "./DomainError.js";

/** Texto de cada error (aprobado por WD, spec-37). */
const PAYMENT_PROOF_ERROR_MESSAGES: Readonly<Record<PaymentProofErrorCode, string>> = {
  CREDITO_NO_ENCONTRADO: "Crédito no encontrado"
};

/** Código HTTP de cada error: se pidieron los comprobantes de un crédito que no existe → 404. */
const PAYMENT_PROOF_ERROR_STATUS: Readonly<Record<PaymentProofErrorCode, DomainErrorStatus>> = {
  CREDITO_NO_ENCONTRADO: 404
};

/** Error de los comprobantes: mensaje seguro y su código de dominio. */
export class PaymentProofError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly paymentProofCode: PaymentProofErrorCode;

  constructor(input: PaymentProofErrorInput) {
    const { paymentProofCode } = input;
    super({
      message: PAYMENT_PROOF_ERROR_MESSAGES[paymentProofCode],
      status: PAYMENT_PROOF_ERROR_STATUS[paymentProofCode],
      code: paymentProofCode
    });
    this.paymentProofCode = paymentProofCode;
  }
}
