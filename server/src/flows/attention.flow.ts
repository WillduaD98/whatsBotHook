// Flujo de la solicitud de atención personalizada (spec-14 A4a). `enterAttention` es el único punto de entrada (frase,
// botón "Atención personal", "Necesito ayuda" del piloto y renovación): pregunta el nombre (si no lo tenemos) y el
// motivo; con el primer mensaje del motivo la conversación entra a la cola (ASESOR) y el bot se calla. Mientras la
// persona escribe, todo texto se suma al motivo (WD: sin detectar palabras) hasta "Es todo ✅"; ya en espera, solo los
// escapes de siempre (menú, preguntas frecuentes). Lo llama services/incomingSteps/attention.step.ts.
import { env } from "../config/env.js";
import { buildUnknownEscalationText, readAttentionName } from "../mappers/attention.mapper.js";
import { detectIntent } from "../mappers/intent.mapper.js";
import {
  appendAttentionReason,
  findKnownName,
  queueAttention,
  saveAttentionName,
  startAttention,
  startAttentionReason
} from "../services/attention.service.js";
import { closeProspectForPerson } from "../services/prospect.service.js";
import { ASESOR_MENU_TEXT_FRAGMENTS } from "../shared/asesor.constants.js";
import { ATTENTION_DONE_BUTTON_ID } from "../shared/attention.constants.js";
import {
  ATTENTION_ANYTHING_ELSE_TEXT,
  ATTENTION_DONE_BUTTON,
  ATTENTION_NAME_QUESTION_TEXT,
  ATTENTION_QUEUED_TEXT,
  ATTENTION_REASON_QUESTION_TEXT,
  UNKNOWN_ESCALATION_BUTTONS
} from "../shared/attentionMessages.constants.js";
import { MENU_FAQ_BUTTON_ID, NAV_FAQ_BUTTON_ID, NAV_MENU_BUTTON_ID } from "../shared/navigation.constants.js";
import type {
  AttentionAnswerInput,
  AttentionMessageInput,
  EnterAttentionInput,
  QueueEscapeInput,
  QueueEscapeResult
} from "../types/attention.types.js";
import type { FlowStepResult } from "../types/incomingMessage.types.js";
import type { LoggedSendTarget } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { sendButtonsAndLog, sendTextAndLog } from "./_shared.js";

const log = createLogger("attention");

/** Atendido sin pasar a otro lado. */
const ATTENDED: FlowStepResult = { handled: true };

/**
 * Empieza una solicitud de atención personalizada (cualquiera puede pedirla). Si iba a medio flujo de prospectos, ese
 * prospecto se cierra (`PASO_A_PERSONA`, spec-11). Si ya tenemos su nombre, pregunta directo el motivo.
 */
export async function enterAttention(input: EnterAttentionInput): Promise<void> {
  const { waId, sendOptions } = input;
  const [knownName] = await Promise.all([findKnownName({ waId }), closeProspectForPerson({ waId })]);
  const status = await startAttention({ waId, knownName });
  const question = status === "ASKING_NAME" ? ATTENTION_NAME_QUESTION_TEXT : ATTENTION_REASON_QUESTION_TEXT;
  await sendTextAndLog({ waId, text: question, opts: sendOptions });
}

/** Nombre: si no sirve (vacío o muy largo) se vuelve a pedir; si sirve, se guarda y se pregunta el motivo. */
async function answerName(input: AttentionMessageInput): Promise<void> {
  const { waId, opts } = input;
  const name = readAttentionName({ text: input.text });
  if (name === null) return sendTextAndLog({ waId, text: ATTENTION_NAME_QUESTION_TEXT, opts });
  if (await saveAttentionName({ waId, name })) await sendTextAndLog({ waId, text: ATTENTION_REASON_QUESTION_TEXT, opts });
}

/**
 * Primer mensaje del motivo: entra a la cola y se pregunta, una sola vez, si es todo. Si otro mensaje ya la había
 * metido a la cola, este se suma al motivo. Sin texto (p. ej. una foto sin pie) se vuelve a preguntar.
 */
async function answerReason(input: AttentionMessageInput): Promise<void> {
  const { waId, text, opts } = input;
  if (!text.trim()) return sendTextAndLog({ waId, text: ATTENTION_REASON_QUESTION_TEXT, opts });
  if (!(await startAttentionReason({ waId, text }))) return appendAttentionReason({ waId, text });
  await sendButtonsAndLog({ waId, body: ATTENTION_ANYTHING_ELSE_TEXT, buttons: [ATTENTION_DONE_BUTTON], opts });
}

/**
 * Respuesta mientras el bot pregunta (stage `ATENCION`). Un botón no es respuesta: sigue la escalera (p. ej. "Menú").
 */
export async function answerAttentionQuestion(input: AttentionAnswerInput): Promise<FlowStepResult> {
  if (input.interactiveBtnId) return { handled: false };
  if (input.status === "ASKING_NAME") {
    await answerName(input);
    return ATTENDED;
  }
  if (input.status === "ASKING_REASON") {
    await answerReason(input);
    return ATTENDED;
  }
  return { handled: false };
}

/**
 * Mientras la persona escribe su motivo ("Escribiendo…"): "Es todo ✅" la deja en espera con la confirmación; todo
 * texto se suma al motivo sin respuesta (WD: sin detectar palabras); lo demás (otros botones, fotos) se ignora en
 * silencio.
 */
export async function writeAttentionReason(input: AttentionMessageInput): Promise<void> {
  const { waId, type, text, interactiveBtnId, opts } = input;
  if (interactiveBtnId === ATTENTION_DONE_BUTTON_ID) {
    if (await queueAttention({ waId })) await sendTextAndLog({ waId, text: ATTENTION_QUEUED_TEXT, opts });
    return;
  }
  if (!interactiveBtnId && type === "text" && text.trim()) await appendAttentionReason({ waId, text });
}

/** El texto pide salir de la cola al menú: contiene "menú" o "regres…" (forma `exitCandidate`), o es un saludo. */
function wantsMainMenu(input: QueueEscapeInput): boolean {
  const { exitCandidate, text } = input;
  const asksForMenu = ASESOR_MENU_TEXT_FRAGMENTS.some((fragment) => exitCandidate.includes(fragment));
  return asksForMenu || detectIntent({ text }) === "SALUDO";
}

/**
 * En espera (o en la cola vieja, sin solicitud): botones de menú/FAQ y "menú" por texto son escapes, como siempre;
 * cualquier otra cosa → el bot se queda callado esperando al equipo (atendido, sin responder).
 */
export function handleQueueEscapes(input: QueueEscapeInput): QueueEscapeResult {
  const { interactiveBtnId } = input;
  if (interactiveBtnId === NAV_MENU_BUTTON_ID) return { handled: true, goToMainMenu: true };
  if (interactiveBtnId === NAV_FAQ_BUTTON_ID || interactiveBtnId === MENU_FAQ_BUTTON_ID) {
    return { handled: true, goToFaqMenu: true };
  }
  if (wantsMainMenu(input)) return { handled: true, goToMainMenu: true };
  // Sin teléfono en el log (§18, §22).
  log.info("Bot silenciado: la conversación espera al equipo");
  return ATTENDED;
}

/** 3.er "no entendí" seguido: el teléfono de contacto (si hay) y los botones "Atención personal" y "Menú". */
export async function sendUnknownEscalation(input: LoggedSendTarget): Promise<void> {
  const { waId, opts } = input;
  const body = buildUnknownEscalationText({ contactTel: env.CONTACTO_TEL });
  await sendButtonsAndLog({ waId, body, buttons: UNKNOWN_ESCALATION_BUTTONS, opts });
}
