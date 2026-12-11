// Nombres de los botones del panel para la llave del doble clic (spec-48): el mismo botón para el mismo cliente, una
// vez cada 10 s. Solo los que mandan WhatsApp; el texto libre del chat tiene su propio tope. Solo valores: el type
// vive en types/rateLimit.types.ts y los números en shared/limits.constants.ts.

/** Un nombre por botón que manda WhatsApp. */
export const PANEL_ACTIONS = {
  MOVE: "move",
  CONFIRM_VISIT: "confirm-visit",
  RESCHEDULE_VISIT: "reschedule-visit",
  PAYMENT_REMINDER: "payment-reminder",
  PAYMENT_PROOF_EXAMPLE: "payment-proof-example",
  PILOTO_TEMPLATE: "piloto-template",
  PORTFOLIO_REMINDER: "portfolio-reminder",
  PAYMENT_PROOF_REVIEW: "payment-proof-review",
  BLOCK: "block"
} as const;
