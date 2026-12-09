// Piezas comunes del flujo de prospectos (spec-11 y spec-12): la pregunta de cada paso, avanzar de paso (guarda y
// pregunta lo siguiente), terminar (guarda el desenlace, se despide y suelta la conversación) y repetir la pregunta
// ante una respuesta fuera de lugar.
import { botLostReasonForOutcome } from "../mappers/funnel.mapper.js";
import { buildAmountList, buildBusinessAgeList, buildCityList, buildOpenDaysList, buildResultText, buildStateList, buildTermList } from "../mappers/prospectMessages.mapper.js";
import { isPlazoSemanas } from "../mappers/clienteCredito.mapper.js";
import { selectableCities, selectableStates } from "../mappers/prospect.mapper.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { updateConversationState } from "../services/context.service.js";
import { loadActiveCoverage } from "../services/coverageTree.service.js";
import { moveFunnelStageByBotSafely } from "../services/funnel.service.js";
import { FUNNEL_BOT_ACTOR, FUNNEL_LOST_STAGE } from "../shared/funnel.constants.js";
import { advanceProspect, finishProspect } from "../services/prospect.service.js";
import {
  ADDRESS_PROOF_TEXT,
  AWAITING_CONFIRMATION_TEXT,
  BUSINESS_DESCRIPTION_TEXT,
  BUSINESS_PHOTOS_TEXT,
  FULL_NAME_TEXT
} from "../shared/prospectApplicationMessages.constants.js";
import {
  HAS_BUSINESS_BUTTONS,
  HAS_BUSINESS_TEXT,
  LOCATION_REQUEST_TEXT,
  MAIN_ACTIVITY_BUTTONS,
  MAIN_ACTIVITY_TEXT,
  OTHER_CITY_TEXT,
  OTHER_STATE_TEXT,
  PRIVACY_NOTICE_BUTTONS,
  PRIVACY_NOTICE_TEXT,
  RESULT_BUTTONS,
  USE_BUTTONS_TEXT
} from "../shared/prospectMessages.constants.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type {
  AskProspectStepInput,
  EndProspectInput,
  MoveProspectInput,
  ProspectFlowInput,
  ProspectQuestion,
  ProspectStep
} from "../types/prospect.types.js";
import { sendButtonsAndLog, sendListAndLog, sendTextAndLog } from "./_shared.js";
import { sendLocationRequestAndLog } from "./prospectLocationRequest.flow.js";

/** El paso atendió el mensaje (la escalera termina). */
export const PROSPECT_HANDLED: FlowStepResult = { handled: true };

/** T5 con los estados activos de hoy (si ya no hay ninguno, solo queda "Otro estado"). */
const askState: ProspectQuestion = async ({ flow }) => {
  const coverage = await loadActiveCoverage();
  await sendListAndLog({ waId: flow.waId, list: buildStateList({ states: selectableStates({ coverage }) }), opts: flow.opts });
};

/** T6 con las ciudades activas del estado que eligió. */
const askCity: ProspectQuestion = async ({ flow }) => {
  const coverage = await loadActiveCoverage();
  const cities = selectableCities({ coverage, stateId: flow.prospect.stateId });
  await sendListAndLog({ waId: flow.waId, list: buildCityList({ cities }), opts: flow.opts });
};

/** T10 con el monto, el plazo y el pago que ya se guardaron. */
const askResult: ProspectQuestion = async ({ flow }) => {
  const { amount, termWeeks, weeklyPayment } = flow.prospect;
  if (amount == null || weeklyPayment == null || termWeeks == null || !isPlazoSemanas(termWeeks)) {
    throw new Error("Prospecto en RESULT sin monto, plazo o pago guardado");
  }
  const body = buildResultText({ amount, termWeeks, weeklyPayment });
  await sendButtonsAndLog({ waId: flow.waId, body, buttons: RESULT_BUTTONS, opts: flow.opts });
};

/** Lo que pregunta cada paso. En la espera de la cita (C1 ya enviado) "la pregunta" es C-espera; `DONE` no pregunta. */
const STEP_QUESTIONS: Readonly<Record<ProspectStep, ProspectQuestion>> = {
  HAS_BUSINESS: ({ flow }) =>
    sendButtonsAndLog({ waId: flow.waId, body: HAS_BUSINESS_TEXT, buttons: HAS_BUSINESS_BUTTONS, opts: flow.opts }),
  BUSINESS_AGE: ({ flow }) => sendListAndLog({ waId: flow.waId, list: buildBusinessAgeList(), opts: flow.opts }),
  MAIN_ACTIVITY: ({ flow }) =>
    sendButtonsAndLog({ waId: flow.waId, body: MAIN_ACTIVITY_TEXT, buttons: MAIN_ACTIVITY_BUTTONS, opts: flow.opts }),
  STATE: askState,
  OTHER_STATE: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: OTHER_STATE_TEXT, opts: flow.opts }),
  CITY: askCity,
  OTHER_CITY: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: OTHER_CITY_TEXT, opts: flow.opts }),
  PRIVACY: ({ flow }) =>
    sendButtonsAndLog({ waId: flow.waId, body: PRIVACY_NOTICE_TEXT, buttons: PRIVACY_NOTICE_BUTTONS, opts: flow.opts }),
  LOCATION: ({ flow }) => sendLocationRequestAndLog({ waId: flow.waId, body: LOCATION_REQUEST_TEXT, opts: flow.opts }),
  AMOUNT: ({ flow }) => sendListAndLog({ waId: flow.waId, list: buildAmountList(), opts: flow.opts }),
  TERM: ({ flow }) => sendListAndLog({ waId: flow.waId, list: buildTermList(), opts: flow.opts }),
  RESULT: askResult,
  BUSINESS_DESCRIPTION: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: BUSINESS_DESCRIPTION_TEXT, opts: flow.opts }),
  OPEN_DAYS: ({ flow }) => sendListAndLog({ waId: flow.waId, list: buildOpenDaysList(), opts: flow.opts }),
  PHOTOS: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: BUSINESS_PHOTOS_TEXT, opts: flow.opts }),
  FULL_NAME: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: FULL_NAME_TEXT, opts: flow.opts }),
  ADDRESS_PROOF: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: ADDRESS_PROOF_TEXT, opts: flow.opts }),
  AWAITING_VISIT: ({ flow }) => sendTextAndLog({ waId: flow.waId, text: AWAITING_CONFIRMATION_TEXT, opts: flow.opts }),
  DONE: async () => undefined
};

/** Manda la pregunta del paso. */
export async function askProspectStep(input: AskProspectStepInput): Promise<void> {
  await STEP_QUESTIONS[input.step]({ flow: input.flow });
}

/** Pregunta de texto libre sin texto (T5b, T6b, N1, D1): se repite tal cual, sin "elige un botón". */
export async function askProspectQuestionAgain(input: ProspectFlowInput): Promise<FlowStepResult> {
  await askProspectStep({ flow: input.flow, step: input.flow.prospect.step });
  return PROSPECT_HANDLED;
}

/**
 * Avanza al paso `to` y manda su pregunta. Si el prospecto ya no estaba en el paso que contestó (otro mensaje ganó),
 * no se manda nada: ese otro mensaje ya contestó.
 */
export async function moveProspect(input: MoveProspectInput): Promise<FlowStepResult> {
  const { flow, to } = input;
  const updated = await advanceProspect({ waId: flow.waId, from: flow.prospect.step, to, set: input.set, flags: input.flags });
  if (updated) await askProspectStep({ flow: { ...flow, prospect: updated }, step: to });
  return PROSPECT_HANDLED;
}

/**
 * Termina el flujo con su desenlace, lo pasa a PERDIDO en el embudo si el desenlace lo pierde (sin cobertura, sin
 * negocio, no aceptó el aviso; spec-14), se despide (si hay texto) y regresa la conversación al bot normal. Si el
 * prospecto ya no estaba en el paso que contestó (otro mensaje ganó), no hace nada más: ese otro mensaje ya contestó.
 */
export async function endProspect(input: EndProspectInput): Promise<FlowStepResult> {
  const { flow, outcome, text } = input;
  const finished = await finishProspect({ waId: flow.waId, from: flow.prospect.step, outcome, set: input.set, flags: input.flags });
  if (!finished) return PROSPECT_HANDLED;
  const lostReason = botLostReasonForOutcome({ outcome });
  if (lostReason) await moveFunnelStageByBotSafely({ waId: flow.waId, to: FUNNEL_LOST_STAGE, lostReason, actor: FUNNEL_BOT_ACTOR });
  await updateConversationState({
    waId: flow.waId,
    patch: { stage: CONVERSATION_START_STAGE, lastIntent: CONVERSATION_START_INTENT }
  });
  if (text) await sendTextAndLog({ waId: flow.waId, text, opts: flow.opts });
  return PROSPECT_HANDLED;
}

/** Respuesta fuera de lugar: "Elige una opción de los botones 👇" y la misma pregunta otra vez. */
export async function repeatProspectQuestion(input: ProspectFlowInput): Promise<FlowStepResult> {
  const { flow } = input;
  await sendTextAndLog({ waId: flow.waId, text: USE_BUTTONS_TEXT, opts: flow.opts });
  await askProspectStep({ flow, step: flow.prospect.step });
  return PROSPECT_HANDLED;
}
