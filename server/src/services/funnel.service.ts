// Escrituras del embudo de crédito (spec-14 tarea A): la entrada de quien escribe sin estar en el embudo (a NUEVO, o a
// su etapa si ya fue prospecto), los movimientos automáticos del bot, el "Mover a…" del panel (nunca a un bloqueado),
// el paso a Perdido al bloquear (spec-35), el cierre o la reapertura de la solicitud con "No cumplió condiciones"
// (spec-44), quitarle la cita al regresar de "Cita agendada" (spec-45) y la puesta en el embudo que comparten esa
// entrada y el acomodo inicial de los prospectos que ya existían.
// Cada cambio de etapa es una escritura condicional a la etapa que se leyó (§12) y deja su entrada en el historial.
// Lo automático nunca frena ni rompe la respuesta al cliente: si falla, se loguea sin teléfono ni texto.
import { isValidObjectId } from "mongoose";
import { FunnelError } from "../errors/FunnelErrores.js";
import {
  funnelEntryFor,
  isAllowedBotMove,
  isAllowedManualMove,
  isConfirmationOnlyMove,
  isFunnelCliente,
  placedDataOf,
  toFunnelBlockLossUpdate,
  toFunnelStageUpdate
} from "../mappers/funnel.mapper.js";
import { panelActor } from "../mappers/changeActor.mapper.js";
import { isLeadSubmittedEntry } from "../mappers/metaEvents.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { FunnelStageChange } from "../models/FunnelStageChange.js";
import { Prospect } from "../models/Prospect.js";
import {
  FUNNEL_BOT_ACTOR,
  FUNNEL_LOST_STAGE,
  FUNNEL_NOT_ELIGIBLE_REASON,
  FUNNEL_SUBMITTED_STAGE,
  FUNNEL_VISIT_SCHEDULED_STAGE
} from "../shared/funnel.constants.js";
import type {
  FunnelBlockLossInput,
  FunnelBotMoveInput,
  FunnelEntryInput,
  FunnelLeadIdInput,
  FunnelLeadLean,
  FunnelPanelMoveInput,
  FunnelPlaceInput,
  FunnelProspectSourceLean,
  FunnelProspectSyncInput,
  FunnelStageChangeInput,
  FunnelWaIdInput
} from "../types/funnel.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { withoutUndefined } from "../utils/definedFields.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { waIdVariants } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { enqueueLeadSubmittedSafely } from "./metaEventsOutbox.service.js";
import { existsClienteCredito } from "./clienteCredito.service.js";
import { isContactBlocked } from "./contactBlock.service.js";
import { closeProspectAsNotEligible, reopenProspectFromNotEligible } from "./prospectNotEligible.service.js";
import { undoScheduledVisit } from "./prospectPanel.service.js";

const log = createLogger("funnel");

/**
 * Agrega un cambio al historial (solo se crea; nunca se actualiza ni se borra; sin el `leadId`) y, si es una entrada a
 * "Solicitud completa", encola el evento a Meta (spec-17). El encolado nunca lanza: si falla, el cambio sigue igual.
 */
export async function recordFunnelStageChange(input: FunnelStageChangeInput): Promise<void> {
  const { leadId, ...change } = input;
  await FunnelStageChange.create(withoutUndefined({ fields: change }));
  if (isLeadSubmittedEntry(input)) await enqueueLeadSubmittedSafely({ leadId, waId: input.waId, at: input.at });
}

/**
 * Pone a la persona en el embudo solo si todavía no está (nunca pisa a nadie; si dos escrituras llegan juntas, solo
 * una la crea) y deja la entrada en el historial a nombre de quien la puso. `true` si la puso.
 */
export async function placeInFunnel(input: FunnelPlaceInput): Promise<boolean> {
  const { waId, placement, enteredAt, actor } = input;
  const result = await FunnelLead.updateOne(
    { waId },
    { $setOnInsert: { ...placement, stageEnteredAt: enteredAt } },
    { upsert: true }
  );
  if (result.upsertedCount !== 1 || !result.upsertedId) return false;
  const { stage, lostReason } = placement;
  await recordFunnelStageChange({ leadId: result.upsertedId, waId, from: undefined, to: stage, lostReason, actor, at: enteredAt });
  return true;
}

/**
 * Le escribe al bot sin estar en el embudo ni ser cliente (reporte del Piloto o crédito verificado en el chat): entra
 * a NUEVO, o, si ya fue prospecto, directo a la etapa de su desenlace, igual que en el acomodo inicial (spec-14).
 */
async function registerFunnelEntry(input: FunnelEntryInput): Promise<void> {
  const { waId, clienteVerificado } = input;
  if (await isInFunnel({ waId })) return;
  const inClienteCredito = await existsClienteCredito({ waId });
  if (isFunnelCliente({ inClienteCredito, clienteVerificado })) return;
  const prospect = await Prospect.findOne({ waId }, { waId: 1, outcome: 1, startedAt: 1, updatedAt: 1, _id: 0 }).lean<FunnelProspectSourceLean>();
  await placeInFunnel({ waId, ...funnelEntryFor({ prospect, now: new Date() }), actor: FUNNEL_BOT_ACTOR });
}

/**
 * Registra la entrada al embudo sin frenar la atención: un duplicado (otro mensaje ganó) se ignora; cualquier otra
 * falla se loguea solo con el `messageId` y se sigue.
 */
export async function registerFunnelEntrySafely(input: FunnelEntryInput): Promise<void> {
  try {
    await registerFunnelEntry(input);
  } catch (error) {
    if (isDuplicateKeyError({ error })) return;
    log.warn("No se registró la entrada al embudo; se sigue procesando", { messageId: input.messageId, error: toSafeErrorFields(error) });
  }
}

/**
 * Movimiento automático: solo si la persona está en el embudo y el mapa lo permite (el bot solo avanza, P1). La
 * escritura es condicional a la etapa leída: si alguien la movió entre tanto, no se pisa.
 */
async function moveFunnelStageByBot(input: FunnelBotMoveInput): Promise<void> {
  const { waId, to, lostReason, actor } = input;
  const lead = await FunnelLead.findOne({ waId }).lean<FunnelLeadLean>();
  if (!lead || !isAllowedBotMove({ lead, to })) return;
  const now = new Date();
  const update = toFunnelStageUpdate({ lead, to, lostReason, now });
  const moved = await FunnelLead.updateOne({ _id: lead._id, stage: lead.stage }, update);
  if (moved.modifiedCount !== 1) return;
  await recordFunnelStageChange({ leadId: lead._id, waId, from: lead.stage, to, lostReason, actor, at: now });
}

/**
 * Movimiento automático que nunca frena ni rompe la respuesta al cliente: si falla, se loguea solo la etapa a la que
 * iba (sin teléfono ni texto) y se sigue.
 */
export async function moveFunnelStageByBotSafely(input: FunnelBotMoveInput): Promise<void> {
  try {
    await moveFunnelStageByBot(input);
  } catch (error) {
    log.warn("No se movió la etapa del embudo; se sigue", { to: input.to, error: toSafeErrorFields(error) });
  }
}

/** La persona del embudo por su id; 404 si el id no es válido o no existe. */
export async function findFunnelLeadOrThrow(input: FunnelLeadIdInput): Promise<FunnelLeadLean> {
  const { id } = input;
  const lead = isValidObjectId(id) ? await FunnelLead.findById(id).lean<FunnelLeadLean>() : null;
  if (!lead) throw new FunnelError({ funnelCode: "PERSONA_NO_ENCONTRADA" });
  return lead;
}

/**
 * Pasa a `PERDIDO` con el motivo del bloqueo (spec-35), o solo le cambia el motivo si ya estaba perdido (conserva la
 * etapa en que estaba), y deja el cambio en el historial a nombre de quien bloqueó. Si no está en el embudo (un
 * cliente) o ya tiene ese motivo, no hace nada. La escritura es condicional a lo leído (§12): si alguien la movió en
 * ese instante, no se pisa y se loguea solo el id de la persona del embudo; el bloqueo sigue.
 */
export async function loseFunnelLeadForBlock(input: FunnelBlockLossInput): Promise<void> {
  const { reason, actor, at } = input;
  const lead = await FunnelLead.findOne({ waId: { $in: waIdVariants({ waId: input.waId }) } }).lean<FunnelLeadLean>();
  if (!lead || lead.lostReason === reason) return;
  const moved = await FunnelLead.updateOne(
    { _id: lead._id, stage: lead.stage, lostReason: lead.lostReason ?? null },
    toFunnelBlockLossUpdate({ lead, reason, now: at })
  );
  if (moved.modifiedCount !== 1) {
    log.warn("No se pasó a Perdido por el bloqueo: la etapa cambió al mismo tiempo", { leadId: String(lead._id) });
    return;
  }
  await recordFunnelStageChange({ leadId: lead._id, waId: lead.waId, from: lead.stage, to: FUNNEL_LOST_STAGE, lostReason: reason, actor, at });
}

/**
 * La solicitud sigue al movimiento del panel: de "Cita agendada" de vuelta a "Solicitud completa" se le quita la cita
 * (spec-45, aunque el día ya haya pasado); a Perdido por "No cumplió condiciones" se cierra; de Perdido con ese motivo
 * a otra etapa vuelve a como iba (spec-44, R1). Otros movimientos no la tocan.
 */
async function syncProspectWithPanelMove(input: FunnelProspectSyncInput): Promise<void> {
  const { lead, to, lostReason } = input;
  if (lead.stage === FUNNEL_VISIT_SCHEDULED_STAGE && to === FUNNEL_SUBMITTED_STAGE) {
    await undoScheduledVisit({ waId: lead.waId });
    return;
  }
  if (to === FUNNEL_LOST_STAGE && lostReason === FUNNEL_NOT_ELIGIBLE_REASON) {
    await closeProspectAsNotEligible({ waId: lead.waId });
    return;
  }
  const wasNotEligible = lead.stage === FUNNEL_LOST_STAGE && lead.lostReason === FUNNEL_NOT_ELIGIBLE_REASON;
  if (wasNotEligible && to !== FUNNEL_LOST_STAGE) await reopenProspectFromNotEligible({ waId: lead.waId });
}

/**
 * "Mover a…" del panel: 404 si no existe, 409 si su etapa ya no es la que vio el panel, 409 si el contacto está
 * bloqueado (spec-35: primero se desbloquea), 409 si avanza a "Cita agendada" (se agenda solo confirmando la cita,
 * spec-31), 400 si el mapa no permite el movimiento. La escritura es condicional a la etapa leída: si otro la movió
 * antes, 409; a Crédito colocado lleva en esa misma escritura el monto y la frecuencia (spec-46). Deja el cambio en
 * el historial con el usuario del token y la solicitud sigue al movimiento (`syncProspectWithPanelMove`,
 * spec-44/45). Devuelve el teléfono de la persona movida: si llega aquí, este movimiento ganó.
 */
export async function moveFunnelStageByPanel(input: FunnelPanelMoveInput): Promise<WaId> {
  const { from, to, lostReason, username } = input;
  const lead = await findFunnelLeadOrThrow(input);
  if (lead.stage !== from) throw new FunnelError({ funnelCode: "ETAPA_YA_CAMBIO" });
  if (await isContactBlocked({ waId: lead.waId })) throw new FunnelError({ funnelCode: "CONTACTO_BLOQUEADO" });
  if (isConfirmationOnlyMove({ from, to })) throw new FunnelError({ funnelCode: "CITA_SOLO_CONFIRMANDO" });
  if (!isAllowedManualMove({ lead, to, lostReason })) throw new FunnelError({ funnelCode: "MOVIMIENTO_NO_PERMITIDO" });
  const now = new Date();
  const update = toFunnelStageUpdate({ lead, to, lostReason, now, placed: placedDataOf(input) });
  const moved = await FunnelLead.updateOne({ _id: lead._id, stage: from }, update);
  if (moved.modifiedCount !== 1) throw new FunnelError({ funnelCode: "ETAPA_YA_CAMBIO" });
  await recordFunnelStageChange({ leadId: lead._id, waId: lead.waId, from, to, lostReason, actor: panelActor({ username }), at: now });
  await syncProspectWithPanelMove({ lead, to, lostReason });
  return lead.waId;
}

/** Ya está en el embudo (en cualquier etapa). */
export async function isInFunnel(input: FunnelWaIdInput): Promise<boolean> {
  const found = await FunnelLead.exists({ waId: input.waId });
  return found !== null;
}

/** Es cliente y no entra al embudo: está en el reporte del Piloto (activo o no) o verificó su crédito en el chat. */
export async function isFunnelClienteWaId(input: FunnelWaIdInput): Promise<boolean> {
  const { waId } = input;
  const [inClienteCredito, verified] = await Promise.all([
    existsClienteCredito({ waId }),
    Conversation.exists({ waId, clienteVerificado: true })
  ]);
  return isFunnelCliente({ inClienteCredito, clienteVerificado: verified !== null });
}
