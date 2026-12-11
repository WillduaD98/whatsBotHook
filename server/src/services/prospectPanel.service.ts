// Acceso a datos de "Cita confirmada" (spec-12; desde spec-36 se confirma desde la ficha del embudo): la confirmación
// de la visita en una sola escritura condicional (dos confirmaciones al mismo tiempo no mandan dos mensajes, §12), su
// reversa si C2 no salió, quitar la cita al regresarla en el embudo (spec-45) y soltar la conversación del flujo.
import { isValidObjectId } from "mongoose";
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { isAllowedProspectTransition } from "../mappers/prospect.mapper.js";
import { isFreeTextWindowOpen } from "../mappers/prospectPanel.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { Prospect } from "../models/Prospect.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { PROSPECT_AWAITING_CONFIRMATION, PROSPECT_STAGE, PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { ProspectLean, ProspectLookupInput, ProspectTransitionInput } from "../types/prospect.types.js";
import type {
  ConfirmProspectVisitInput,
  ConversationWindowLean,
  ProspectIdInput,
  RevertConfirmedVisitInput
} from "../types/prospectPanel.types.js";
import { isBeforeTodayInMexico } from "../utils/fecha.js";

/** Paso que da "Cita confirmada": de esperar la visita a terminado (validado contra la tabla de transiciones). */
const CONFIRM_TRANSITION: ProspectTransitionInput = { from: "AWAITING_VISIT", to: "DONE" };

/** Reversa de "Cita confirmada" (C2 no salió, o la regresaron en el embudo): de terminado a esperar la visita. */
const REVERT_CONFIRM_TRANSITION: ProspectTransitionInput = { from: "DONE", to: "AWAITING_VISIT" };

/**
 * Lo que tiene una cita para quitársela: el paso y el desenlace de una confirmada (filtro de las dos reversas y de la
 * búsqueda del script de spec-45b).
 */
export const SCHEDULED_VISIT_FILTER = { step: REVERT_CONFIRM_TRANSITION.from, outcome: PROSPECT_VISIT_CONFIRMED } as const;

/** Quitar la cita: vuelve a POR_CONFIRMAR, sin día, quién ni cuándo (la misma escritura en las dos reversas, §6). */
const UNDO_VISIT_UPDATE = {
  $set: { step: REVERT_CONFIRM_TRANSITION.to, outcome: PROSPECT_AWAITING_CONFIRMATION },
  $unset: { visitDate: 1, confirmedBy: 1, confirmedAt: 1 }
} as const;

/**
 * Hora del último mensaje del prospecto (abre su ventana de 24 h), o `null` si no tiene conversación. La usan "Cita
 * confirmada" y el aviso de "No cumplió condiciones" (spec-44).
 */
export async function findLastUserInteraction(input: ProspectLookupInput): Promise<Date | null> {
  const conversation = await Conversation.findOne({ waId: input.waId }, { waId: 1, lastUserInteractionAt: 1 }).lean<ConversationWindowLean>();
  return conversation?.lastUserInteractionAt ?? null;
}

/** La solicitud por su id, o 404 si el id no tiene forma de id o no existe. La usan confirmar y reagendar. */
export async function findProspectByIdOrThrow(input: ProspectIdInput): Promise<ProspectLean> {
  const { id } = input;
  const prospect = isValidObjectId(id) ? await Prospect.findById(id).lean<ProspectLean>() : null;
  if (!prospect) throw new ProspectPanelError({ prospectPanelCode: "SOLICITUD_NO_ENCONTRADA" });
  return prospect;
}

/**
 * "Cita confirmada": revisa que el día no haya pasado (400), que la solicitud exista (404), que siga POR_CONFIRMAR
 * (409) y que su último mensaje sea de hace menos de 24 h (409). Luego la pasa a DONE + CITA_CONFIRMADA con el día,
 * quién y cuándo, en una escritura condicional a POR_CONFIRMAR: si otra confirmación ganó, 409 "ya fue atendida".
 */
export async function confirmProspectVisit(input: ConfirmProspectVisitInput): Promise<ProspectLean> {
  const { id, visitDate, actor, now } = input;
  if (isBeforeTodayInMexico({ day: visitDate, now })) throw new ProspectPanelError({ prospectPanelCode: "DIA_PASADO" });
  const prospect = await findProspectByIdOrThrow({ id });
  if (prospect.outcome !== PROSPECT_AWAITING_CONFIRMATION) throw new ProspectPanelError({ prospectPanelCode: "YA_ATENDIDA" });
  const lastUserInteractionAt = await findLastUserInteraction({ waId: prospect.waId });
  if (!isFreeTextWindowOpen({ lastUserInteractionAt, now })) throw new ProspectPanelError({ prospectPanelCode: "VENTANA_CERRADA" });
  if (!isAllowedProspectTransition(CONFIRM_TRANSITION)) throw new Error("Transición de prospecto no permitida al confirmar");
  const confirmed = await Prospect.findOneAndUpdate(
    { _id: prospect._id, step: CONFIRM_TRANSITION.from, outcome: PROSPECT_AWAITING_CONFIRMATION },
    { $set: { step: CONFIRM_TRANSITION.to, outcome: PROSPECT_VISIT_CONFIRMED, visitDate, confirmedBy: actor, confirmedAt: now } },
    { returnDocument: "after" }
  ).lean<ProspectLean>();
  if (!confirmed) throw new ProspectPanelError({ prospectPanelCode: "YA_ATENDIDA" });
  return confirmed;
}

/**
 * Deshace "Cita confirmada" porque C2 no salió (spec-12, WD): la solicitud vuelve a POR_CONFIRMAR (y a su marca en el
 * embudo), sin día, quién ni cuándo. Escritura condicional a CITA_CONFIRMADA con la misma hora de confirmación: solo
 * se deshace la confirmación propia, nunca otra. `true` si de verdad volvió a pendiente.
 */
export async function revertConfirmedVisit(input: RevertConfirmedVisitInput): Promise<boolean> {
  if (!isAllowedProspectTransition(REVERT_CONFIRM_TRANSITION)) throw new Error("Transición de prospecto no permitida al revertir");
  const result = await Prospect.updateOne(
    { _id: input.prospectId, ...SCHEDULED_VISIT_FILTER, confirmedAt: input.confirmedAt },
    UNDO_VISIT_UPDATE
  );
  return result.modifiedCount === 1;
}

/**
 * Le quita la cita porque en el embudo la regresaron de "Cita agendada" a "Solicitud completa" (spec-45): vuelve a
 * POR_CONFIRMAR (otra vez se puede confirmar y el bot ya no reenvía la fecha vieja), aunque el día ya haya pasado.
 * Escritura condicional a una cita confirmada: sin solicitud, o si no tenía cita, no hace nada. Al cliente no se le
 * avisa; el equipo le agenda la nueva fecha. `true` si de verdad se la quitó (la usa el script de spec-45b).
 */
export async function undoScheduledVisit(input: ProspectLookupInput): Promise<boolean> {
  if (!isAllowedProspectTransition(REVERT_CONFIRM_TRANSITION)) throw new Error("Transición de prospecto no permitida al regresar la cita");
  const result = await Prospect.updateOne({ waId: input.waId, ...SCHEDULED_VISIT_FILTER }, UNDO_VISIT_UPDATE);
  return result.modifiedCount === 1;
}

/**
 * Suelta la conversación del flujo de prospectos (vuelve al bot normal) solo si seguía marcada en él: si ya está con
 * una persona o en otro flujo, no se toca.
 */
export async function releaseProspectConversation(input: ProspectLookupInput): Promise<void> {
  await Conversation.updateOne(
    { waId: input.waId, stage: PROSPECT_STAGE },
    { $set: { stage: CONVERSATION_START_STAGE, lastIntent: CONVERSATION_START_INTENT } }
  );
}
