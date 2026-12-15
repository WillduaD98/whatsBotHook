// Valores del flujo de renovación del piloto: estados de una cita, pasos de la conversación, la llave de sus slots y el
// prefijo de las opciones de plazo. Una sola fuente para el schema de BD, el Zod del panel, los mappers y el flujo; los
// types derivados viven en types/renovacion.types.ts. Todos estos valores se guardan en BD o viajan en los botones:
// no cambian aunque el código esté en inglés.

/**
 * Estados de una cita de renovación: `pendiente_confirmacion` = el bot la agendó para mañana y un asesor debe
 * confirmarla; `pendiente_fecha` = el cliente eligió "Otro día" y un asesor debe contactarlo para fijar la fecha. Los
 * demás los pone una persona en el panel: `cita_confirmada` = el asesor confirmó la cita (spec-55 E3c, sin efecto);
 * `por_confirmar_renovacion` = falta confirmar si se le entrega (no cuenta); `renovado` = se le entregó (+1 renovación
 * y +1 nivel); `no_renovo` = cerrada sin contar (spec-55 E3a).
 */
export const RENEWAL_APPOINTMENT_STATUS = {
  PENDING_CONFIRMATION: "pendiente_confirmacion",
  PENDING_DATE: "pendiente_fecha",
  CONFIRMED: "cita_confirmada",
  RENEWAL_TO_CONFIRM: "por_confirmar_renovacion",
  RENEWED: "renovado",
  NOT_RENEWED: "no_renovo"
} as const;

/**
 * Citas que nadie ha confirmado todavía (spec-55 E3c): el cliente aún puede cambiarles la fecha desde el bot
 * ("Cambiar fecha").
 */
export const UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES = [
  RENEWAL_APPOINTMENT_STATUS.PENDING_CONFIRMATION,
  RENEWAL_APPOINTMENT_STATUS.PENDING_DATE
] as const;

/**
 * Citas de una renovación en curso (spec-55 E3c): mientras haya una, el bot no abre otra renovación, y el panel le
 * puede cambiar la fecha. "Renovado" y "No renovó" están cerradas.
 */
export const OPEN_RENEWAL_APPOINTMENT_STATUSES = [
  ...UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES,
  RENEWAL_APPOINTMENT_STATUS.CONFIRMED,
  RENEWAL_APPOINTMENT_STATUS.RENEWAL_TO_CONFIRM
] as const;

/** Prefijo de los stages del flujo de renovación en la conversación (`RENOVACION:*`). */
export const RENEWAL_STAGE_PREFIX = "RENOVACION:";

/**
 * Pasos del flujo de renovación (stages `RENOVACION:*` de la conversación), en orden: oferta (solo si entró
 * escribiendo "renovar") → monto → plazo → programar (cuota estimada) → cita (mañana u otro día). `cambiar_fecha`
 * (spec-55 E3c): ya tiene una cita sin confirmar y se le ofreció el botón "Cambiar fecha", que lleva a la pregunta de
 * la cita para ESA cita.
 */
export const RENEWAL_STAGES = {
  OFFER: `${RENEWAL_STAGE_PREFIX}oferta`,
  AMOUNT: `${RENEWAL_STAGE_PREFIX}monto`,
  TERM: `${RENEWAL_STAGE_PREFIX}plazo`,
  SCHEDULE: `${RENEWAL_STAGE_PREFIX}programar`,
  APPOINTMENT: `${RENEWAL_STAGE_PREFIX}cita`,
  CHANGE_DATE: `${RENEWAL_STAGE_PREFIX}cambiar_fecha`
} as const;

/** Llave de `Conversation.slots` donde el flujo guarda monto y plazo (`slots.renovacion`). */
export const RENEWAL_SLOT_KEY = "renovacion";

/** Prefijo del id de cada opción de la lista de plazos (`RENOV_PLAZO_8`). */
export const RENEWAL_TERM_OPTION_PREFIX = "RENOV_PLAZO_";
