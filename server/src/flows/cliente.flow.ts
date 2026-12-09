// Flujo de "cliente": menú y máquina de estados para quienes ya tienen un crédito con nosotros (datos de pago y
// comprobantes, con verificación por número de crédito y nombre). Sin opción de asesor. Invocado desde
// services/incomingSteps (activeFlows.step para cualquier stage "CLIENTE:*") y desde los flujos del piloto.
import { env } from "../config/env.js";
import { clearReplacesPending, mergeClienteSlots, readClienteSlots, toNameAnswer } from "../mappers/cliente.mapper.js";
import {
  buildConfirmNameQuestion,
  buildMaxAttemptsMessage,
  buildMismatchMessage,
  buildNotFoundMessage,
  buildPaymentDataMessages,
  formatClienteDisplayName
} from "../mappers/clienteMessages.mapper.js";
import { isValidCreditNumber } from "../mappers/credit.mapper.js";
import { isLeaveFlowCommand } from "../mappers/incomingText.mapper.js";
import { isFileMessageType } from "../mappers/messageType.mapper.js";
import { updateConversationState } from "../services/context.service.js";
import { findCreditByNumber } from "../services/credit.service.js";
import { receivePaymentProof } from "../services/paymentProof.service.js";
import {
  ASK_CREDIT_NUMBER_TEXT,
  ASK_RECEIPT_TEXT,
  CLIENTE_BUTTON_IDS,
  CLIENTE_CONFIRM_NAME_BUTTONS,
  CLIENTE_INTENT,
  CLIENTE_MENU_BODY_TEXT,
  CLIENTE_MENU_BUTTONS,
  CLIENTE_PURPOSES,
  CLIENTE_RESEND_RECEIPT_BUTTONS,
  CLIENTE_SLOT_KEY,
  CLIENTE_STAGES,
  CREDIT_NUMBER_LENGTH_TEXT,
  MEDIA_NOT_RECEIVED_TEXT,
  RECEIPT_IN_REVIEW_TEXT,
  RECEIPT_RECEIVED_TEXT
} from "../shared/cliente.constants.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { MAX_CLIENTE_VERIFICATION_ATTEMPTS } from "../shared/limits.constants.js";
import type {
  ClienteAttemptsSlotsInput,
  ClienteContext,
  ClienteFailedAttemptInput,
  ClienteFlowInput,
  ClienteNameQuestionInput,
  ClientePaymentDataInput,
  ClientePurposeEntryInput,
  ClienteReceiptEntryInput,
  ClienteReplyInput,
  ClienteSlots,
  ClienteStage,
  ClienteStageLookupInput,
  ClienteStepHandler
} from "../types/cliente.types.js";
import type { FlowStepResult } from "../types/flow.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { withoutSlot } from "../utils/slots.js";
import { sendButtonsAndLog, sendTextAndLog } from "./_shared.js";

/** El paso atendió el mensaje y el cliente sigue en el flujo. */
const HANDLED_IN_FLOW: FlowStepResult = { handled: true };

/** El paso atendió el mensaje y el cliente sale al menú principal. */
const HANDLED_TO_MAIN_MENU: FlowStepResult = { handled: true, goToMainMenu: true };

/** Manda el menú de cliente y lo guarda en el historial. */
async function sendClienteMenu(input: ClienteReplyInput): Promise<void> {
  await sendButtonsAndLog({ waId: input.waId, body: CLIENTE_MENU_BODY_TEXT, buttons: CLIENTE_MENU_BUTTONS, opts: input.opts });
}

/** Entra al menú de cliente (botón "Soy cliente", texto "cliente" o un stage `CLIENTE:*` que ya no existe). */
export async function enterClienteMenu(input: ClienteReplyInput): Promise<void> {
  await updateConversationState({ waId: input.waId, patch: { stage: CLIENTE_STAGES.MENU, lastIntent: CLIENTE_INTENT } });
  await sendClienteMenu(input);
}

/**
 * CLABE y referencia en mensajes separados para que se puedan copiar, más la instrucción; cada uno se guarda con su
 * messageId (rareza #18). La usan "Datos para pagar" (tras verificar) y el botón "Pásame los datos" del piloto.
 */
export async function sendPaymentData(input: ClientePaymentDataInput): Promise<void> {
  for (const message of buildPaymentDataMessages(input.credit)) {
    await sendTextAndLog({ waId: input.waId, text: message, opts: input.opts });
  }
}

/** Pide el número de crédito. */
async function askCreditNumber(input: ClienteReplyInput): Promise<void> {
  await sendTextAndLog({ waId: input.waId, text: ASK_CREDIT_NUMBER_TEXT, opts: input.opts });
}

/** Pide la foto o el PDF del comprobante. */
async function askReceipt(input: ClienteReplyInput): Promise<void> {
  await sendTextAndLog({ waId: input.waId, text: ASK_RECEIPT_TEXT, opts: input.opts });
}

/** "¿Tu nombre es <nombre abreviado>?" con los botones Sí/No. */
async function askConfirmName(input: ClienteNameQuestionInput): Promise<void> {
  const displayName = formatClienteDisplayName({ text: input.fullName });
  const question = buildConfirmNameQuestion({ text: displayName });
  await sendButtonsAndLog({ waId: input.waId, body: question, buttons: CLIENTE_CONFIRM_NAME_BUTTONS, opts: input.opts });
}

/**
 * "⏳ Tu comprobante sigue en revisión…" con el botón "Reenviar comprobante". Lo usan este flujo (con un comprobante
 * en revisión) y los botones de pago del piloto (rareza #14), para no abrir un segundo comprobante.
 */
export async function sendReceiptInReview(input: ClienteReplyInput): Promise<void> {
  await sendButtonsAndLog({
    waId: input.waId,
    body: RECEIPT_IN_REVIEW_TEXT,
    buttons: CLIENTE_RESEND_RECEIPT_BUTTONS,
    opts: input.opts
  });
}

/** `slots.cliente` con los intentos dados y el propósito actual (sin número ni nombre). */
function attemptsSlots(input: ClienteAttemptsSlotsInput): ClienteSlots {
  return { attempts: input.attempts ?? 0, ...(input.purpose && { purpose: input.purpose }) };
}

/** Empieza la verificación: guarda para qué se verifica (lo decide al confirmar el nombre) y pide el número. */
async function enterWaitingCreditNumber(input: ClientePurposeEntryInput): Promise<void> {
  const { context, purpose } = input;
  const cliente = attemptsSlots({ attempts: 0, purpose });
  await updateConversationState({
    waId: context.waId,
    patch: { stage: CLIENTE_STAGES.WAITING_CREDIT_NUMBER, slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) }
  });
  await askCreditNumber(context);
}

/**
 * "Ya pagué" con el crédito ya conocido por el waId (botón del piloto): se salta la verificación y pide el
 * comprobante directo. El número de crédito queda en `slots.cliente` para ligarlo al PaymentProof.
 */
export async function enterReceiptWithCredit(input: ClienteReceiptEntryInput): Promise<void> {
  const cliente: ClienteSlots = { attempts: 0, numeroCredito: input.creditNumber, purpose: CLIENTE_PURPOSES.RECEIPT };
  await updateConversationState({
    waId: input.waId,
    patch: {
      stage: CLIENTE_STAGES.WAITING_RECEIPT,
      lastIntent: CLIENTE_INTENT,
      slots: mergeClienteSlots({ baseSlots: input.baseSlots ?? {}, cliente })
    }
  });
  await askReceipt(input);
}

/**
 * Intento fallido (número no encontrado o nombre rechazado). Al tercero se da el teléfono de contacto y se regresa
 * al menú principal (rareza #6); antes, se avisa y se vuelve a pedir el número (rareza #4).
 */
async function registerFailedAttempt(input: ClienteFailedAttemptInput): Promise<FlowStepResult> {
  const { context, reason } = input;
  const attempts = (context.cliente.attempts ?? 0) + 1;
  const contactTel = env.CONTACTO_TEL;
  if (attempts >= MAX_CLIENTE_VERIFICATION_ATTEMPTS) {
    await sendTextAndLog({ waId: context.waId, text: buildMaxAttemptsMessage({ contactTel }), opts: context.opts });
    return HANDLED_TO_MAIN_MENU;
  }

  const cliente = attemptsSlots({ attempts, purpose: context.cliente.purpose });
  const stagePatch = reason === "MISMATCH" ? { stage: CLIENTE_STAGES.WAITING_CREDIT_NUMBER } : {};
  const slots = mergeClienteSlots({ baseSlots: context.baseSlots, cliente });
  await updateConversationState({ waId: context.waId, patch: { ...stagePatch, slots } });
  const message =
    reason === "NOT_FOUND" ? buildNotFoundMessage({ attempts, contactTel }) : buildMismatchMessage({ attempts, contactTel });
  await sendTextAndLog({ waId: context.waId, text: message, opts: context.opts });
  await askCreditNumber(context);
  return HANDLED_IN_FLOW;
}

/** Menú de cliente: "Datos para pagar" o "Ya pagué" empiezan la verificación; "Menú principal" sale. */
async function handleMenu(context: ClienteContext): Promise<FlowStepResult> {
  switch (context.interactiveBtnId) {
    case CLIENTE_BUTTON_IDS.MAIN_MENU:
      return HANDLED_TO_MAIN_MENU;
    case CLIENTE_BUTTON_IDS.PAYMENT_DATA:
      await enterWaitingCreditNumber({ context, purpose: CLIENTE_PURPOSES.PAYMENT_DATA });
      return HANDLED_IN_FLOW;
    case CLIENTE_BUTTON_IDS.RECEIPT:
      await enterWaitingCreditNumber({ context, purpose: CLIENTE_PURPOSES.RECEIPT });
      return HANDLED_IN_FLOW;
    default:
      await sendClienteMenu(context);
      return HANDLED_IN_FLOW;
  }
}

/**
 * Número de crédito escrito: vacío → se vuelve a pedir; fuera de 4 a 10 dígitos (spec-21) → se avisa sin contar intento
 * (rareza #3); no encontrado → intento fallido; encontrado → se pregunta el nombre.
 */
async function handleWaitingCreditNumber(context: ClienteContext): Promise<FlowStepResult> {
  const written = context.text.trim();
  if (!written) {
    await askCreditNumber(context);
    return HANDLED_IN_FLOW;
  }
  const creditNumber = normalizeCreditNumber({ text: written });
  if (!isValidCreditNumber({ numeroCredito: creditNumber })) {
    await sendTextAndLog({ waId: context.waId, text: CREDIT_NUMBER_LENGTH_TEXT, opts: context.opts });
    return HANDLED_IN_FLOW;
  }

  const credit = await findCreditByNumber({ numeroCredito: creditNumber });
  if (!credit) return registerFailedAttempt({ context, reason: "NOT_FOUND" });

  const cliente: ClienteSlots = {
    ...attemptsSlots(context.cliente),
    numeroCredito: credit.numeroCredito,
    nombre: credit.nombre
  };
  await updateConversationState({
    waId: context.waId,
    patch: { stage: CLIENTE_STAGES.CONFIRM_NAME, slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) }
  });
  await askConfirmName({ waId: context.waId, opts: context.opts, fullName: credit.nombre });
  return HANDLED_IN_FLOW;
}

/** El crédito ya no está activo al confirmar: se vuelve a pedir el número con los intentos en 0 (sin teléfono). */
async function restartVerification(context: ClienteContext): Promise<FlowStepResult> {
  const cliente = attemptsSlots({ attempts: 0, purpose: context.cliente.purpose });
  await updateConversationState({
    waId: context.waId,
    patch: { stage: CLIENTE_STAGES.WAITING_CREDIT_NUMBER, slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) }
  });
  const text = buildNotFoundMessage({ attempts: 0, contactTel: env.CONTACTO_TEL });
  await sendTextAndLog({ waId: context.waId, text, opts: context.opts });
  return HANDLED_IN_FLOW;
}

/**
 * Nombre confirmado: se marca verificado (permanente, antes de enviar) y se separa por propósito. "Ya pagué" pide el
 * comprobante; "Datos para pagar" sale del flujo ANTES de mandar los datos (rareza #9: un reintento no los repite).
 * Las conversaciones viejas sin propósito se tratan como "Datos para pagar".
 */
async function confirmIdentity(context: ClienteContext): Promise<FlowStepResult> {
  const { numeroCredito } = context.cliente;
  const credit = numeroCredito ? await findCreditByNumber({ numeroCredito }) : null;
  if (!credit) return restartVerification(context);

  await updateConversationState({ waId: context.waId, patch: { clienteVerificado: true } });
  if (context.cliente.purpose === CLIENTE_PURPOSES.RECEIPT) {
    await updateConversationState({ waId: context.waId, patch: { stage: CLIENTE_STAGES.WAITING_RECEIPT } });
    await askReceipt(context);
    return HANDLED_IN_FLOW;
  }

  await updateConversationState({
    waId: context.waId,
    patch: {
      stage: CONVERSATION_START_STAGE,
      lastIntent: CONVERSATION_START_INTENT,
      slots: withoutSlot({ slots: context.baseSlots, key: CLIENTE_SLOT_KEY })
    }
  });
  await sendPaymentData({ waId: context.waId, opts: context.opts, credit });
  return HANDLED_IN_FLOW;
}

/** Respuesta que no es Sí/No: se repite la pregunta; sin nombre guardado se vuelve a pedir el número (rareza #8). */
async function repeatNameQuestion(context: ClienteContext): Promise<FlowStepResult> {
  const fullName = context.cliente.nombre ?? "";
  if (formatClienteDisplayName({ text: fullName })) {
    await askConfirmName({ waId: context.waId, opts: context.opts, fullName });
    return HANDLED_IN_FLOW;
  }
  await updateConversationState({
    waId: context.waId,
    patch: {
      stage: CLIENTE_STAGES.WAITING_CREDIT_NUMBER,
      slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente: attemptsSlots(context.cliente) })
    }
  });
  await askCreditNumber(context);
  return HANDLED_IN_FLOW;
}

/** "¿Tu nombre es …?": Sí confirma, No cuenta como intento fallido; vale el botón o "sí"/"no" escrito (rareza #7). */
async function handleConfirmName(context: ClienteContext): Promise<FlowStepResult> {
  const answer = toNameAnswer(context);
  if (answer === "SI") return confirmIdentity(context);
  if (answer === "NO") return registerFailedAttempt({ context, reason: "MISMATCH" });
  return repeatNameQuestion(context);
}

/**
 * Espera de comprobante: foto/PDF descargado → PaymentProof y queda en revisión; el stage cambia antes de enviar,
 * para no duplicar el comprobante en un reintento. Si viene de "Reenviar comprobante", reemplaza al anterior y la
 * marca se limpia. Foto/PDF que no se pudo descargar → se avisa (rareza #10).
 */
async function handleWaitingReceipt(context: ClienteContext): Promise<FlowStepResult> {
  const isFile = isFileMessageType({ type: context.type });
  const { mediaUrl } = context;
  if (!isFile || !mediaUrl) {
    await sendTextAndLog({ waId: context.waId, text: isFile ? MEDIA_NOT_RECEIVED_TEXT : ASK_RECEIPT_TEXT, opts: context.opts });
    return HANDLED_IN_FLOW;
  }

  const replacesPending = context.cliente.replacesPending === true;
  await receivePaymentProof({
    waId: context.waId,
    numeroCredito: context.cliente.numeroCredito,
    mediaUrl,
    mimeType: context.mimeType,
    replacesPending
  });
  const cliente = clearReplacesPending(context.cliente);
  const pendingSlots = replacesPending ? { slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) } : {};
  await updateConversationState({ waId: context.waId, patch: { stage: CLIENTE_STAGES.RECEIPT_PENDING, ...pendingSlots } });
  await sendButtonsAndLog({
    waId: context.waId,
    body: RECEIPT_RECEIVED_TEXT,
    buttons: CLIENTE_RESEND_RECEIPT_BUTTONS,
    opts: context.opts
  });
  return HANDLED_IN_FLOW;
}

/**
 * Comprobante en revisión: "Reenviar comprobante" pide otro directo, conservando el crédito ya verificado, y deja la
 * marca para que el próximo comprobante reemplace al que sigue en revisión (rareza #11; el anterior queda pendiente
 * hasta que llegue el nuevo). Cualquier otra cosa recuerda que sigue en revisión.
 */
async function handleReceiptPending(context: ClienteContext): Promise<FlowStepResult> {
  if (context.interactiveBtnId !== CLIENTE_BUTTON_IDS.RESEND_RECEIPT) {
    await sendReceiptInReview(context);
    return HANDLED_IN_FLOW;
  }

  const cliente: ClienteSlots = { ...context.cliente, replacesPending: true };
  await updateConversationState({
    waId: context.waId,
    patch: { stage: CLIENTE_STAGES.WAITING_RECEIPT, slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) }
  });
  await askReceipt(context);
  return HANDLED_IN_FLOW;
}

/** Un handler por stage del flujo: agregar un stage obliga a darle quien lo atienda. */
const HANDLERS_BY_STAGE: Record<ClienteStage, ClienteStepHandler> = {
  [CLIENTE_STAGES.MENU]: handleMenu,
  [CLIENTE_STAGES.WAITING_CREDIT_NUMBER]: handleWaitingCreditNumber,
  [CLIENTE_STAGES.CONFIRM_NAME]: handleConfirmName,
  [CLIENTE_STAGES.WAITING_RECEIPT]: handleWaitingReceipt,
  [CLIENTE_STAGES.RECEIPT_PENDING]: handleReceiptPending
};

/** Handler del stage guardado; `undefined` si no es un stage conocido del flujo. */
function handlerForStage(input: ClienteStageLookupInput): ClienteStepHandler | undefined {
  const entry = Object.entries(HANDLERS_BY_STAGE).find(([stage]) => stage === input.stage);
  return entry?.[1];
}

/** El contexto de un paso: el mensaje, `slots.cliente` ya leído y con qué número del negocio responder. */
function toClienteContext(input: ClienteFlowInput): ClienteContext {
  const baseSlots = input.slots ?? {};
  return {
    waId: input.waId,
    opts: { senderPhoneNumberId: input.senderPhoneNumberId },
    type: input.type,
    text: input.text,
    interactiveBtnId: input.interactiveBtnId,
    mediaUrl: input.mediaUrl,
    mimeType: input.mimeType,
    baseSlots,
    cliente: readClienteSlots({ slots: baseSlots })
  };
}

/**
 * Máquina de estados `CLIENTE:*`. Por texto, la regla global de volver al menú saca del flujo en cualquier paso sin
 * contar intento (rareza #1). Un stage que no es del flujo devuelve `{ handled: false }` y la escalera sigue
 * (#22: se queda como estaba, decisión de WD en spec-05).
 */
export async function handleClienteFlow(input: ClienteFlowInput): Promise<FlowStepResult> {
  if (input.type !== "interactive" && isLeaveFlowCommand({ text: input.text })) {
    return HANDLED_TO_MAIN_MENU;
  }

  const handler = handlerForStage({ stage: input.stage });
  return handler ? handler(toClienteContext(input)) : { handled: false };
}
