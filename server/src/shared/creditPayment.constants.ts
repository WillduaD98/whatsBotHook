// Valores fijos de la cartera del producto semanal (spec-18 B1): las pestañas de la pantalla Cartera, cómo se cumplió
// un pago (comprobante o pago físico) y por qué se cerró un pago (cubierto o reemplazado por el CSV).

/** Pestañas de la Cartera: vence hoy, atrasados y al corriente. */
export const PORTFOLIO_TABS = ["today", "late", "current"] as const;

/** Cómo se aplicó un pago: comprobante validado en el panel, o "Pago físico" registrado por el equipo. */
export const CREDIT_PAYMENT_KINDS = ["PROOF", "PHYSICAL"] as const;

/** Por qué se cerró un pago: lo aplicado alcanzó el monto que tocaba, o el CSV trajo otra fecha ("el CSV manda"). */
export const CREDIT_PAYMENT_CLOSERS = ["PAYMENT", "CSV"] as const;
