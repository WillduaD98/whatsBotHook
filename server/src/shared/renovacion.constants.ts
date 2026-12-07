// Valores del flujo de renovación del piloto: estados de una cita, pasos de la conversación, la llave de sus slots y el
// prefijo de las opciones de plazo. Una sola fuente para el schema de BD, el Zod del panel, los mappers y el flujo; los
// types derivados viven en types/renovacion.types.ts. Todos estos valores se guardan en BD o viajan en los botones:
// no cambian aunque el código esté en inglés.

/**
 * Estados de una cita de renovación: `pendiente_confirmacion` = el bot la agendó para mañana y un asesor debe
 * confirmarla; `pendiente_fecha` = el cliente eligió "Otro día" y un asesor debe contactarlo para fijar la fecha.
 */
export const RENEWAL_APPOINTMENT_STATUS = {
  PENDING_CONFIRMATION: "pendiente_confirmacion",
  PENDING_DATE: "pendiente_fecha"
} as const;

/** Prefijo de los stages del flujo de renovación en la conversación (`RENOVACION:*`). */
export const RENEWAL_STAGE_PREFIX = "RENOVACION:";

/**
 * Pasos del flujo de renovación (stages `RENOVACION:*` de la conversación), en orden: oferta (solo si entró
 * escribiendo "renovar") → monto → plazo → programar (cuota estimada) → cita (mañana u otro día).
 */
export const RENEWAL_STAGES = {
  OFFER: `${RENEWAL_STAGE_PREFIX}oferta`,
  AMOUNT: `${RENEWAL_STAGE_PREFIX}monto`,
  TERM: `${RENEWAL_STAGE_PREFIX}plazo`,
  SCHEDULE: `${RENEWAL_STAGE_PREFIX}programar`,
  APPOINTMENT: `${RENEWAL_STAGE_PREFIX}cita`
} as const;

/** Llave de `Conversation.slots` donde el flujo guarda monto y plazo (`slots.renovacion`). */
export const RENEWAL_SLOT_KEY = "renovacion";

/** Prefijo del id de cada opción de la lista de plazos (`RENOV_PLAZO_8`). */
export const RENEWAL_TERM_OPTION_PREFIX = "RENOV_PLAZO_";
