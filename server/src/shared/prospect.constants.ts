// Valores fijos del bot de prospectos (spec-11 y spec-12): la marca de la conversación, los pasos, las marcas y
// desenlaces del prospecto, el catálogo de montos, las respuestas del filtro y de los días que abre, y los tipos de
// archivo que acepta. Los textos del bot viven en shared/prospectMessages.constants.ts (parte 1) y
// shared/prospectApplicationMessages.constants.ts (parte 2); los types derivados, en types/prospect.types.ts; las
// transiciones permitidas entre pasos, en mappers/prospect.mapper.ts (junto a la regla que las usa).

/**
 * Marca de `Conversation.stage` mientras el prospecto va en el flujo nuevo: la escalera lo enruta con ella; el paso
 * real vive en `Prospect.step` (spec-11).
 */
export const PROSPECT_STAGE = "PROSPECTO";

/** `Conversation.lastIntent` mientras va en el flujo de prospectos. */
export const PROSPECT_INTENT = "PROSPECTO";

/**
 * Pasos del flujo, en orden: filtro (negocio, tiempo, actividad) → estado (u "Otro estado") → ciudad (u "Otra
 * ciudad") → aviso de privacidad → ubicación → monto → plazo → resultado (parte 1, spec-11) → qué vende → días que
 * abre → 3 fotos → nombre → comprobante de domicilio → espera la cita (parte 2, spec-12). `DONE` = terminó (ver
 * `outcome`).
 */
export const PROSPECT_STEPS = [
  "HAS_BUSINESS",
  "BUSINESS_AGE",
  "MAIN_ACTIVITY",
  "STATE",
  "OTHER_STATE",
  "CITY",
  "OTHER_CITY",
  "PRIVACY",
  "LOCATION",
  "AMOUNT",
  "TERM",
  "RESULT",
  "BUSINESS_DESCRIPTION",
  "OPEN_DAYS",
  "PHOTOS",
  "FULL_NAME",
  "ADDRESS_PROOF",
  "AWAITING_VISIT",
  "DONE"
] as const;

/**
 * Pasos en los que un prospecto atorado recibe recordatorios (spec-53): de "¿Tienes un negocio?" al comprobante de
 * domicilio. `AWAITING_VISIT` y `DONE` quedan fuera.
 */
export const PROSPECT_REMINDER_STEPS = [
  "HAS_BUSINESS",
  "BUSINESS_AGE",
  "MAIN_ACTIVITY",
  "STATE",
  "OTHER_STATE",
  "CITY",
  "OTHER_CITY",
  "PRIVACY",
  "LOCATION",
  "AMOUNT",
  "TERM",
  "RESULT",
  "BUSINESS_DESCRIPTION",
  "OPEN_DAYS",
  "PHOTOS",
  "FULL_NAME",
  "ADDRESS_PROOF"
] as const satisfies readonly (typeof PROSPECT_STEPS)[number][];

/** Primer paso al entrar (o volver a entrar) al flujo: "¿Tienes un negocio funcionando hoy?". */
export const PROSPECT_FIRST_STEP = "HAS_BUSINESS";

/**
 * Marcas del expediente: no rechazan, avisan al equipo (spec-11). `FOTO_REPETIDA`: una de sus fotos ya está en la
 * solicitud de otro prospecto (misma huella; spec-12).
 */
export const PROSPECT_FLAGS = ["NEGOCIO_MENOS_6_MESES", "OTRA_ACTIVIDAD", "UBICACION_FUERA_DE_CIUDAD", "FOTO_REPETIDA"] as const;

/** Marca cuando una de sus fotos ya está en la solicitud de otro prospecto (misma huella; spec-12). */
export const REPEATED_PHOTO_FLAG = "FOTO_REPETIDA" satisfies (typeof PROSPECT_FLAGS)[number];

/**
 * Marca cuando la ubicación de su negocio cae en una zona con cobertura, pero fuera de la ciudad que eligió (spec-11);
 * la ficha del embudo la muestra como aviso junto a "Negocio" (spec-28).
 */
export const OUTSIDE_CHOSEN_CITY_FLAG = "UBICACION_FUERA_DE_CIUDAD" satisfies (typeof PROSPECT_FLAGS)[number];

/**
 * Cómo va o cómo terminó el prospecto. `POR_CONFIRMAR`: mandó su solicitud completa y espera que el equipo confirme
 * la visita desde el panel; `CITA_CONFIRMADA`: el panel ya confirmó el día (spec-12); `BLOQUEADO`: se cerró porque se
 * bloqueó el contacto (spec-35); `NO_CUMPLE_CONDICIONES`: el panel lo movió a Perdido con ese motivo (spec-44).
 */
export const PROSPECT_OUTCOMES = [
  "EN_CURSO",
  "SALIO_VOY_A_EMPEZAR",
  "SIN_COBERTURA_ESTADO",
  "SIN_COBERTURA_CIUDAD",
  "SIN_COBERTURA_ZONA",
  "NO_ACEPTO_AVISO",
  "ABRE_POCOS_DIAS",
  "PASO_A_PERSONA",
  "POR_CONFIRMAR",
  "CITA_CONFIRMADA",
  "BLOQUEADO",
  "NO_CUMPLE_CONDICIONES"
] as const;

/**
 * Desenlace cuando el panel lo movió a Perdido por "No cumplió condiciones" (spec-44): la solicitud se cierra (sale de
 * "Por confirmar") y, si el panel lo saca de Perdido, vuelve a como iba (`outcomeBeforeLost`).
 */
export const PROSPECT_NOT_ELIGIBLE = "NO_CUMPLE_CONDICIONES" satisfies (typeof PROSPECT_OUTCOMES)[number];

/**
 * Desenlaces cerrados (spec-43 y spec-44): si vuelve a escribir, recibe el texto de su cierre (uno cada 24 h) y sus
 * medios no se guardan. Los del bot se reinician con la palabra de campaña o "Solicitud"; `NO_CUMPLE_CONDICIONES` no
 * (solo el panel lo reactiva). `SALIO_VOY_A_EMPEZAR` es el "sin negocio" del embudo. No entran `PASO_A_PERSONA` ni
 * `BLOQUEADO` (ese tiene su mensaje neutro, spec-35).
 */
export const PROSPECT_CLOSED_OUTCOMES = [
  "SIN_COBERTURA_ESTADO",
  "SIN_COBERTURA_CIUDAD",
  "SIN_COBERTURA_ZONA",
  "NO_ACEPTO_AVISO",
  "ABRE_POCOS_DIAS",
  "SALIO_VOY_A_EMPEZAR",
  PROSPECT_NOT_ELIGIBLE
] as const satisfies readonly (typeof PROSPECT_OUTCOMES)[number][];

/** Desenlace de la solicitud que se cerró porque se bloqueó el contacto (spec-35): sale de "Por confirmar". */
export const PROSPECT_BLOCKED = "BLOQUEADO" satisfies (typeof PROSPECT_OUTCOMES)[number];

/** Desenlace mientras la solicitud completa espera que el panel confirme la visita (spec-12, C1). */
export const PROSPECT_AWAITING_CONFIRMATION = "POR_CONFIRMAR";

/** Desenlace cuando el panel confirmó el día de la visita (spec-12, C2). */
export const PROSPECT_VISIT_CONFIRMED = "CITA_CONFIRMADA";

/**
 * Desenlace cuando la conversación pasa con una persona a medio flujo: el prospecto se cierra y el bot deja de
 * preguntarle (un solo flujo activo por conversación, WD 2026-12-04).
 */
export const PROSPECT_HANDED_TO_PERSON = "PASO_A_PERSONA";

/** Desenlace mientras el prospecto sigue contestando. */
export const PROSPECT_IN_PROGRESS = "EN_CURSO";

/** Respuestas de "¿Cuánto tiempo tiene tu negocio?" (T3), en el orden de la lista. */
export const BUSINESS_AGES = ["MENOS_6_MESES", "DE_6_A_12_MESES", "DE_1_A_3_ANOS", "MAS_DE_3_ANOS"] as const;

/** Respuesta de T3 que se marca (`NEGOCIO_MENOS_6_MESES`); no se rechaza. */
export const YOUNG_BUSINESS_AGE = "MENOS_6_MESES";

/** Montos de la calculadora (T8), en pesos: catálogo del negocio, no un límite (spec-11). */
export const PROSPECT_AMOUNTS = [3_000, 5_000, 8_000, 10_000, 15_000, 20_000] as const;

/**
 * Respuestas de "¿Qué días abre tu negocio?" (N2) que se ofrecen, en el orden de la lista (spec-20, aprobado por WD).
 */
export const OFFERED_OPEN_DAYS = [
  "TODOS_LOS_DIAS",
  "LUNES_A_SABADO",
  "LUNES_A_VIERNES",
  "CASI_TODOS_LOS_DIAS",
  "SOLO_FINES_DE_SEMANA",
  "NINGUNA"
] as const;

/**
 * Valores de días que puede tener un prospecto guardado: los que se ofrecen más `OTROS_DIAS`, que ofrecía la lista
 * anterior (spec-12) y ya no se ofrece, pero sigue en prospectos viejos (enum del modelo y salida al panel).
 */
export const OPEN_DAYS = [...OFFERED_OPEN_DAYS, "OTROS_DIAS"] as const;

/** Respuestas de N2 con las que el prospecto se descarta: abre pocos días (spec-20, WD). */
export const DISQUALIFYING_OPEN_DAYS = ["SOLO_FINES_DE_SEMANA", "NINGUNA"] as const;

/** Tipos reales de archivo que se aceptan como foto del negocio (F1): imágenes. */
export const BUSINESS_PHOTO_KINDS = ["jpeg", "png", "webp"] as const;

/** Tipos reales de archivo que se aceptan como comprobante de domicilio (D2): imagen o PDF. */
export const ADDRESS_PROOF_KINDS = ["jpeg", "png", "webp", "pdf"] as const;

/**
 * Prefijo de los ids de cada lista del flujo: la opción es `<prefijo><valor>` (`PRS_STATE_<id del estado>`,
 * `PRS_CITY_<id de la ciudad>`, `PRS_AGE_<respuesta>`, `PRS_AMOUNT_<pesos>`, `PRS_TERM_<semanas>`,
 * `PRS_DAYS_<respuesta>`).
 */
export const PROSPECT_ROW_PREFIXES = {
  STATE: "PRS_STATE_",
  CITY: "PRS_CITY_",
  AGE: "PRS_AGE_",
  AMOUNT: "PRS_AMOUNT_",
  TERM: "PRS_TERM_",
  DAYS: "PRS_DAYS_"
} as const;

/** Ids de los botones y de las opciones fijas del flujo (`MENU_APPLY`: "Quiero un crédito" del menú principal). */
export const PROSPECT_REPLY_IDS = {
  MENU_APPLY: "MENU_CREDITO",
  HAS_BUSINESS_YES: "PRS_HAS_BUSINESS_YES",
  HAS_BUSINESS_NO: "PRS_HAS_BUSINESS_NO",
  MAIN_ACTIVITY_YES: "PRS_MAIN_ACTIVITY_YES",
  MAIN_ACTIVITY_NO: "PRS_MAIN_ACTIVITY_NO",
  OTHER_STATE: "PRS_STATE_OTHER",
  OTHER_CITY: "PRS_CITY_OTHER",
  PRIVACY_ACCEPT: "PRS_PRIVACY_ACCEPT",
  PRIVACY_REJECT: "PRS_PRIVACY_REJECT",
  RESULT_CONTINUE: "PRS_RESULT_CONTINUE",
  RESULT_CHANGE_AMOUNT: "PRS_RESULT_CHANGE_AMOUNT"
} as const;
