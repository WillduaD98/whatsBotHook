// Flujo de prospectos (spec-11 y spec-12): entrada por palabra de campaña o "información", el paso en curso, la
// ubicación que comparte el prospecto y la espera de su visita. Las tres entradas revisan primero el bloqueo del
// contacto (spec-35), y la que empieza una solicitud nueva, la detección de morosos. El paso real vive en `Prospect`; `Conversation.stage`
// solo lleva la marca `PROSPECTO` para que la escalera lo enrute.
import { buildVisitConfirmedText } from "../mappers/prospectApplicationMessages.mapper.js";
import { isLeaveFlowCommand } from "../mappers/incomingText.mapper.js";
import { updateConversationState } from "../services/context.service.js";
import { moveFunnelStageByBotSafely } from "../services/funnel.service.js";
import { findProspect, restartProspect } from "../services/prospect.service.js";
import { upcomingVisitDay } from "../mappers/prospect.mapper.js";
import { FUNNEL_BOT_ACTOR, FUNNEL_QUALIFYING_STAGE } from "../shared/funnel.constants.js";
import {
  PROSPECT_AWAITING_CONFIRMATION,
  PROSPECT_IN_PROGRESS,
  PROSPECT_INTENT,
  PROSPECT_NOT_ELIGIBLE,
  PROSPECT_STAGE
} from "../shared/prospect.constants.js";
import { PROSPECT_WELCOME_TEXT } from "../shared/prospectMessages.constants.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type {
  EnterProspectFlowInput,
  HandleProspectFlowInput,
  ProspectLocationInput,
  ProspectLookupInput,
  ProspectStep,
  ProspectStepHandler,
  ResendVisitInput
} from "../types/prospect.types.js";
import { formatSpanishDay } from "../utils/fecha.js";
import { sendTextAndLog } from "./_shared.js";
import { replyAsClosedProspect } from "./closedProspect.flow.js";
import { answeredAsBlocked, blockedAsLateClient } from "./contactBlock.flow.js";
import { addressProofStep, businessDescriptionStep, fullNameStep, openDaysStep, photosStep } from "./prospectApplication.flow.js";
import { amountStep, resultStep, termStep } from "./prospectCalculator.flow.js";
import { cityStep, locationStep, otherCityStep, otherStateStep, privacyStep, receiveProspectLocation, stateStep } from "./prospectCoverage.flow.js";
import { businessAgeStep, hasBusinessStep, mainActivityStep } from "./prospectFilter.flow.js";
import { askProspectStep, PROSPECT_HANDLED } from "./prospectQuestions.flow.js";

/** Ya no está contestando (no debería recibir mensajes como paso): menú principal. */
const finishedStep: ProspectStepHandler = async () => ({ handled: true, goToMainMenu: true });

/** Qué hace cada paso con lo que mandó el prospecto (solo con `outcome` EN_CURSO). */
const STEP_HANDLERS: Readonly<Record<ProspectStep, ProspectStepHandler>> = {
  HAS_BUSINESS: hasBusinessStep,
  BUSINESS_AGE: businessAgeStep,
  MAIN_ACTIVITY: mainActivityStep,
  STATE: stateStep,
  OTHER_STATE: otherStateStep,
  CITY: cityStep,
  OTHER_CITY: otherCityStep,
  PRIVACY: privacyStep,
  LOCATION: locationStep,
  AMOUNT: amountStep,
  TERM: termStep,
  RESULT: resultStep,
  BUSINESS_DESCRIPTION: businessDescriptionStep,
  OPEN_DAYS: openDaysStep,
  PHOTOS: photosStep,
  FULL_NAME: fullNameStep,
  ADDRESS_PROOF: addressProofStep,
  AWAITING_VISIT: finishedStep,
  DONE: finishedStep
};

/**
 * Marca la conversación como "va en el flujo de prospectos" para que la escalera lo enrute aquí. Borra los datos de
 * otro flujo que fuera a la mitad (`slots`): un solo flujo activo por conversación (WD, 2026-12-04).
 */
async function markInProspectFlow(input: ProspectLookupInput): Promise<void> {
  await updateConversationState({ waId: input.waId, patch: { stage: PROSPECT_STAGE, lastIntent: PROSPECT_INTENT, slots: {} } });
}

/** Si tiene una visita confirmada que no ha pasado, le manda C2 otra vez. `true` si la mandó. */
async function resentUpcomingVisit(input: ResendVisitInput): Promise<boolean> {
  const { waId, opts, prospect } = input;
  const visitDay = prospect ? upcomingVisitDay({ prospect, now: new Date() }) : null;
  if (!visitDay) return false;
  const text = buildVisitConfirmedText({ visitDayText: formatSpanishDay({ day: visitDay }) });
  await sendTextAndLog({ waId, text, opts });
  return true;
}

/**
 * Entrada por palabra de campaña, "información" o pedir persona sin ser cliente:
 * - contacto bloqueado (spec-35) → el mensaje neutro (uno cada 24 h) y nada más, antes incluso de reenviar C2;
 * - "No cumplió condiciones" (spec-44) → su motivo (uno cada 24 h); no se reinicia: solo el panel lo reactiva;
 * - visita confirmada que no ha pasado → C2 otra vez;
 * - a la mitad → se le repite la pregunta en la que va;
 * - solicitud POR_CONFIRMAR → C-espera (nunca se reinicia: se borraría la solicitud);
 * - nunca entró, ya terminó o salió → si tiene pagos atrasados en la Cartera, se bloquea solo como moroso (spec-35),
 *   salvo que el equipo lo haya desbloqueado a mano (queda marcado para atención y sigue normal);
 *   si no, empieza de nuevo con la bienvenida (T1) y la pregunta 1 (T2), y en el embudo pasa a CALIFICANDO si el bot
 *   lo puede mover (spec-14).
 */
export async function enterProspectFlow(input: EnterProspectFlowInput): Promise<void> {
  const { waId, opts } = input;
  if (await answeredAsBlocked({ waId, opts })) return;
  const current = await findProspect({ waId });
  if (current?.outcome === PROSPECT_NOT_ELIGIBLE) {
    await replyAsClosedProspect({ waId, opts, outcome: current.outcome, sentMedia: false });
    return;
  }
  if (await resentUpcomingVisit({ waId, opts, prospect: current })) return;
  if (current && (current.outcome === PROSPECT_IN_PROGRESS || current.outcome === PROSPECT_AWAITING_CONFIRMATION)) {
    await markInProspectFlow({ waId });
    await askProspectStep({ flow: { waId, opts, prospect: current }, step: current.step });
    return;
  }
  if (await blockedAsLateClient({ waId, opts })) return;
  await markInProspectFlow({ waId });
  const prospect = await restartProspect({ waId });
  await moveFunnelStageByBotSafely({ waId, to: FUNNEL_QUALIFYING_STAGE, actor: FUNNEL_BOT_ACTOR });
  await sendTextAndLog({ waId, text: PROSPECT_WELCOME_TEXT, opts });
  await askProspectStep({ flow: { waId, opts, prospect }, step: prospect.step });
}

/**
 * Mensaje de un prospecto en el flujo. Si el contacto está bloqueado (spec-35), recibe el mensaje neutro (uno cada
 * 24 h) y no avanza. "menú" / "regresar" sacan al menú principal sin avanzar (si vuelve con una palabra de campaña,
 * sigue donde iba). Con la solicitud POR_CONFIRMAR, cualquier otra cosa recibe C-espera. Si ya no está en curso, va
 * al menú principal.
 */
export async function handleProspectFlow(input: HandleProspectFlowInput): Promise<FlowStepResult> {
  const { waId, opts, reply } = input;
  if (await answeredAsBlocked({ waId, opts })) return PROSPECT_HANDLED;
  const prospect = await findProspect({ waId });
  if (!prospect) return { handled: true, goToMainMenu: true };
  if (reply.type !== "interactive" && isLeaveFlowCommand({ text: reply.text })) return { handled: true, goToMainMenu: true };
  if (prospect.outcome === PROSPECT_AWAITING_CONFIRMATION) {
    await askProspectStep({ flow: { waId, opts, prospect }, step: prospect.step });
    return PROSPECT_HANDLED;
  }
  if (prospect.outcome !== PROSPECT_IN_PROGRESS) return { handled: true, goToMainMenu: true };
  return STEP_HANDLERS[prospect.step]({ flow: { waId, opts, prospect }, reply });
}

/**
 * Ubicación compartida por WhatsApp. Si el prospecto está en el paso de ubicación (T7), la clasifica y sigue; si no,
 * devuelve `false` y la ubicación sigue como mensaje normal. Si está en ese paso pero el contacto está bloqueado
 * (spec-35), recibe el mensaje neutro (uno cada 24 h) y no avanza.
 */
export async function handleProspectLocation(input: ProspectLocationInput): Promise<boolean> {
  const { waId, opts, location } = input;
  const prospect = await findProspect({ waId });
  if (!prospect || prospect.outcome !== PROSPECT_IN_PROGRESS || prospect.step !== "LOCATION") return false;
  if (await answeredAsBlocked({ waId, opts })) return true;
  await markInProspectFlow({ waId });
  await receiveProspectLocation({ flow: { waId, opts, prospect }, location });
  return true;
}
