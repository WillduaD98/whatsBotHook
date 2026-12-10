// Reglas puras del prospecto cerrado que vuelve a escribir (spec-43; spec-44 suma "No cumplió condiciones", que cierra
// el panel): qué texto de cierre le toca, qué mensaje le toca contestar con él (no los botones ni los comandos
// "menú"/"regresar"; el reinicio solo pasa si lo cerró el bot), y si los medios de un prospecto se guardan (no si está
// cerrado o no ha aceptado el aviso, §18). La exclusión de cliente la hace `isKnownClient` antes.
import { CLIENTE_STAGE_PREFIX } from "../shared/cliente.constants.js";
import { MENU_KEYWORD } from "../shared/navigation.constants.js";
import { PROSPECT_CLOSED_OUTCOMES, PROSPECT_IN_PROGRESS, PROSPECT_NOT_ELIGIBLE } from "../shared/prospect.constants.js";
import { FEW_OPEN_DAYS_TEXT } from "../shared/prospectApplicationMessages.constants.js";
import {
  NO_COVERAGE_TEXT,
  NO_COVERAGE_ZONE_TEXT,
  NOT_ELIGIBLE_TEXT,
  NOT_YET_IN_BUSINESS_TEXT,
  PRIVACY_REJECTED_MEDIA_TEXT,
  PRIVACY_REJECTED_TEXT
} from "../shared/prospectMessages.constants.js";
import { RENEWAL_STAGE_PREFIX } from "../shared/renovacion.constants.js";
import type {
  ClientConversationInput,
  ClosedOutcome,
  ClosedOutcomeInput,
  ClosedReplyTextInput,
  ClosedRestartInput,
  MediaStorageInput
} from "../types/closedProspect.types.js";
import type { IncomingMessageContext } from "../types/incomingMessage.types.js";
import { asksForInformation } from "./incomingMessage.mapper.js";
import { isReturnToMenuCommand } from "./incomingText.mapper.js";
import { detectIntent } from "./intent.mapper.js";

/** El texto con que se cerró a cada uno, el mismo que recibe si vuelve a escribir (con medio, el aviso aparte). */
const CLOSED_REPLY_TEXTS: Readonly<Record<ClosedOutcome, string>> = {
  SIN_COBERTURA_ESTADO: NO_COVERAGE_TEXT,
  SIN_COBERTURA_CIUDAD: NO_COVERAGE_TEXT,
  SIN_COBERTURA_ZONA: NO_COVERAGE_ZONE_TEXT,
  NO_ACEPTO_AVISO: PRIVACY_REJECTED_TEXT,
  ABRE_POCOS_DIAS: FEW_OPEN_DAYS_TEXT,
  SALIO_VOY_A_EMPEZAR: NOT_YET_IN_BUSINESS_TEXT,
  NO_CUMPLE_CONDICIONES: NOT_ELIGIBLE_TEXT
};

/** El desenlace como cierre, o `undefined` si no lo es (en curso, con una persona, bloqueado…). */
function closedOutcomeOf(input: ClosedOutcomeInput): ClosedOutcome | undefined {
  return PROSPECT_CLOSED_OUTCOMES.find((outcome) => outcome === input.outcome);
}

/**
 * El texto que recibe un prospecto cerrado que vuelve a escribir: el de su cierre; quien no aceptó el aviso y manda un
 * medio recibe el que le pide no mandarlos. `null` si el desenlace no es un cierre.
 */
export function closedReplyTextOf(input: ClosedReplyTextInput): string | null {
  const outcome = closedOutcomeOf({ outcome: input.outcome });
  if (outcome === undefined) return null;
  if (outcome === "NO_ACEPTO_AVISO" && input.sentMedia) return PRIVACY_REJECTED_MEDIA_TEXT;
  return CLOSED_REPLY_TEXTS[outcome];
}

/**
 * La parte de "es cliente" que se ve en la conversación: ya verificado, o a medio flujo de cliente o de renovación.
 * `isKnownClient` la completa con su perfil y su crédito por teléfono.
 */
export function isClientConversation(input: ClientConversationInput): boolean {
  const { stage, clienteVerificado } = input;
  return clienteVerificado || stage.startsWith(CLIENTE_STAGE_PREFIX) || stage.startsWith(RENEWAL_STAGE_PREFIX);
}

/** Pide reiniciar la solicitud: palabra de campaña o "información" (E27) o la intención SOLICITUD (E30). */
function asksToRestart(context: IncomingMessageContext): boolean {
  const { signals, content } = context;
  if (signals.campaignKeyword !== null || asksForInformation({ text: signals.menuCandidate })) return true;
  return detectIntent({ text: content.text }) === "SOLICITUD";
}

/**
 * El mensaje reinicia la solicitud de este cerrado: pide reiniciar y lo cerró el bot. "No cumplió condiciones" no se
 * reinicia (spec-44): solo el panel lo reactiva, así que recibe su motivo.
 */
export function restartsClosedProspect(input: ClosedRestartInput): boolean {
  return input.outcome !== PROSPECT_NOT_ELIGIBLE && asksToRestart(input.context);
}

/** "menú" (E18) o una orden de regresar (E17): un cerrado los usa como los botones (spec-43, decisión b). */
function isMenuCommand(context: IncomingMessageContext): boolean {
  const { signals } = context;
  return signals.menuCandidate === MENU_KEYWORD || isReturnToMenuCommand({ text: signals.exitCandidate });
}

/**
 * Si a un prospecto cerrado se le puede contestar este mensaje con su cierre (E11b): texto libre o un medio, que no
 * sea un botón ni una lista, ni "menú"/"regresar". El cliente (`isKnownClient`) y el reinicio
 * (`restartsClosedProspect`) se revisan después.
 */
export function isClosedReplyCandidate(context: IncomingMessageContext): boolean {
  return context.content.type !== "interactive" && !isMenuCommand(context);
}

/**
 * Si los medios del mensaje (adjunto o coordenadas) de alguien que no es cliente (eso lo revisa antes
 * `isKnownClient`) se guardan: sí si nunca entró al flujo; no si es un prospecto cerrado ni uno en curso que no ha
 * aceptado el aviso (minimización, §18).
 */
export function mediaStorageAllowed(input: MediaStorageInput): boolean {
  const { prospect } = input;
  if (!prospect) return true;
  if (closedOutcomeOf({ outcome: prospect.outcome }) !== undefined) return false;
  return prospect.outcome !== PROSPECT_IN_PROGRESS || Boolean(prospect.privacyAcceptedAt);
}
