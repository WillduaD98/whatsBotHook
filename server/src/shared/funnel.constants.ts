// Valores fijos del embudo de crédito (spec-14 tarea A): las etapas del prospecto en orden, la etapa de perdido, los
// motivos de perdido (los que pone el bot, los que pone el panel y los del bloqueo, spec-35), quién hace un cambio, las pestañas del tablero,
// las columnas que no son una etapa y quién mandó el último mensaje en las tarjetas (spec-30). Los types derivados
// viven en types/funnel.types.ts y types/funnelBoard.types.ts; el mapa de transiciones, en mappers/funnel.mapper.ts.

/**
 * Etapas del prospecto, en orden (WD 2026-12-07). El orden decide qué es "adelante" y "atrás" al mover una tarjeta.
 * La cartera (al corriente, atraso, mora…) es la tarea B y no entra aquí.
 */
export const FUNNEL_PROSPECT_STAGES = [
  "NUEVO",
  "CALIFICANDO",
  "SOLICITUD_COMPLETA",
  "CITA_AGENDADA",
  "EN_ANALISIS",
  "APROBADO",
  "CREDITO_COLOCADO"
] as const;

/** Etapa de quien se perdió: siempre lleva motivo y guarda la etapa en que estaba. */
export const FUNNEL_LOST_STAGE = "PERDIDO";

/** Todas las etapas que puede tener una persona del embudo. */
export const FUNNEL_STAGES = [...FUNNEL_PROSPECT_STAGES, FUNNEL_LOST_STAGE] as const;

/** Primera etapa: le escribe al bot por primera vez sin ser cliente (WD 2026-12-07). */
export const FUNNEL_NEW_STAGE = "NUEVO" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/** Entra (o vuelve a entrar) al flujo de prospectos. */
export const FUNNEL_QUALIFYING_STAGE = "CALIFICANDO" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/** Mandó su solicitud completa (el prospecto queda `POR_CONFIRMAR`). */
export const FUNNEL_SUBMITTED_STAGE = "SOLICITUD_COMPLETA" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/** El panel confirmó la visita y C2 salió. */
export const FUNNEL_VISIT_SCHEDULED_STAGE = "CITA_AGENDADA" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/** Ya tiene su crédito: aparece en la pestaña "Clientes". */
export const FUNNEL_PLACED_STAGE = "CREDITO_COLOCADO" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/** Frecuencia de pago del crédito que se captura al pasar a Crédito colocado (spec-46): "Semanal" o "Diario". */
export const PLACED_FREQUENCIES = ["SEMANAL", "DIARIO"] as const;

/**
 * Primera etapa que el bot ya no mueve (WD 2026-12-07, P1): de aquí en adelante solo se mueve a mano desde el panel.
 */
export const FUNNEL_FIRST_PANEL_ONLY_STAGE = "EN_ANALISIS" satisfies (typeof FUNNEL_PROSPECT_STAGES)[number];

/**
 * Motivos de perdido que pone el bot al salir del flujo: sin cobertura, sin negocio, no aceptó el aviso y abre pocos
 * días (spec-20).
 */
export const FUNNEL_BOT_LOST_REASONS = ["SIN_COBERTURA", "SIN_NEGOCIO", "NO_ACEPTO_AVISO", "ABRE_POCOS_DIAS"] as const;

/**
 * Motivos de perdido que pone el equipo desde el panel: rechazado en Buró, no cumplió condiciones (pasó la solicitud
 * pero se rechazó sin revisar buró, para el producto diario; spec-38), desistió o no contesta.
 */
export const FUNNEL_PANEL_LOST_REASONS = ["RECHAZADO_BURO", "NO_CUMPLE_CONDICIONES", "DESISTIO", "NO_CONTESTA"] as const;

/**
 * "No cumplió condiciones" (spec-44): el único motivo con el que el panel puede avisarle por WhatsApp al moverlo a
 * Perdido; además cierra su solicitud, y sacarlo de Perdido la reabre.
 */
export const FUNNEL_NOT_ELIGIBLE_REASON = "NO_CUMPLE_CONDICIONES" satisfies (typeof FUNNEL_PANEL_LOST_REASONS)[number];

/**
 * Motivos de perdido que solo pone el bloqueo (spec-35): cliente moroso o sospecha de fraude. Entran con el botón
 * "Bloquear" (o la detección de morosos), nunca con "Mover a…", y el bot no saca a nadie de ellos.
 */
export const FUNNEL_BLOCK_LOST_REASONS = ["CLIENTE_MOROSO", "SOSPECHA_FRAUDE"] as const;

/**
 * Todos los motivos de perdido. A mano ("Mover a…") se puede usar cualquiera del bot o del panel (WD 2026-12-07, P3);
 * los del bloqueo, no (spec-35).
 */
export const FUNNEL_LOST_REASONS = [...FUNNEL_BOT_LOST_REASONS, ...FUNNEL_PANEL_LOST_REASONS, ...FUNNEL_BLOCK_LOST_REASONS] as const;

/**
 * Quién puede hacer un cambio hoy: el bot o un usuario del panel. Es la lista del bloqueo de contactos (spec-35), que
 * no tiene acomodo inicial.
 */
export const LIVE_ACTOR_KINDS = ["BOT", "PANEL"] as const;

/** Quién hizo un cambio de etapa: el bot, un usuario del panel o el acomodo inicial (script de una sola vez). */
export const FUNNEL_ACTOR_KINDS = [...LIVE_ACTOR_KINDS, "MIGRACION"] as const;

/** Clase de quién mueve cuando es un usuario del panel (su nombre sale del token verificado). */
export const PANEL_ACTOR_KIND = "PANEL" satisfies (typeof LIVE_ACTOR_KINDS)[number];

/** Quién puede hacer un cambio que solo existe en el panel (la corrección del teléfono en la Cartera, spec-41). */
export const PANEL_ACTOR_KINDS = [PANEL_ACTOR_KIND] as const;

/** Quién mueve cuando es el bot (los movimientos automáticos del flujo de prospectos). */
export const FUNNEL_BOT_ACTOR = { kind: "BOT" } as const;

/** Quién mueve en el acomodo inicial de los prospectos que ya existían (script de una sola vez). */
export const FUNNEL_MIGRATION_ACTOR = { kind: "MIGRACION" } as const;

/** Pestañas del tablero del panel. */
export const FUNNEL_TABS = ["prospectos", "perdidos", "clientes", "asesor"] as const;

/** Columna de la pestaña "Clientes" con los clientes ya cargados del reporte del Piloto (`ClienteCredito`). */
export const FUNNEL_LOADED_CLIENTS_COLUMN = "CLIENTES_CARGADOS";

/** Columna única de la pestaña "Asesor": las conversaciones que están con una persona. */
export const FUNNEL_ASESOR_COLUMN = "ASESOR";

/**
 * Estado de la solicitud en la tarjeta de la pestaña "Atención personalizada" (spec-14 A4a): escribiendo su motivo,
 * en espera, o "Sin contestar" (salió de la cola a las 24 h sin respuesta del panel).
 */
export const FUNNEL_ATTENTION_CARD_STATUSES = ["WRITING", "QUEUED", "UNANSWERED"] as const;

/** Quién mandó el último mensaje de la conversación en la tarjeta (spec-30): el cliente, o nosotros (bot o equipo). */
export const FUNNEL_LAST_MESSAGE_SENDERS = ["CLIENT", "US"] as const;

/**
 * Columnas del tablero de prospectos cuyas tarjetas muestran quién mandó el último mensaje (spec-30, WD: "de momento
 * en solicitud completa, cita agendada"). En las demás columnas y pestañas no se calcula.
 */
export const FUNNEL_LAST_MESSAGE_STAGES = [FUNNEL_SUBMITTED_STAGE, FUNNEL_VISIT_SCHEDULED_STAGE] as const;
