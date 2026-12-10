// Valores fijos de la cartera del producto semanal (spec-18 B1): las pestañas de la pantalla Cartera (con Renovaciones,
// spec-42), cómo se cumplió un pago (comprobante o pago físico), por qué se cerró un pago (cubierto o reemplazado por
// el CSV) y lo que un pago le hace a la racha (spec-33).

/**
 * Pestañas de la Cartera que pide el panel: vence hoy, atrasados, al corriente y Renovaciones (spec-42). Renovaciones
 * se cruza con las otras tres: un crédito sale en su pestaña de fecha y, si le faltan pocos pagos, también ahí.
 */
export const PORTFOLIO_TABS = ["today", "late", "current", "renewals"] as const;

/**
 * Pestaña "Atrasados": el pago que toca ya pasó de fecha. También es la regla de la detección de morosos (spec-35).
 */
export const PORTFOLIO_LATE_TAB = "late" satisfies (typeof PORTFOLIO_TABS)[number];

/** Pestaña "Hoy": el pago que toca vence hoy. */
export const PORTFOLIO_TODAY_TAB = "today" satisfies (typeof PORTFOLIO_TABS)[number];

/** Pestaña "Al corriente": el pago que toca todavía no vence. */
export const PORTFOLIO_CURRENT_TAB = "current" satisfies (typeof PORTFOLIO_TABS)[number];

/** Pestaña "Renovaciones" (spec-42): créditos activos con `RENEWAL_REMAINING_PAYMENTS` pagos restantes o menos. */
export const PORTFOLIO_RENEWALS_TAB = "renewals" satisfies (typeof PORTFOLIO_TABS)[number];

/**
 * Pestaña interna de un crédito liquidado (spec-42, P6): ya cubrió su último pago, así que no está en vence hoy,
 * atrasados ni al corriente (ni cuenta como moroso); solo sale en Renovaciones. El panel no la pide.
 */
export const PORTFOLIO_SETTLED_TAB = "settled";

/** Cómo se aplicó un pago: comprobante validado en el panel, o "Pago físico" registrado por el equipo. */
export const CREDIT_PAYMENT_KINDS = ["PROOF", "PHYSICAL"] as const;

/** Por qué se cerró un pago: lo aplicado alcanzó el monto que tocaba, o el CSV trajo otra fecha ("el CSV manda"). */
export const CREDIT_PAYMENT_CLOSERS = ["PAYMENT", "CSV"] as const;

/**
 * Lo que un pago le hace a la racha del perfil del piloto (spec-33): `INCREMENT` +1 (cubierto a tiempo o 1 día hábil
 * tarde), `RESTART` = 1 (cubierto tarde o después del reinicio: es el primero de una racha nueva), `RESET` = 0 (el
 * reinicio automático), `DECREMENT` −1 sin bajar de 0 (se deshizo un +1), `CANCEL` = 0 (se deshizo un `RESTART`; WD:
 * "se pasa a 0 si ya iba tarde") y `KEEP` sin cambio (se deshizo un pago que ya no es el último efecto de racha
 * del crédito).
 */
export const CREDIT_STREAK_CHANGES = ["INCREMENT", "RESTART", "RESET", "DECREMENT", "CANCEL", "KEEP"] as const;

/**
 * Primer día de pago ("YYYY-MM-DD", México) que revisa el reinicio automático de la racha (spec-33, WD: "solo los pagos
 * cuyo día cae en la fecha del deploy o después"). Los pagos de antes no se reinician solos; los pagos registrados
 * cuentan igual para todos. Se ajusta al día real del deploy.
 */
export const CREDIT_STREAK_AUTO_RESET_START_DAY = "2026-12-09";
