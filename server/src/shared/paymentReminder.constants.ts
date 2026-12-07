// Listas del recordatorio de pago que el equipo manda desde el panel (plantillas de Meta): los tipos y qué datos pide
// cada uno. Solo constantes; sus types derivados viven en types/paymentReminder.types.ts (§2, §4).

/** Tipos de recordatorio: antes del pago, el día del pago y tres niveles de atraso. */
export const PAYMENT_REMINDER_KINDS = ["antes", "hoy", "atraso", "atraso2", "atrasolargo"] as const;

/**
 * Datos obligatorios de cada tipo, en el orden en que salen en el 400 "Missing fields: …". Son también las variables
 * que recibe la plantilla y las que se guardan en el historial.
 */
export const PAYMENT_REMINDER_REQUIRED_FIELDS = {
  antes: ["nombre", "fecha", "monto", "clabe", "referencia"],
  hoy: ["monto", "clabe", "referencia"],
  atraso: ["clabe", "referencia"],
  atraso2: ["nombre", "clabe", "referencia"],
  atrasolargo: ["nombre", "clabe", "referencia"]
} as const;
