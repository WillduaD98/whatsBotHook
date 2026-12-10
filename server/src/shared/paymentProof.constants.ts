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
  REGRESADO_POR_CLIENTE: "regresado_por_cliente",
  /**
   * Un asesor lo quitó de la revisión sin avisarle al cliente ni aplicar pago (spec-40: comprobantes viejos que ya no
   * toca validar). Solo se llega desde `pendiente`, por `POST /api/payment-proofs/:id/discard`, y es final.
   */
  DESCARTADO: "descartado"
} as const;

/** Los 5 estados, en el orden en que se listan (enum del modelo). */
export const PAYMENT_PROOF_STATUSES = Object.values(PAYMENT_PROOF_STATUS);

/**
 * Los estados que acepta la revisión del asesor (`PATCH /api/payment-proofs/:id`), en el orden de su mensaje de error.
 * Sin `descartado`: descartar tiene su ruta propia (spec-40).
 */
export const PAYMENT_PROOF_REVIEW_STATUSES = [
  PAYMENT_PROOF_STATUS.PENDIENTE,
  PAYMENT_PROOF_STATUS.VALIDADO,
  PAYMENT_PROOF_STATUS.RECHAZADO,
  PAYMENT_PROOF_STATUS.REGRESADO_POR_CLIENTE
] as const;

/**
 * Inicio del id del botón del aviso de comprobante rechazado (spec-19): sigue el id del comprobante,
 * `PROOF_REJECTED:<proofId>`, para leer la fecha de su pago aunque lo toquen días después. Id interno, sin PII.
 */
export const PROOF_REJECTED_BUTTON_PREFIX = "PROOF_REJECTED:";

/** Título del botón del aviso de rechazo (Meta: 20 caracteres como máximo). Aprobado por WD el 2026-12-10 ("lo dejamos como Atención personal"); un solo valor (spec-19). */
export const PROOF_REJECTED_BUTTON_TITLE = "Atención personal";

/** Motivo de la atención que pide el cliente con ese botón; con pago ligado se agrega "del pago del {lun 7 dic}". */
export const PROOF_REJECTED_ATTENTION_REASON = "Comprobante rechazado";
