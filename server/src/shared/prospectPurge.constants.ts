// Valores fijos de la limpieza de prospectos inactivos (spec-34): las etapas y desenlaces que protegen a una persona
// del borrado, de dónde llegó (para el registro de análisis) y la etiqueta de quien no está en el embudo.
import { FUNNEL_PROSPECT_STAGES, FUNNEL_VISIT_SCHEDULED_STAGE } from "./funnel.constants.js";
import { PROSPECT_AWAITING_CONFIRMATION, PROSPECT_VISIT_CONFIRMED } from "./prospect.constants.js";

/**
 * Etapas del embudo desde la cita en adelante: nadie en ellas se borra (WD), ni un Perdido que había llegado a una de
 * ellas (D1: ante la duda, se queda). Sale del orden de `FUNNEL_PROSPECT_STAGES`: una etapa nueva después de la cita
 * queda protegida sola.
 */
export const PURGE_PROTECTED_FUNNEL_STAGES = FUNNEL_PROSPECT_STAGES.slice(
  FUNNEL_PROSPECT_STAGES.indexOf(FUNNEL_VISIT_SCHEDULED_STAGE)
);

/** Desenlaces de la solicitud que protegen del borrado: por confirmar o con la cita confirmada. */
export const PURGE_PROTECTED_PROSPECT_OUTCOMES = [PROSPECT_AWAITING_CONFIRMATION, PROSPECT_VISIT_CONFIRMED] as const;

/** De dónde llegó la persona, para el análisis: un anuncio, una palabra de campaña o directo (sin ninguno). */
export const PROSPECT_ARCHIVE_ORIGINS = ["AD", "CAMPAIGN", "DIRECT"] as const;

/** Etapa del aviso para quien se va a borrar y no tiene tarjeta en el embudo. */
export const PURGE_NO_FUNNEL_STAGE = "SIN_ETAPA";
