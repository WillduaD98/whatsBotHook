// Flujo de "cliente": menú y máquina de estados para quienes ya tienen un crédito con nosotros (datos de pago y
// comprobantes, con verificación por número de crédito o de cliente: el crédito debe estar registrado al mismo WhatsApp
// que escribe, spec-48 y spec-56 E1c; si su WhatsApp tiene un solo crédito sin liquidar, se le reconoce sin pedirle
// número, spec-56 E2). Sin opción de asesor. Invocado desde services/incomingSteps (activeFlows.step para cualquier stage
// "CLIENTE:*") y desde los flujos del piloto.
import { env } from "../config/env.js";
import { clearReplacesPending, mergeClienteSlots, readClienteSlots } from "../mappers/cliente.mapper.js";
import { buildMaxAttemptsMessage, buildNotFoundMessage, buildPaymentDataMessages } from "../mappers/clienteMessages.mapper.js";
import { isValidCreditNumber } from "../mappers/credit.mapper.js";
import { isLeaveFlowCommand } from "../mappers/incomingText.mapper.js";
import { isFileMessageType } from "../mappers/messageType.mapper.js";
import { countRecentFailedVerifications, recordFailedVerification } from "../services/clienteVerification.service.js";
import { updateConversationState } from "../services/context.service.js";
import { findCreditForPhoneOrClient, findUnsettledCreditForPhone } from "../services/clientNumberTranslation.service.js";
import { receivePaymentProof } from "../services/paymentProof.service.js";
import {
  ASK_CREDIT_NUMBER_TEXT,
  ASK_RECEIPT_TEXT,
  CLIENTE_ALL_SETTLED_BUTTONS,
  CLIENTE_ALL_SETTLED_TEXT,
  CLIENTE_BUTTON_IDS,
  CLIENTE_INTENT,
  CLIENTE_MENU_BODY_TEXT,
  CLIENTE_MENU_BUTTONS,
  CLIENTE_PURPOSES,
  CLIENTE_RESEND_RECEIPT_BUTTONS,
  CLIENTE_SLOT_KEY,
  CLIENTE_STAGES,
  MEDIA_NOT_RECEIVED_TEXT,
  RECEIPT_IN_REVIEW_TEXT,
  RECEIPT_RECEIVED_TEXT
} from "../shared/cliente.constants.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { MAX_CLIENTE_VERIFICATION_ATTEMPTS } from "../shared/limits.constants.js";
import { APPLY_MENU_BUTTON } from "../shared/prospectMessages.constants.js";
import type {
  ClienteContext,
  ClienteContextInput,
  ClienteFlowInput,
  ClientePaymentDataInput,
  ClientePurposeEntryInput,
  ClienteReceiptEntryInput,
  ClienteReplyInput,
  ClienteSlots,
  ClienteStage,
  ClienteStageLookupInput,
  ClienteStepHandler,
  ClienteVerifiedInput
} from "../types/cliente.types.js";
import type { FlowStepResult } from "../types/flow.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { withoutSlot } from "../utils/slots.js";
import { sendButtonsAndLog, sendTextAndLog } from "./_shared.js";

/** El paso atendió el mensaje y el cliente sigue en el flujo. */
const HANDLED_IN_FLOW: FlowStepResult = { handled: true };

/** El flujo no atiende el mensaje: la escalera sigue bajando (p. ej. "Quiero un crédito" → prospectos, E27). */
const NOT_HANDLED: FlowStepResult = { handled: false };

/** El paso atendió el mensaje y el cliente sale al menú principal. */
const HANDLED_TO_MAIN_MENU: FlowStepResult = { handled: true, goToMainMenu: true };

/** Manda el menú de cliente y lo guarda en el historial. */
async function sendClienteMenu(input: ClienteReplyInput): Promise<void> {
  await sendButtonsAndLog({ waId: input.waId, body: CLIENTE_MENU_BODY_TEXT, buttons: CLIENTE_MENU_BUTTONS, opts: input.opts });
}

/** Entra al menú de cliente (botón "Soy cliente" o texto "cliente"). */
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

/**
 * Ya llegó al tope de intentos fallidos en las últimas 24 h (spec-48): no puede volver a intentar hasta que pasen.
 * Un acierto no reinicia la cuenta.
 */
async function isVerificationLocked(input: ClienteReplyInput): Promise<boolean> {
  const attempts = await countRecentFailedVerifications({ waId: input.waId, now: new Date() });
  return attempts >= MAX_CLIENTE_VERIFICATION_ATTEMPTS;
}

/** El tope de intentos (texto aprobado por WD, con el contacto) y de regreso al menú principal. */
async function sendMaxAttempts(input: ClienteReplyInput): Promise<FlowStepResult> {
  await sendTextAndLog({ waId: input.waId, text: buildMaxAttemptsMessage({ contactTel: env.CONTACTO_TEL }), opts: input.opts });
  return HANDLED_TO_MAIN_MENU;
}

/**
 * Pide el número de crédito y deja la conversación esperándolo, con el propósito si hay (lo decide al verificar). Lo
 * usan la entrada desde el menú y el regreso desde un stage `CLIENTE:` que ya no existe.
 */
async function waitForCreditNumber(input: ClientePurposeEntryInput): Promise<FlowStepResult> {
  const { context, purpose } = input;
  const cliente: ClienteSlots = purpose ? { purpose } : {};
  await updateConversationState({
    waId: context.waId,
    patch: { stage: CLIENTE_STAGES.WAITING_CREDIT_NUMBER, slots: mergeClienteSlots({ baseSlots: context.baseSlots, cliente }) }
  });
  await askCreditNumber(context);
  return HANDLED_IN_FLOW;
}

/** Empieza la verificación: con el tope alcanzado (spec-48) da el contacto y regresa al menú; si no, pide el número. */
async function enterWaitingCreditNumber(input: ClientePurposeEntryInput): Promise<FlowStepResult> {
  if (await isVerificationLocked(input.context)) return sendMaxAttempts(input.context);
  return waitForCreditNumber(input);
}

/**
 * "Ya pagué" con el crédito ya conocido por el waId (botón del piloto): se salta la verificación y pide el
 * comprobante directo. El número de crédito queda en `slots.cliente` para ligarlo al PaymentProof.
 */
export async function enterReceiptWithCredit(input: ClienteReceiptEntryInput): Promise<void> {
  const cliente: ClienteSlots = { numeroCredito: input.creditNumber, purpose: CLIENTE_PURPOSES.RECEIPT };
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
 * Intento fallido: el número no existe, es de otro teléfono (spec-48) o tiene el largo equivocado (spec-52), el mismo
 * camino y el mismo texto. Se guarda en Mongo y se cuentan los de las últimas 24 h de ese WhatsApp: al llegar al tope
 * se da el teléfono de contacto y se regresa al menú principal (rareza #6); antes, se avisa y se vuelve a pedir el
 * número (rareza #4).
 */
async function registerFailedAttempt(input: ClienteContextInput): Promise<FlowStepResult> {
  const { context } = input;
  const now = new Date();
  await recordFailedVerification({ waId: context.waId, now });
  const attempts = await countRecentFailedVerifications({ waId: context.waId, now });
  if (attempts >= MAX_CLIENTE_VERIFICATION_ATTEMPTS) return sendMaxAttempts(context);

  const text = buildNotFoundMessage({ attempts, contactTel: env.CONTACTO_TEL });
  await sendTextAndLog({ waId: context.waId, text, opts: context.opts });
  await askCreditNumber(context);
  return HANDLED_IN_FLOW;
}

/**
 * "Datos para pagar" o "Ya pagué" (spec-56 E2): si su WhatsApp tiene un solo crédito sin liquidar, se le reconoce
 * directo (verificado, sin contar ni consultar intentos); si no tiene ninguno o tiene más de uno, se le pide el número
 * como siempre (con el tope de intentos).
 */
async function enterWithPhoneOrNumber(input: ClientePurposeEntryInput): Promise<FlowStepResult> {
  const outcome = await findUnsettledCreditForPhone({ waId: input.context.waId });
  switch (outcome.kind) {
    case "found":
      return verifiedIdentity({ context: input.context, credit: outcome.credit, purpose: input.purpose });
    case "allSettled":
      return offerNewCredit(input.context);
    case "notRegistered":
    case "ambiguous":
      return enterWaitingCreditNumber(input);
  }
}

/**
 * Registrado pero sin crédito sin liquidar (spec-56 E2, caso 1 de WD): no se le pide el número; se le ofrece solicitar
 * un crédito ("Quiero un crédito" o "↩️ Menú principal") y sigue en el menú de cliente, que atiende esos botones.
 */
async function offerNewCredit(input: ClienteReplyInput): Promise<FlowStepResult> {
  await sendButtonsAndLog({ waId: input.waId, body: CLIENTE_ALL_SETTLED_TEXT, buttons: CLIENTE_ALL_SETTLED_BUTTONS, opts: input.opts });
  return HANDLED_IN_FLOW;
}

/**
 * Menú de cliente: "Datos para pagar" o "Ya pagué" reconocen por WhatsApp o piden el número; "Menú principal" sale;
 * "Quiero un crédito" (del aviso de créditos liquidados) no lo atiende este flujo: la escalera lo lleva a la entrada de
 * prospectos (E27), igual que desde el menú principal.
 */
async function handleMenu(context: ClienteContext): Promise<FlowStepResult> {
  switch (context.interactiveBtnId) {
    case CLIENTE_BUTTON_IDS.MAIN_MENU:
      return HANDLED_TO_MAIN_MENU;
    case APPLY_MENU_BUTTON.id:
      return NOT_HANDLED;
    case CLIENTE_BUTTON_IDS.PAYMENT_DATA:
      return enterWithPhoneOrNumber({ context, purpose: CLIENTE_PURPOSES.PAYMENT_DATA });
    case CLIENTE_BUTTON_IDS.RECEIPT:
      return enterWithPhoneOrNumber({ context, purpose: CLIENTE_PURPOSES.RECEIPT });
    default:
      await sendClienteMenu(context);
      return HANDLED_IN_FLOW;
  }
}

/**
 * Número de crédito escrito: sin ningún dígito (vacío, "hola", una pregunta) → se vuelve a pedir sin gastar intento
 * (spec-52); con el tope ya alcanzado → contacto y al menú (spec-48). Si no, se busca el crédito registrado a este
 * WhatsApp, solo si el largo es válido (spec-21; si no, sin consultar la base), por número de crédito o, si no, por
 * número de cliente → su único crédito sin liquidar (spec-56 E1c): si no hay (no existe, es de otro teléfono, es
 * ambiguo o tiene el largo equivocado, sin distinguir ni decir el largo, spec-52) → intento fallido; si hay → verificado.
 */
async function handleWaitingCreditNumber(context: ClienteContext): Promise<FlowStepResult> {
  const creditNumber = normalizeCreditNumber({ text: context.text.trim() });
  if (!creditNumber) {
    await askCreditNumber(context);
    return HANDLED_IN_FLOW;
  }
  if (await isVerificationLocked(context)) return sendMaxAttempts(context);

  const credit = isValidCreditNumber({ numeroCredito: creditNumber })
    ? await findCreditForPhoneOrClient({ numeroCredito: creditNumber, waId: context.waId })
    : null;
  return credit ? verifiedIdentity({ context, credit, purpose: context.cliente.purpose }) : registerFailedAttempt({ context });
}

/**
 * El crédito coincide con su WhatsApp (tecleó su número, spec-48, o se le reconoció por su WhatsApp, spec-56 E2): es
 * el único camino que marca `clienteVerificado`, en la misma escritura que el paso siguiente (antes de enviar). "Ya
 * pagué" pide el comprobante con el crédito en los slots; "Datos para pagar" sale del flujo ANTES de mandar los datos
 * (rareza #9: un reintento no los repite). Sin propósito se trata como "Datos para pagar".
 */
async function verifiedIdentity(input: ClienteVerifiedInput): Promise<FlowStepResult> {
  const { context, credit } = input;
  if (input.purpose === CLIENTE_PURPOSES.RECEIPT) {
    const cliente: ClienteSlots = { numeroCredito: credit.numeroCredito, purpose: CLIENTE_PURPOSES.RECEIPT };
    const slots = mergeClienteSlots({ baseSlots: context.baseSlots, cliente });
    await updateConversationState({
      waId: context.waId,
      patch: { clienteVerificado: true, stage: CLIENTE_STAGES.WAITING_RECEIPT, slots }
    });
    await askReceipt(context);
    return HANDLED_IN_FLOW;
  }

  await updateConversationState({
    waId: context.waId,
    patch: {
      clienteVerificado: true,
      stage: CONVERSATION_START_STAGE,
      lastIntent: CONVERSATION_START_INTENT,
      slots: withoutSlot({ slots: context.baseSlots, key: CLIENTE_SLOT_KEY })
    }
  });
  await sendPaymentData({ waId: context.waId, opts: context.opts, credit });
  return HANDLED_IN_FLOW;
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
 * contar intento (rareza #1). Un stage `CLIENTE:` que ya no existe (p. ej. una conversación que se quedó en una
 * pregunta que se quitó) regresa a pedir el número de crédito con su propósito (spec-48).
 */
export async function handleClienteFlow(input: ClienteFlowInput): Promise<FlowStepResult> {
  if (input.type !== "interactive" && isLeaveFlowCommand({ text: input.text })) {
    return HANDLED_TO_MAIN_MENU;
  }

  const context = toClienteContext(input);
  const handler = handlerForStage({ stage: input.stage });
  return handler ? handler(context) : waitForCreditNumber({ context, purpose: context.cliente.purpose });
}
