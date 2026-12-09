// Pagos del piloto ligados por waId (ClienteCredito → Credit): botones de due_date_action ("Ya pagué" /
// "Pásame los datos de pago" / "Necesito ayuda"), el botón "🧾 Mandar comprobante" y el comprobante automático.
// No se le pide al cliente su número de crédito. Si el waId no está en el piloto, sigue el flujo de cliente de siempre.
import { findClienteWithCredit } from "../services/clienteCredito.service.js";
import { updateConversationState } from "../services/context.service.js";
import { mergeClienteSlots, readClienteSlots } from "../mappers/cliente.mapper.js";
import { ASESOR_STAGE } from "../shared/asesor.constants.js";
import { CLIENTE_NO_ACTIVE_CREDIT_TEXT, CLIENTE_PURPOSES, CLIENTE_STAGES } from "../shared/cliente.constants.js";
import { PILOTO_PAUSE_BEFORE_RECEIPT_BUTTON_MS } from "../shared/limits.constants.js";
import { PILOTO_SEND_RECEIPT_TEXT } from "../shared/pilotoPago.constants.js";
import { PILOTO_SEND_RECEIPT_BUTTON } from "../shared/pilotoTemplates.constants.js";
import type { ClientePaymentDataInput, ClienteReplyInput, ClienteSlots } from "../types/cliente.types.js";
import type { LinkedReceiptInput, PilotoPaymentButtonInput } from "../types/piloto.types.js";
import type { SendOptions } from "../types/whatsapp.types.js";
import { sleep } from "../utils/sleep.js";
import { sendButtonsAndLog, sendTextAndLog } from "./_shared.js";
import { enterAttention } from "./attention.flow.js";
import {
  enterClienteMenu,
  enterReceiptWithCredit,
  handleClienteFlow,
  sendPaymentData,
  sendReceiptInReview
} from "./cliente.flow.js";

/** CLABE, referencia e instrucción; unos segundos después, el botón para mandar el comprobante. */
async function sendPaymentDataWithReceiptButton(input: ClientePaymentDataInput): Promise<void> {
  await sendPaymentData(input);
  await sleep(PILOTO_PAUSE_BEFORE_RECEIPT_BUTTON_MS);
  await sendButtonsAndLog({
    waId: input.waId,
    body: PILOTO_SEND_RECEIPT_TEXT,
    buttons: [PILOTO_SEND_RECEIPT_BUTTON],
    opts: input.opts
  });
}

/** Su número no tiene un crédito ligado (rareza #17): se le explica y va al menú de cliente. */
async function sendNoActiveCredit(input: ClienteReplyInput): Promise<void> {
  await sendTextAndLog({ waId: input.waId, text: CLIENTE_NO_ACTIVE_CREDIT_TEXT, opts: input.opts });
  await enterClienteMenu(input);
}

/**
 * Atiende el botón tocado; siempre responde algo, así que el webhook termina ahí. "Ya pagué" o "🧾 Mandar
 * comprobante" con un comprobante en revisión no abren otro (rareza #14).
 */
export async function handlePilotoPaymentButton(input: PilotoPaymentButtonInput): Promise<void> {
  const { waId, button } = input;
  const opts: SendOptions = { senderPhoneNumberId: input.senderPhoneNumberId };
  if (button === "AYUDA") return enterAttention({ waId, sendOptions: opts });
  if (button === "YA_PAGUE" && input.stage === CLIENTE_STAGES.RECEIPT_PENDING) {
    return sendReceiptInReview({ waId, opts });
  }

  const { credit } = await findClienteWithCredit({ waId });
  if (!credit) return sendNoActiveCredit({ waId, opts });
  if (button === "DATOS_PAGO") return sendPaymentDataWithReceiptButton({ waId, credit, opts });
  await enterReceiptWithCredit({ waId, opts, baseSlots: input.slots, creditNumber: credit.numeroCredito });
}

/**
 * Comprobante automático: si el waId es de un cliente ligado, su foto/PDF se registra como comprobante con su crédito
 * y recibe la respuesta de siempre ("Recibimos tu comprobante…"), reusando el paso "espera de comprobante" del flujo
 * de cliente. Antes se guarda `slots.cliente` con su crédito (rareza #16). `false` = no aplica (no ligado, o está con
 * un asesor: rareza #15) o el flujo de cliente no lo atendió → el webhook sigue con el flujo normal.
 */
export async function receiveLinkedReceipt(input: LinkedReceiptInput): Promise<boolean> {
  if (input.stage === ASESOR_STAGE) return false;
  const { credit } = await findClienteWithCredit({ waId: input.waId });
  if (!credit) return false;

  // Se conserva la marca de "Reenviar comprobante" (#11): si no, el comprobante nuevo no reemplazaría al anterior.
  const { replacesPending } = readClienteSlots({ slots: input.slots ?? {} });
  const clientSlots: ClienteSlots = {
    attempts: 0,
    numeroCredito: credit.numeroCredito,
    purpose: CLIENTE_PURPOSES.RECEIPT,
    ...(replacesPending && { replacesPending })
  };
  const slots = mergeClienteSlots({ baseSlots: input.slots ?? {}, cliente: clientSlots });
  await updateConversationState({ waId: input.waId, patch: { slots } });
  const result = await handleClienteFlow({
    waId: input.waId,
    stage: CLIENTE_STAGES.WAITING_RECEIPT,
    type: input.type,
    text: "",
    slots,
    senderPhoneNumberId: input.senderPhoneNumberId,
    mediaUrl: input.mediaUrl,
    mimeType: input.mimeType
  });
  return result.handled;
}
