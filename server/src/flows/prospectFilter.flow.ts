// Filtro del flujo de prospectos (spec-11, T2–T4): ¿tiene negocio?, ¿cuánto tiempo tiene? y ¿es su actividad
// principal? "Voy a empezar" termina; "Menos de 6 meses" y "Tengo otro trabajo" se marcan, no se rechazan. Al terminar
// el filtro, si el panel no tiene ningún estado con cobertura, termina sin cobertura (T-SIN).
import { businessAgeFromReply } from "../mappers/prospectMessages.mapper.js";
import { selectableStates } from "../mappers/prospect.mapper.js";
import { loadActiveCoverage } from "../services/coverageTree.service.js";
import { PROSPECT_REPLY_IDS, YOUNG_BUSINESS_AGE } from "../shared/prospect.constants.js";
import { NO_COVERAGE_TEXT, NOT_YET_IN_BUSINESS_TEXT } from "../shared/prospectMessages.constants.js";
import type { ProspectStepHandler } from "../types/prospect.types.js";
import { endProspect, moveProspect, repeatProspectQuestion } from "./prospectQuestions.flow.js";

/** T2: "Sí, tengo negocio" → T3; "Voy a empezar" → T2b y termina. */
export const hasBusinessStep: ProspectStepHandler = async ({ flow, reply }) => {
  switch (reply.buttonId) {
    case PROSPECT_REPLY_IDS.HAS_BUSINESS_YES:
      return moveProspect({ flow, to: "BUSINESS_AGE", set: { hasBusiness: true } });
    case PROSPECT_REPLY_IDS.HAS_BUSINESS_NO:
      return endProspect({ flow, outcome: "SALIO_VOY_A_EMPEZAR", set: { hasBusiness: false }, text: NOT_YET_IN_BUSINESS_TEXT });
    default:
      return repeatProspectQuestion({ flow });
  }
};

/** T3: guarda el tiempo del negocio (menos de 6 meses se marca) → T4. */
export const businessAgeStep: ProspectStepHandler = async ({ flow, reply }) => {
  const businessAge = businessAgeFromReply({ buttonId: reply.buttonId });
  if (!businessAge) return repeatProspectQuestion({ flow });
  const flags = businessAge === YOUNG_BUSINESS_AGE ? (["NEGOCIO_MENOS_6_MESES"] as const) : [];
  return moveProspect({ flow, to: "MAIN_ACTIVITY", set: { businessAge }, flags });
};

/**
 * T4: guarda si es su actividad principal ("Tengo otro trabajo" se marca) → T5. Sin ningún estado activo con ciudad
 * activa en el panel → T-SIN y termina.
 */
export const mainActivityStep: ProspectStepHandler = async ({ flow, reply }) => {
  const { MAIN_ACTIVITY_YES, MAIN_ACTIVITY_NO } = PROSPECT_REPLY_IDS;
  if (reply.buttonId !== MAIN_ACTIVITY_YES && reply.buttonId !== MAIN_ACTIVITY_NO) return repeatProspectQuestion({ flow });
  const isMainActivity = reply.buttonId === MAIN_ACTIVITY_YES;
  const flags = isMainActivity ? [] : (["OTRA_ACTIVIDAD"] as const);
  const coverage = await loadActiveCoverage();
  if (selectableStates({ coverage }).length === 0) {
    return endProspect({ flow, outcome: "SIN_COBERTURA_ESTADO", set: { isMainActivity }, flags, text: NO_COVERAGE_TEXT });
  }
  return moveProspect({ flow, to: "STATE", set: { isMainActivity }, flags });
};
