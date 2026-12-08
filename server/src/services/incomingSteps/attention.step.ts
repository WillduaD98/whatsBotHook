// Grupo 2 de la escalera (spec-14 A4a; reemplaza al grupo E7 de asesor): la atención personalizada. Va antes que la
// navegación, el flujo de prospectos y las palabras de campaña, para que "atención personalizada" y el botón
// "Atención personal" funcionen desde cualquier parte. En la cola (ASESOR) el bot se calla: mientras la persona escribe
// su motivo todo se suma; ya en espera, solo los escapes de siempre.
import {
  answerAttentionQuestion,
  enterAttention,
  enterAttentionForRejectedProof,
  handleQueueEscapes,
  writeAttentionReason
} from "../../flows/attention.flow.js";
import { sendFaqMenu } from "../../flows/faq.flow.js";
import { isAttentionEntry } from "../../mappers/attention.mapper.js";
import { readRejectedProofButton } from "../../mappers/paymentProof.mapper.js";
import { ASESOR_STAGE } from "../../shared/asesor.constants.js";
import { ATTENTION_STAGE } from "../../shared/attention.constants.js";
import type { AttentionMessageInput } from "../../types/attention.types.js";
import type { IncomingMessageContext, StepOutcome } from "../../types/incomingMessage.types.js";
import { releaseExpiredAttention } from "../asesorQueue.service.js";
import { HANDLED, NEXT, mainMenuHandled, resolveFlowResult, sendOpts } from "./stepHelpers.js";

/** El mensaje como lo reciben las piezas del flujo de atención. */
function toAttentionMessage(context: IncomingMessageContext): AttentionMessageInput {
  const { type, text, interactiveBtnId } = context.content;
  return { waId: context.waId, type, text, interactiveBtnId, opts: sendOpts(context) };
}

/** En la cola: escribiendo el motivo → se suma; en espera (o en la cola vieja) → escapes de menú y FAQ, si no, calla. */
async function queueMessage(context: IncomingMessageContext): Promise<StepOutcome> {
  if (context.conversation.attentionStatus === "WRITING") {
    await writeAttentionReason(toAttentionMessage(context));
    return HANDLED;
  }
  const { text, interactiveBtnId } = context.content;
  const result = handleQueueEscapes({ text, interactiveBtnId, exitCandidate: context.signals.exitCandidate });
  // Mismo orden que antes: menú principal → FAQ → atendido.
  if (result.goToMainMenu) return mainMenuHandled(context);
  if (result.goToFaqMenu) await sendFaqMenu({ waId: context.waId, page: 1, opts: sendOpts(context) });
  return HANDLED;
}

/**
 * Grupo 2: la cola, el botón del aviso de comprobante rechazado (spec-19, por su id y antes de la frase), la entrada
 * (frase o botón) y las preguntas de nombre y motivo, en ese orden. Si la conversación ya
 * venció en la cola (24 h sin movimiento), sale y el mensaje sigue la escalera como en la atención libre.
 */
export async function attentionStep(context: IncomingMessageContext): Promise<StepOutcome> {
  const { stage, attentionStatus } = context.conversation;
  if (stage === ASESOR_STAGE && !(await releaseExpiredAttention({ waId: context.waId }))) return queueMessage(context);
  const rejectedProofId = readRejectedProofButton({ interactiveBtnId: context.content.interactiveBtnId });
  if (rejectedProofId !== null) {
    await enterAttentionForRejectedProof({ waId: context.waId, proofId: rejectedProofId, sendOptions: sendOpts(context) });
    return HANDLED;
  }
  if (isAttentionEntry(context.content)) {
    await enterAttention({ waId: context.waId, sendOptions: sendOpts(context) });
    return HANDLED;
  }
  if (stage !== ATTENTION_STAGE || attentionStatus === null) return NEXT;
  const result = await answerAttentionQuestion({ ...toAttentionMessage(context), status: attentionStatus });
  return resolveFlowResult({ context, result });
}
