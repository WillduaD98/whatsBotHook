// Valores fijos de la bitácora de recordatorios de pago (spec-50 E3): los turnos del día, los estados de cada fila, los
// motivos de "Recordatorios no enviados" y las dos ventanas de envío. Solo valores: los types viven en
// types/paymentReminderLog.types.ts.

/**
 * Turnos de un pago (spec-50, sección 1): 2 y 1 días hábiles antes, el día del pago a las 9:00 y a las 18:00, 1 y 2
 * días hábiles de atraso y moroso (3 o más, todos los días hábiles); y el gancho de renovación (spec-55 E2, a las
 * 9:00, una vez por crédito). En este orden se lista el reporte.
 */
export const PAYMENT_REMINDER_TURNS = [
  "ANTES_2",
  "ANTES_1",
  "DIA_MANANA",
  "DIA_TARDE",
  "ATRASO_1",
  "ATRASO_2",
  "MOROSO",
  "GANCHO_RENOVACION"
] as const;

/**
 * Turno del gancho de renovación (spec-55 E2): sale en la ventana de la mañana, después de los recordatorios de pago,
 * y su reclamo aparta el "una sola vez por crédito" (`hookOnceKey`).
 */
export const RENEWAL_HOOK_TURN = "GANCHO_RENOVACION";

/**
 * Turnos del día del pago (`due_date_action`): una persona puede reenviarlos a mano aunque ya hayan salido (WD, spec-50
 * E3 R1 "Reenvío manual"); solo se frena si se están mandando en ese momento.
 */
export const PAYMENT_REMINDER_DUE_DAY_TURNS = ["DIA_MANANA", "DIA_TARDE"] as const;

/** Turnos de atraso: los únicos que apaga "Con acuerdo" (spec-50, Q5). */
export const PAYMENT_REMINDER_LATE_TURNS = ["ATRASO_1", "ATRASO_2", "MOROSO"] as const;

/**
 * Estado de una fila (spec-50, Bordes 6 y P4 corregido): `PENDIENTE` se puede reclamar otra vez dentro de la ventana;
 * `ENVIANDO` ya está reclamada; `ENVIADO`, `NO_ENVIADO` y `OMITIDO` (llegó comprobante antes de las 18:00, o hay uno en revisión en un
 * atraso) son finales.
 */
export const PAYMENT_REMINDER_LOG_STATUSES = ["PENDIENTE", "ENVIANDO", "ENVIADO", "NO_ENVIADO", "OMITIDO"] as const;

/**
 * Por qué no salió (o aún no sale, si la fila sigue `PENDIENTE`): sin teléfono, faltan datos, tope de 3 plantillas por
 * hora, Meta lo rechazó, se cerró la ventana sin mandarlo o no se sabe si salió (P4 corregido); del gancho (spec-55
 * E2), falta la imagen del nivel del cliente o no se pudo subir a WhatsApp.
 */
export const PAYMENT_REMINDER_NOT_SENT_REASONS = [
  "SIN_TELEFONO",
  "FALTAN_DATOS",
  "TOPE_PLANTILLAS",
  "META_RECHAZO",
  "FUERA_DE_VENTANA",
  "ENVIO_INCIERTO",
  "FALTA_IMAGEN_NIVEL",
  "SUBIDA_IMAGEN_FALLO"
] as const;

/** Llave del único documento de `PaymentReminderSettings` (el día desde el que el barrido manda, spec-50 E3 R1). */
export const PAYMENT_REMINDER_SETTINGS_KEY = "PAYMENT_REMINDERS";

/** Quién lo mandó: el barrido automático o una persona con el botón "Recordatorio" de la Cartera (Bordes 7). */
export const PAYMENT_REMINDER_SOURCES = ["AUTOMATICO", "MANUAL"] as const;

/** Las dos ventanas de envío del día (spec-50, Bordes 1): la mañana (9:00 a 12:00) y la tarde (18:00 a 20:00). */
export const PAYMENT_REMINDER_WINDOWS = ["MANANA", "TARDE"] as const;

/**
 * El dato que falta cuando el cliente no tiene perfil del piloto: de ahí salen la racha, el nivel y el límite de sus
 * plantillas (spec-27). El panel lo muestra como "racha" (Bordes 9).
 */
export const PILOTO_PROFILE_MISSING_FIELD = "racha";
