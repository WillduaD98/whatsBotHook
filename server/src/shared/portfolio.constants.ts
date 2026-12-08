// Valores fijos del "Recordatorio" de la Cartera con las plantillas del piloto (spec-27, aprobado por WD el
// 2026-12-08): qué plantilla toca según los días que faltan para el pago y los 2 beneficios que el operador puede
// elegir para la de 2 días antes. El espejo del panel vive en client/src/lib/portfolio.ts. Los types, en
// types/portfolio.types.ts.

/**
 * Los 2 beneficios fijos de `faltan_dos_dias_pago_racha` (WD: "que de a elegir las 2 opciones"), en minúscula para
 * que entren en "puedes desbloquear: *{beneficio}* 🎁". El servidor acepta solo estos.
 */
export const PILOTO_REMINDER_BENEFITS = [
  "diferentes plazos en tu próximo crédito",
  "un monto más alto para tu próximo crédito"
] as const;

/**
 * La plantilla del piloto según los días que faltan para el pago, por posición: [0] el día de pago, [1] un día antes,
 * [2] dos días antes (WD: "los de -2 dias y -1 dia y el dia del pago").
 */
export const PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT = ["due_date_action", "streak_alert", "faltan_dos_dias_pago_racha"] as const;

/** La plantilla del piloto que pide elegir el beneficio. */
export const PILOTO_REMINDER_BENEFIT_TEMPLATE = "faltan_dos_dias_pago_racha";
