// Grupo 1 de la escalera (spec-02 inventario E1–E6): botones y adjuntos que se atienden antes que todo, aunque la
// conversación esté con un asesor o a medio flujo (son acciones explícitas del cliente sobre un mensaje nuevo).
// E2 (botón "Recibir Consejo Semanal") se eliminó (spec-08) y E1 (botón "Regresar" de la pre-solicitud vieja) se
// eliminó con ella (spec-12): esos botones de mensajes viejos siguen la escalera como cualquier otro mensaje.
import { CLIENTE_STAGES } from "../../shared/cliente.constants.js";
import { handlePilotoPaymentButton, receiveLinkedReceipt } from "../../flows/pilotoPago.flow.js";
import { explainStreak } from "../../flows/pilotoRacha.flow.js";
import { enterRenewal } from "../../flows/renovacion.flow.js";
import {
  isAutomaticReceipt,
  isStreakButton,
  pilotoPaymentButtonFromMessage,
  renewalEntryFromMessage
} from "../../mappers/pilotoBoton.mapper.js";
import type { IncomingMessageContext, IncomingRule, StepOutcome } from "../../types/incomingMessage.types.js";
import { HANDLED, NEXT, handledIf, runRules, sendOpts, tappedButtonText } from "./stepHelpers.js";

/** E3: botón de pago del piloto (plantilla due_date_action o "🧾 Mandar comprobante"). */
const pilotoPaymentButton: IncomingRule = async (context) => {
  const { type, interactiveBtnId } = context.content;
  const button = pilotoPaymentButtonFromMessage({ type, buttonText: tappedButtonText(context), interactiveBtnId });
  if (!button) return NEXT;
  await handlePilotoPaymentButton({
    waId: context.waId,
    button,
    stage: context.conversation.stage,
    slots: context.conversation.slots,
    senderPhoneNumberId: context.phoneNumberId
  });
  return HANDLED;
};

/** E4: botón de plantilla "¿Para qué sirve mi racha?". */
const streakButton: IncomingRule = async (context) => {
  if (!isStreakButton({ type: context.content.type, buttonText: tappedButtonText(context) })) return NEXT;
  await explainStreak({ waId: context.waId, opts: sendOpts(context) });
  return HANDLED;
};

/** E5: foto/PDF descargado de un cliente ligado → comprobante. Solo termina si quedó ligado; si no, sigue. */
const automaticReceipt: IncomingRule = async (context) => {
  const { mediaUrl, conversation } = context;
  const { type, mimeType } = context.content;
  if (!mediaUrl) return NEXT;
  if (!isAutomaticReceipt({ type, mediaUrl, stage: conversation.stage, pendingReceiptStage: CLIENTE_STAGES.RECEIPT_PENDING })) {
    return NEXT;
  }
  const received = await receiveLinkedReceipt({
    waId: context.waId,
    stage: conversation.stage,
    type,
    mediaUrl,
    mimeType,
    slots: conversation.slots,
    senderPhoneNumberId: context.phoneNumberId
  });
  return handledIf({ acted: received });
};

/** E6: botón del gancho de renovación (plantilla). */
const renewalHookButton: IncomingRule = async (context) => {
  const { type, text } = context.content;
  if (renewalEntryFromMessage({ type, buttonText: tappedButtonText(context), text }) !== "TEMPLATE") return NEXT;
  await enterRenewal({
    waId: context.waId,
    entry: "TEMPLATE",
    slots: context.conversation.slots,
    senderPhoneNumberId: context.phoneNumberId
  });
  return HANDLED;
};

/** Reglas del grupo 1, en el orden del inventario (E3–E6). */
const SPECIAL_BUTTON_RULES: readonly IncomingRule[] = [pilotoPaymentButton, streakButton, automaticReceipt, renewalHookButton];

/** Grupo 1 (E3–E6), en el orden del inventario. */
export async function specialButtonsStep(context: IncomingMessageContext): Promise<StepOutcome> {
  return runRules({ context, rules: SPECIAL_BUTTON_RULES });
}
