// Errores de los comprobantes de pago del panel (spec-37, spec-40): culpa de quien llama, con su texto y su código
// HTTP. El errorHandler central los convierte en la respuesta. Sin datos de la persona en el mensaje.
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { PaymentProofErrorCode, PaymentProofErrorInput } from "../types/paymentProof.types.js";
import { DomainError } from "./DomainError.js";

/**
 * Texto de cada error (aprobados por WD: el del crédito en spec-37 y el 409 en spec-40; el del comprobante es el
 * mismo 404 que ya daba el PATCH; el del crédito liquidado, en spec-42).
 */
const PAYMENT_PROOF_ERROR_MESSAGES: Readonly<Record<PaymentProofErrorCode, string>> = {
  CREDITO_NO_ENCONTRADO: "Crédito no encontrado",
  COMPROBANTE_NO_ENCONTRADO: "Comprobante no encontrado",
  COMPROBANTE_NO_PENDIENTE: "Este comprobante ya no está pendiente. Recarga la lista.",
  CREDITO_LIQUIDADO: "Este crédito ya está liquidado."
};

/**
 * Código HTTP de cada error: el crédito o el comprobante pedido no existe → 404; descartar uno que ya no está
 * pendiente, revisar uno descartado (es final) o validar uno de un crédito liquidado (spec-42) → 409.
 */
const PAYMENT_PROOF_ERROR_STATUS: Readonly<Record<PaymentProofErrorCode, DomainErrorStatus>> = {
  CREDITO_NO_ENCONTRADO: 404,
  COMPROBANTE_NO_ENCONTRADO: 404,
  COMPROBANTE_NO_PENDIENTE: 409,
  CREDITO_LIQUIDADO: 409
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
