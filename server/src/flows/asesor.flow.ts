// Flujo de "asesor" (estado ASESOR): mientras la conversación está en este estado, el bot NO responde
// automáticamente salvo un puñado de escapes explícitos (menú, FAQ). Invocado desde
// services/incomingSteps/asesor.step.ts cuando la conversación está en ASESOR_STAGE. Suscribir/dar de baja aquí se
// eliminó (spec-08).
import { updateConversationState } from "../services/context.service.js";
import { closeProspectForPerson } from "../services/prospect.service.js";
import { buildReply, detectIntent } from "../services/router.service.js";
import { ASESOR_INTENT, ASESOR_MENU_TEXT_FRAGMENTS, ASESOR_STAGE } from "../shared/asesor.constants.js";
import { MENU_FAQ_BUTTON_ID, NAV_FAQ_BUTTON_ID, NAV_MENU_BUTTON_ID } from "../shared/navigation.constants.js";
import type { AsesorFlowInput, AsesorFlowResult, EnterAsesorInput } from "../types/asesor.types.js";
import { createLogger } from "../utils/logger.js";
import { sendTextAndLog } from "./_shared.js";

const log = createLogger("asesor");

/**
 * Pasa la conversación a un humano: desde aquí el bot se queda callado salvo los escapes de `handleAsesorFlow`.
 * Entrada por texto (intención ASESOR), por el botón "Necesito ayuda" de la plantilla del piloto o desde renovación.
 * Si iba a medio flujo de prospectos, ese prospecto se cierra (`PASO_A_PERSONA`): un solo flujo activo (spec-11).
 */
export async function enterAsesor(input: EnterAsesorInput): Promise<void> {
  const { waId, sendOptions } = input;
  await closeProspectForPerson({ waId });
  await updateConversationState(waId, { stage: ASESOR_STAGE, lastIntent: ASESOR_INTENT });
  await sendTextAndLog({ waId, text: buildReply(ASESOR_INTENT), opts: sendOptions });
}

/** El texto pide salir del modo asesor al menú: contiene "menú" o "regres…" (forma `exitCandidate`), o es un saludo. */
function wantsMainMenu(input: AsesorFlowInput): boolean {
  const { exitCandidate, text } = input;
  const asksForMenu = ASESOR_MENU_TEXT_FRAGMENTS.some((fragment) => exitCandidate.includes(fragment));
  return asksForMenu || detectIntent(text) === "SALUDO";
}

/**
 * Máquina de estados de ASESOR (solo con la conversación en ASESOR_STAGE): botones de menú/FAQ y "menú" por texto
 * son escapes; cualquier otra cosa → el bot se queda callado esperando a la persona (atendido, sin responder).
 */
export async function handleAsesorFlow(input: AsesorFlowInput): Promise<AsesorFlowResult> {
  const { interactiveBtnId } = input;

  if (interactiveBtnId === NAV_MENU_BUTTON_ID) return { handled: true, goToMainMenu: true };
  if (interactiveBtnId === NAV_FAQ_BUTTON_ID || interactiveBtnId === MENU_FAQ_BUTTON_ID) {
    return { handled: true, goToFaqMenu: true };
  }
  if (wantsMainMenu(input)) return { handled: true, goToMainMenu: true };

  // Sin teléfono en el log (§18, §22).
  log.info("Bot silenciado: la conversación espera a un asesor humano");
  return { handled: true };
}
