// Flujo de renovación del piloto (stages RENOVACION:*): monto → plazo → cuota estimada → cita para mañana.
// Entra por el botón "Calcular mi próximo crédito" del gancho (directo a monto) o escribiendo "renovar" (pasa por la oferta).
// El perfil (límite, plazos, tasa) se relee de BD en cada mensaje; si algo no cuadra, pasa a asesor y no agenda.
import {
  AMOUNT_NOT_A_NUMBER_TEXT,
  ANOTHER_DAY_TEXT,
  APPOINTMENT_BUTTONS,
  APPOINTMENT_QUESTION_TEXT,
  buildAmountAboveLimitText,
  buildAppointmentBookedText,
  buildAskAmountText,
  buildOfferText,
  buildTermList,
  buildWeeklyPaymentText,
  EXIT_TEXT,
  NOT_AUTHORIZED_TEXT,
  OFFER_BUTTONS,
  RENEWAL_BUTTONS,
  SCHEDULE_BUTTONS
} from "../mappers/renovacionMensajes.mapper.js";
import {
  buildRenewalRequest,
  isRenewalAuthorized,
  readRenewalSlots,
  termFromOption,
  toRenewalSlotsLean,
  validateAmount
} from "../mappers/renovacion.mapper.js";
import { findClienteCreditoByWaId, findClienteWithCredit } from "../services/clienteCredito.service.js";
import { updateConversationState } from "../services/context.service.js";
import { saveRenewalAppointment } from "../services/renovacionCita.service.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { RENEWAL_APPOINTMENT_STATUS, RENEWAL_SLOT_KEY, RENEWAL_STAGES } from "../shared/renovacion.constants.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type { SendOptions } from "../types/whatsapp.types.js";
import type {
  EnterRenewalInput,
  RenewalAppointmentSaveInput,
  RenewalContext,
  RenewalExitInput,
  RenewalFlowInput,
  RenewalNotAuthorizedInput,
  RenewalScheduleQuestionInput,
  RenewalStage,
  RenewalStageLookupInput,
  RenewalStepChangeInput,
  RenewalStepHandler
} from "../types/renovacion.types.js";
import { tomorrowInMexico } from "../utils/fecha.js";
import { withoutSlot } from "../utils/slots.js";
import { isMenuExitWord } from "../utils/textPatterns.js";
import { sendButtonsAndLog, sendListAndLog, sendTextAndLog } from "./_shared.js";
import { enterAttention } from "./attention.flow.js";

/** Cambia de paso guardando monto/plazo en `slots.renovacion` sin pisar los demás slots de la conversación. */
async function goToStep(input: RenewalStepChangeInput): Promise<void> {
  const { context, stage, slots } = input;
  await updateConversationState({
    waId: context.waId,
    patch: { stage, lastIntent: "RENOVACION", slots: { ...context.baseSlots, [RENEWAL_SLOT_KEY]: toRenewalSlotsLean({ slots }) } }
  });
}

/** Sale del flujo limpiando `slots.renovacion`; el siguiente mensaje del cliente lo atiende el bot normal. */
async function exitFlow(input: RenewalExitInput): Promise<void> {
  const restSlots = withoutSlot({ slots: input.baseSlots, key: RENEWAL_SLOT_KEY });
  await updateConversationState({
    waId: input.waId,
    patch: { stage: CONVERSATION_START_STAGE, lastIntent: CONVERSATION_START_INTENT, slots: restSlots }
  });
}

/** NO RENOVACIÓN (límite 0): se avisa y se cierra el flujo, sin oferta, sin monto y sin asesor. */
async function closeWithoutRenewal(input: RenewalNotAuthorizedInput): Promise<void> {
  await exitFlow(input);
  await sendTextAndLog({ waId: input.waId, text: NOT_AUTHORIZED_TEXT, opts: input.opts });
}

/** Pasa al paso de monto y se lo pide al cliente, recordándole su límite. */
async function askAmount(context: RenewalContext): Promise<void> {
  await goToStep({ context, stage: RENEWAL_STAGES.AMOUNT, slots: {} });
  const text = buildAskAmountText({ limit: context.client.limite });
  await sendTextAndLog({ waId: context.waId, text, opts: context.opts });
}

/** Muestra la cuota estimada de la solicitud y pregunta si quiere programar la cita. */
async function askToSchedule(input: RenewalScheduleQuestionInput): Promise<void> {
  const { context, request } = input;
  const body = buildWeeklyPaymentText({ request });
  await sendButtonsAndLog({ waId: context.waId, body, buttons: SCHEDULE_BUTTONS, opts: context.opts });
}

/** Pregunta si agenda la cita para mañana u otro día. */
async function askAppointment(context: RenewalContext): Promise<void> {
  await sendButtonsAndLog({
    waId: context.waId,
    body: APPOINTMENT_QUESTION_TEXT,
    buttons: APPOINTMENT_BUTTONS,
    opts: context.opts
  });
}

/** GUARDRAIL fallido: no se agenda nada con datos que el bot no ofreció; lo toma un humano. */
async function handOffToAdvisor(context: RenewalContext): Promise<void> {
  await exitFlow(context);
  await enterAttention({ waId: context.waId, sendOptions: context.opts });
}

/** Guarda la cita (o la solicitud de "otro día") con la solicitud ya revalidada y termina el flujo. */
async function saveAppointmentAndExit(input: RenewalAppointmentSaveInput): Promise<void> {
  const { context, request, status } = input;
  const { numeroCredito, tasaSemanal } = context.client;
  const isBooked = status === RENEWAL_APPOINTMENT_STATUS.PENDING_CONFIRMATION;
  const appointmentDate = isBooked ? tomorrowInMexico({ now: new Date() }) : null;
  await saveRenewalAppointment({
    waId: context.waId,
    creditNumber: numeroCredito,
    weeklyRate: tasaSemanal,
    ...request,
    appointmentDate,
    status
  });
  await exitFlow(context);
  const reply = isBooked ? buildAppointmentBookedText({ request }) : ANOTHER_DAY_TEXT;
  await sendTextAndLog({ waId: context.waId, text: reply, opts: context.opts });
}

/** Paso oferta: "Calcular" pide el monto, "Ahorita no" cierra; otra cosa repite la oferta. */
async function handleOffer(context: RenewalContext): Promise<void> {
  if (context.interactiveBtnId === RENEWAL_BUTTONS.CALCULATE.id) return askAmount(context);
  if (context.interactiveBtnId === RENEWAL_BUTTONS.NOT_NOW.id) {
    await exitFlow(context);
    return sendTextAndLog({ waId: context.waId, text: EXIT_TEXT, opts: context.opts });
  }
  const offerText = buildOfferText({ client: context.client, clientName: undefined });
  return sendButtonsAndLog({ waId: context.waId, body: offerText, buttons: OFFER_BUTTONS, opts: context.opts });
}

/** Paso monto: valida el número contra el límite y, si pasa, ofrece la lista de plazos. */
async function handleAmount(context: RenewalContext): Promise<void> {
  const limit = context.client.limite;
  const validation = validateAmount({ rawAmount: context.text, limit });
  if (!validation.ok) {
    const reply = validation.reason === "ABOVE_LIMIT" ? buildAmountAboveLimitText({ limit }) : AMOUNT_NOT_A_NUMBER_TEXT;
    return sendTextAndLog({ waId: context.waId, text: reply, opts: context.opts });
  }
  const amount = validation.amount;
  await goToStep({ context, stage: RENEWAL_STAGES.TERM, slots: { amount } });
  return sendListAndLog({ waId: context.waId, list: buildTermList({ client: context.client, amount }), opts: context.opts });
}

/** Paso plazo: con un plazo válido arma la solicitud y pregunta si programa; si no, repite la lista. */
async function handleTerm(context: RenewalContext): Promise<void> {
  const termWeeks = termFromOption({ optionId: context.interactiveBtnId, client: context.client });
  const amount = context.slots.amount;
  if (amount === undefined) return askAmount(context);
  if (!termWeeks) {
    return sendListAndLog({ waId: context.waId, list: buildTermList({ client: context.client, amount }), opts: context.opts });
  }

  const request = buildRenewalRequest({ slots: { amount, termWeeks }, client: context.client });
  if (!request) return handOffToAdvisor(context);
  await goToStep({ context, stage: RENEWAL_STAGES.SCHEDULE, slots: { amount, termWeeks } });
  return askToSchedule({ context, request });
}

/** Paso programar: "Programar" pasa a elegir la cita, "Luego" cierra; otra cosa repite la pregunta. */
async function handleSchedule(context: RenewalContext): Promise<void> {
  const request = buildRenewalRequest({ slots: context.slots, client: context.client });
  if (!request) return handOffToAdvisor(context);
  if (context.interactiveBtnId === RENEWAL_BUTTONS.LATER.id) {
    await exitFlow(context);
    return sendTextAndLog({ waId: context.waId, text: EXIT_TEXT, opts: context.opts });
  }
  if (context.interactiveBtnId !== RENEWAL_BUTTONS.SCHEDULE.id) return askToSchedule({ context, request });

  await goToStep({ context, stage: RENEWAL_STAGES.APPOINTMENT, slots: context.slots });
  return askAppointment(context);
}

/** Paso cita: "Agendar" guarda la cita para mañana, "Otro día" guarda la solicitud sin fecha; otra cosa repite. */
async function handleAppointment(context: RenewalContext): Promise<void> {
  const request = buildRenewalRequest({ slots: context.slots, client: context.client });
  if (!request) return handOffToAdvisor(context);
  if (context.interactiveBtnId === RENEWAL_BUTTONS.BOOK.id) {
    return saveAppointmentAndExit({ context, request, status: RENEWAL_APPOINTMENT_STATUS.PENDING_CONFIRMATION });
  }
  if (context.interactiveBtnId === RENEWAL_BUTTONS.ANOTHER_DAY.id) {
    return saveAppointmentAndExit({ context, request, status: RENEWAL_APPOINTMENT_STATUS.PENDING_DATE });
  }
  return askAppointment(context);
}

/** Qué paso atiende cada stage RENOVACION:* (el `Record` obliga a que todos los stages tengan su paso). */
const HANDLER_BY_STAGE: Record<RenewalStage, RenewalStepHandler> = {
  [RENEWAL_STAGES.OFFER]: handleOffer,
  [RENEWAL_STAGES.AMOUNT]: handleAmount,
  [RENEWAL_STAGES.TERM]: handleTerm,
  [RENEWAL_STAGES.SCHEDULE]: handleSchedule,
  [RENEWAL_STAGES.APPOINTMENT]: handleAppointment
};

/** Paso que atiende el stage guardado en la conversación (texto libre), o `undefined` si no es de renovación. */
function handlerForStage(input: RenewalStageLookupInput): RenewalStepHandler | undefined {
  const entry = Object.entries(HANDLER_BY_STAGE).find(([stage]) => stage === input.stage);
  return entry?.[1];
}

/**
 * Entrada al flujo. Sin perfil en el piloto no hay límite ni plazos que ofrecer → lo atiende un asesor. Sin límite
 * (NO RENOVACIÓN) se avisa y se cierra. Quien tocó el gancho ya vio racha, nivel y límite: se salta la oferta.
 */
export async function enterRenewal(input: EnterRenewalInput): Promise<void> {
  const { waId } = input;
  const opts: SendOptions = { senderPhoneNumberId: input.senderPhoneNumberId };
  const { cliente: client, credit } = await findClienteWithCredit({ waId });
  if (!client) return enterAttention({ waId, sendOptions: opts });

  const context: RenewalContext = {
    waId,
    client,
    slots: {},
    baseSlots: input.slots ?? {},
    text: "",
    interactiveBtnId: undefined,
    opts
  };
  if (!isRenewalAuthorized({ client })) return closeWithoutRenewal(context);
  if (input.entry === "TEMPLATE") return askAmount(context);

  await goToStep({ context, stage: RENEWAL_STAGES.OFFER, slots: {} });
  const body = buildOfferText({ client, clientName: credit?.nombre });
  return sendButtonsAndLog({ waId, body, buttons: OFFER_BUTTONS, opts });
}

/** Máquina de estados RENOVACION:*. "menu"/"0"/"regresar" por texto lo saca en cualquier paso. */
export async function handleRenewalFlow(input: RenewalFlowInput): Promise<FlowStepResult> {
  const handler = handlerForStage({ stage: input.stage });
  if (!handler) return { handled: false };

  if (input.type !== "interactive" && isMenuExitWord({ text: input.text })) {
    return { handled: true, goToMainMenu: true };
  }

  const opts: SendOptions = { senderPhoneNumberId: input.senderPhoneNumberId };
  const baseSlots = input.slots ?? {};
  const client = await findClienteCreditoByWaId({ waId: input.waId });
  if (!client) {
    await exitFlow({ waId: input.waId, baseSlots });
    await enterAttention({ waId: input.waId, sendOptions: opts });
    return { handled: true };
  }
  // El límite pudo pasar a 0 (CSV nuevo) mientras el cliente iba a medio flujo.
  if (!isRenewalAuthorized({ client })) {
    await closeWithoutRenewal({ waId: input.waId, baseSlots, opts });
    return { handled: true };
  }

  const slots = readRenewalSlots({ slots: input.slots });
  const { text, interactiveBtnId } = input;
  await handler({ waId: input.waId, client, slots, baseSlots, text, interactiveBtnId, opts });
  return { handled: true };
}
