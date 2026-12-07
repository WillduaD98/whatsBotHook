// Valores fijos de los comprobantes de pago (`PaymentProof`): una sola fuente de sus estados para el modelo, el
// panel y los flujos del bot.

/** Estados de un comprobante de pago. */
export const PAYMENT_PROOF_STATUS = {
  /** Recién recibido, esperando la revisión de un asesor. */
  PENDIENTE: "pendiente",
  /** Un asesor lo revisó y lo aceptó (con el monto del pago). */
  VALIDADO: "validado",
  /** Un asesor lo revisó y no lo aceptó. */
  RECHAZADO: "rechazado",
  /** El propio cliente pidió reenviarlo y ya mandó el nuevo; distinto de `rechazado`, que lo decide un asesor. */
  REGRESADO_POR_CLIENTE: "regresado_por_cliente"
} as const;

/** Los 4 estados, en el orden en que se listan (enum del modelo y mensajes de error). */
export const PAYMENT_PROOF_STATUSES = Object.values(PAYMENT_PROOF_STATUS);
