// Cobertura del flujo de prospectos (spec-11, T5–T7): estado (u "Otro estado"), ciudad (u "Otra ciudad"), aviso de
// privacidad y ubicación del negocio. La ubicación se clasifica con las zonas del panel (spec-10): sin cobertura
// termina; revisar o con cobertura sigue a la calculadora sin que el prospecto vea la diferencia. Sin ubicación no se
// sigue (WD, 2026-12-04).
import { cityFromReply, stateFromReply } from "../mappers/prospectMessages.mapper.js";
import { classifyProspectLocation, selectableCities, selectableStates, toProspectFreeText } from "../mappers/prospect.mapper.js";
import { loadActiveCoverage } from "../services/coverageTree.service.js";
import { MAX_PROSPECT_OTHER_PLACE_LENGTH } from "../shared/limits.constants.js";
import { OUTSIDE_CHOSEN_CITY_FLAG, PROSPECT_REPLY_IDS } from "../shared/prospect.constants.js";
import {
  LOCATION_RETRY_TEXT,
  NO_COVERAGE_TEXT,
  NO_COVERAGE_ZONE_TEXT,
  PRIVACY_REJECTED_TEXT
} from "../shared/prospectMessages.constants.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type {
  OtherPlaceAnswerInput,
  ProspectStepHandler,
  ReceiveProspectLocationInput
} from "../types/prospect.types.js";
import { sendLocationRequestAndLog } from "./prospectLocationRequest.flow.js";
import {
  askProspectQuestionAgain,
  endProspect,
  moveProspect,
  PROSPECT_HANDLED,
  repeatProspectQuestion
} from "./prospectQuestions.flow.js";

/**
 * T5b/T6b: guarda lo que escribió (recortado al tope) en su campo y termina sin cobertura (T-SIN). Sin texto, se le
 * vuelve a pedir.
 */
async function answerOtherPlace(input: OtherPlaceAnswerInput): Promise<FlowStepResult> {
  const { step, field, outcome } = input;
  const { flow, reply } = step;
  const text = toProspectFreeText({ text: reply.text, maxLength: MAX_PROSPECT_OTHER_PLACE_LENGTH });
  if (reply.type !== "text" || !text) return askProspectQuestionAgain({ flow });
  const set = field === "otherStateText" ? { otherStateText: text } : { otherCityText: text };
  return endProspect({ flow, outcome, set, text: NO_COVERAGE_TEXT });
}

/** T5: un estado de la lista → T6; "Otro estado" → T5b. Un estado que ya no se ofrece repite la pregunta. */
export const stateStep: ProspectStepHandler = async ({ flow, reply }) => {
  if (reply.buttonId === PROSPECT_REPLY_IDS.OTHER_STATE) return moveProspect({ flow, to: "OTHER_STATE" });
  const coverage = await loadActiveCoverage();
  const state = stateFromReply({ states: selectableStates({ coverage }), buttonId: reply.buttonId });
  if (!state) return repeatProspectQuestion({ flow });
  return moveProspect({ flow, to: "CITY", set: { stateId: state._id } });
};

/** T5b: "Otro estado" → T-SIN y termina con SIN_COBERTURA_ESTADO. */
export const otherStateStep: ProspectStepHandler = (step) =>
  answerOtherPlace({ step, field: "otherStateText", outcome: "SIN_COBERTURA_ESTADO" });

/** T6: una ciudad de la lista → aviso de privacidad; "Otra ciudad" → T6b. */
export const cityStep: ProspectStepHandler = async ({ flow, reply }) => {
  if (reply.buttonId === PROSPECT_REPLY_IDS.OTHER_CITY) return moveProspect({ flow, to: "OTHER_CITY" });
  const coverage = await loadActiveCoverage();
  const cities = selectableCities({ coverage, stateId: flow.prospect.stateId });
  const city = cityFromReply({ cities, buttonId: reply.buttonId });
  if (!city) return repeatProspectQuestion({ flow });
  return moveProspect({ flow, to: "PRIVACY", set: { cityId: city._id } });
};

/** T6b: "Otra ciudad" → T-SIN y termina con SIN_COBERTURA_CIUDAD. */
export const otherCityStep: ProspectStepHandler = (step) =>
  answerOtherPlace({ step, field: "otherCityText", outcome: "SIN_COBERTURA_CIUDAD" });

/** T-AVISO: "Acepto" guarda la fecha → T7; "No acepto" → se despide y termina. */
export const privacyStep: ProspectStepHandler = async ({ flow, reply }) => {
  switch (reply.buttonId) {
    case PROSPECT_REPLY_IDS.PRIVACY_ACCEPT:
      return moveProspect({ flow, to: "LOCATION", set: { privacyAcceptedAt: new Date() } });
    case PROSPECT_REPLY_IDS.PRIVACY_REJECT:
      return endProspect({ flow, outcome: "NO_ACEPTO_AVISO", text: PRIVACY_REJECTED_TEXT });
    default:
      return repeatProspectQuestion({ flow });
  }
};

/** T7b: mandó otra cosa en lugar de la ubicación → se le repite el botón "Enviar ubicación", sin salida. */
export const locationStep: ProspectStepHandler = async ({ flow }) => {
  await sendLocationRequestAndLog({ waId: flow.waId, body: LOCATION_RETRY_TEXT, opts: flow.opts });
  return PROSPECT_HANDLED;
};

/**
 * Ubicación del negocio (T7): sin cobertura → T-SIN-ZONA y termina; revisar o con cobertura → monto (T8). Se guardan la
 * ubicación, el tipo de zona y la zona que lo decidió; fuera de la ciudad elegida se marca, no se rechaza.
 */
export async function receiveProspectLocation(input: ReceiveProspectLocationInput): Promise<FlowStepResult> {
  const { flow, location } = input;
  const coverage = await loadActiveCoverage();
  const outcome = classifyProspectLocation({ coverage, location, cityId: flow.prospect.cityId });
  const set = { location, coverageKind: outcome.kind, ...(outcome.matchedCircleId && { matchedCircleId: outcome.matchedCircleId }) };
  if (outcome.kind === "SIN_COBERTURA") {
    return endProspect({ flow, outcome: "SIN_COBERTURA_ZONA", set, text: NO_COVERAGE_ZONE_TEXT });
  }
  const flags = outcome.outsideChosenCity ? ([OUTSIDE_CHOSEN_CITY_FLAG] as const) : [];
  return moveProspect({ flow, to: "AMOUNT", set, flags });
}
