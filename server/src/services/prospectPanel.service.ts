// Acceso a datos del panel "Solicitudes por confirmar" (spec-12): la lista de solicitudes POR_CONFIRMAR con sus datos
// de apoyo (último mensaje, campaña, nombres de estado y ciudad) y el total, la confirmación de la visita en una sola
// escritura condicional (dos confirmaciones al mismo tiempo no mandan dos mensajes, §12) y su reversa si C2 no salió.
import { isValidObjectId, type FilterQuery } from "mongoose";
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { isAllowedProspectTransition } from "../mappers/prospect.mapper.js";
import { isConfirmWindowOpen } from "../mappers/prospectPanel.mapper.js";
import { CampaignTouch } from "../models/CampaignTouch.js";
import { Conversation } from "../models/Conversation.js";
import { CoverageCity } from "../models/CoverageCity.js";
import { CoverageState } from "../models/CoverageState.js";
import { Prospect } from "../models/Prospect.js";
import { CONVERSATION_START_INTENT, CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { MAX_PENDING_PROSPECTS_LISTED } from "../shared/limits.constants.js";
import { PROSPECT_AWAITING_CONFIRMATION, PROSPECT_STAGE, PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { ProspectLean, ProspectLookupInput, ProspectTransitionInput } from "../types/prospect.types.js";
import type {
  CampaignKeywordLean,
  ConfirmProspectVisitInput,
  ConversationWindowLean,
  CoverageCatalogIds,
  CoverageNameLean,
  CoverageNamesInput,
  PendingProspectListInput,
  PendingProspectLookups,
  PendingProspectsData,
  ProspectIdInput,
  RevertConfirmedVisitInput
} from "../types/prospectPanel.types.js";
import { isBeforeTodayInMexico } from "../utils/fecha.js";

/** Paso que da "Cita confirmada": de esperar la visita a terminado (validado contra la tabla de transiciones). */
const CONFIRM_TRANSITION: ProspectTransitionInput = { from: "AWAITING_VISIT", to: "DONE" };

/** Reversa de "Cita confirmada" cuando C2 no salió: de terminado a esperar la visita otra vez (en la tabla). */
const REVERT_CONFIRM_TRANSITION: ProspectTransitionInput = { from: "DONE", to: "AWAITING_VISIT" };

/** Ids de estado y ciudad elegidos de la lista (sin repetir), para pedir sus nombres. */
function catalogIdsOf(input: PendingProspectListInput): CoverageCatalogIds {
  const { prospects } = input;
  const stateIds = new Set(prospects.flatMap((prospect) => (prospect.stateId ? [String(prospect.stateId)] : [])));
  const cityIds = new Set(prospects.flatMap((prospect) => (prospect.cityId ? [String(prospect.cityId)] : [])));
  return { stateIds: [...stateIds], cityIds: [...cityIds] };
}

/** Nombre de cada estado o ciudad por su id en texto. */
function namesById(input: CoverageNamesInput): ReadonlyMap<string, string> {
  return new Map(input.entries.map((entry) => [String(entry._id), entry.name]));
}

/** Último mensaje, última campaña y nombres de estado y ciudad de las solicitudes de la lista (lecturas en paralelo). */
async function loadPendingLookups(input: PendingProspectListInput): Promise<PendingProspectLookups> {
  const waIds = input.prospects.map((prospect) => prospect.waId);
  const { stateIds, cityIds } = catalogIdsOf(input);
  const [conversations, touches, states, cities] = await Promise.all([
    Conversation.find({ waId: { $in: waIds } }, { waId: 1, lastUserInteractionAt: 1 }).lean<ConversationWindowLean[]>(),
    CampaignTouch.find({ waId: { $in: waIds } }, { waId: 1, lastKeyword: 1 }).lean<CampaignKeywordLean[]>(),
    CoverageState.find({ _id: { $in: stateIds } }, { name: 1 }).lean<CoverageNameLean[]>(),
    CoverageCity.find({ _id: { $in: cityIds } }, { name: 1 }).lean<CoverageNameLean[]>()
  ]);
  return {
    lastInteractionByWaId: new Map(conversations.map((conversation) => [conversation.waId, conversation.lastUserInteractionAt])),
    campaignByWaId: new Map(touches.map((touch) => [touch.waId, touch.lastKeyword])),
    stateNames: namesById({ entries: states }),
    cityNames: namesById({ entries: cities })
  };
}

/**
 * Solicitudes POR_CONFIRMAR, las más viejas primero (hasta el tope de la lista), con sus datos de apoyo y el total
 * real (para avisar en el panel si hay más de las que se muestran).
 */
export async function listPendingProspects(): Promise<PendingProspectsData> {
  const filter: FilterQuery<ProspectLean> = { outcome: PROSPECT_AWAITING_CONFIRMATION };
  const [prospects, total] = await Promise.all([
    Prospect.find(filter).sort({ submittedAt: 1 }).limit(MAX_PENDING_PROSPECTS_LISTED).lean<ProspectLean[]>(),
    Prospect.countDocuments(filter)
  ]);
  return { prospects, total, lookups: await loadPendingLookups({ prospects }) };
}

/** Hora del último mensaje del prospecto (abre su ventana de 24 h), o `null` si no tiene conversación. */
async function findLastUserInteraction(input: ProspectLookupInput): Promise<Date | null> {
  const conversation = await Conversation.findOne({ waId: input.waId }, { waId: 1, lastUserInteractionAt: 1 }).lean<ConversationWindowLean>();
  return conversation?.lastUserInteractionAt ?? null;
}

/** La solicitud por su id, o 404 si el id no tiene forma de id o no existe. */
async function findProspectByIdOrThrow(input: ProspectIdInput): Promise<ProspectLean> {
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
  if (!isConfirmWindowOpen({ lastUserInteractionAt, now })) throw new ProspectPanelError({ prospectPanelCode: "VENTANA_CERRADA" });
  if (!isAllowedProspectTransition(CONFIRM_TRANSITION)) throw new Error("Transición de prospecto no permitida al confirmar");
  const confirmed = await Prospect.findOneAndUpdate(
    { _id: prospect._id, step: CONFIRM_TRANSITION.from, outcome: PROSPECT_AWAITING_CONFIRMATION },
    { $set: { step: CONFIRM_TRANSITION.to, outcome: PROSPECT_VISIT_CONFIRMED, visitDate, confirmedBy: actor, confirmedAt: now } },
    { new: true }
  ).lean<ProspectLean>();
  if (!confirmed) throw new ProspectPanelError({ prospectPanelCode: "YA_ATENDIDA" });
  return confirmed;
}

/**
 * Deshace "Cita confirmada" porque C2 no salió (spec-12, WD): la solicitud vuelve a POR_CONFIRMAR y a la lista del
 * panel, sin día, quién ni cuándo. Escritura condicional a CITA_CONFIRMADA con la misma hora de confirmación: solo
 * se deshace la confirmación propia, nunca otra. `true` si de verdad volvió a pendiente.
 */
export async function revertConfirmedVisit(input: RevertConfirmedVisitInput): Promise<boolean> {
  if (!isAllowedProspectTransition(REVERT_CONFIRM_TRANSITION)) throw new Error("Transición de prospecto no permitida al revertir");
  const result = await Prospect.updateOne(
    {
      _id: input.prospectId,
      step: REVERT_CONFIRM_TRANSITION.from,
      outcome: PROSPECT_VISIT_CONFIRMED,
      confirmedAt: input.confirmedAt
    },
    {
      $set: { step: REVERT_CONFIRM_TRANSITION.to, outcome: PROSPECT_AWAITING_CONFIRMATION },
      $unset: { visitDate: 1, confirmedBy: 1, confirmedAt: 1 }
    }
  );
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
