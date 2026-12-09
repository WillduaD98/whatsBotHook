// Ficha "Detalles del contacto" del embudo (spec-14 A5a): se abre por la persona del embudo (`GET /api/funnel/:id`) o
// por su conversación (`GET /api/funnel/conversation/:conversationId`, para quien no está en el embudo). Las dos
// formas usan un solo armador: la tarjeta (con su solicitud si está en atención), el historial, "Datos del prospecto",
// la conversación para el chat y sus eventos a Meta (spec-17 C1b). Solo lee, en paralelo; sin datos de la persona en logs.
import { toFunnelCard } from "../mappers/funnelDto.mapper.js";
import { FunnelError } from "../errors/FunnelErrores.js";
import { Conversation } from "../models/Conversation.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { FunnelStageChange } from "../models/FunnelStageChange.js";
import { Prospect } from "../models/Prospect.js";
import { MAX_FUNNEL_HISTORY_LISTED } from "../shared/limits.constants.js";
import type { ConversationIdInput } from "../types/attention.types.js";
import type { ConversationLean } from "../types/conversation.types.js";
import type { FunnelLeadIdInput, FunnelLeadLean, FunnelStageChangeLean, FunnelWaIdInput } from "../types/funnel.types.js";
import type { AsesorConversationLean, AttentionCardParts, FunnelLeadDetail } from "../types/funnelBoard.types.js";
import type {
  ConversationWaIdLean,
  FunnelContactLookupInput,
  FunnelHistoryInput,
  FunnelProspectAnswers,
  FunnelProspectAnswersLean
} from "../types/funnelDetail.types.js";
import { ATTENTION_CONVERSATION_PROJECTION, ATTENTION_TAB_FILTER } from "./asesorQueuePipeline.js";
import { readPendingByWaId } from "./attentionPending.service.js";
import { findCoverageNames } from "./coverageNames.service.js";
import { readCardSupport } from "./funnelCardSupport.service.js";
import { readLeadMetaEvents } from "./metaEventsOutbox.service.js";
import { findFunnelLeadOrThrow } from "./funnel.service.js";

/** Lo que se lee del prospecto para "Datos del prospecto" (proyección mínima, §18/§23). */
const ANSWERS_PROJECTION = {
  stateId: 1,
  cityId: 1,
  otherStateText: 1,
  otherCityText: 1,
  hasBusiness: 1,
  businessDescription: 1,
  businessAge: 1,
  isMainActivity: 1,
  openDays: 1,
  amount: 1,
  termWeeks: 1,
  weeklyPayment: 1,
  coverageKind: 1,
  location: 1,
  flags: 1,
  _id: 0
} as const;

/** Lo que contestó como prospecto, con los nombres de su estado y ciudad; `null` si nunca fue prospecto. */
async function readProspectAnswers(input: FunnelWaIdInput): Promise<FunnelProspectAnswers | null> {
  const prospect = await Prospect.findOne({ waId: input.waId }, ANSWERS_PROJECTION).lean<FunnelProspectAnswersLean>();
  if (!prospect) return null;
  return { prospect, names: await findCoverageNames({ places: [prospect] }) };
}

/** Su historial de etapas, lo más reciente primero (hasta el tope); vacío si no está en el embudo. */
async function readHistory(input: FunnelHistoryInput): Promise<FunnelStageChangeLean[]> {
  const { lead } = input;
  if (!lead) return [];
  return FunnelStageChange.find({ waId: lead.waId }).sort({ at: -1, _id: -1 }).limit(MAX_FUNNEL_HISTORY_LISTED).lean<FunnelStageChangeLean[]>();
}

/**
 * Su conversación, solo si está en "Atención personalizada" (en la cola o "Sin contestar"), con sus mensajes sin
 * responder (spec-14 A6b); si no está, los dos en `null`.
 */
async function readAttentionCardParts(input: FunnelWaIdInput): Promise<AttentionCardParts> {
  const conversation = await Conversation.findOne(
    { waId: input.waId, ...ATTENTION_TAB_FILTER },
    ATTENTION_CONVERSATION_PROJECTION
  ).lean<AsesorConversationLean>();
  if (!conversation) return { conversation: null, pending: null };
  const pendingByWaId = await readPendingByWaId({ conversations: [conversation], now: new Date() });
  return { conversation, pending: pendingByWaId.get(conversation.waId) ?? null };
}

/** El armador de la ficha: todo lo de esa persona, leído en paralelo. */
async function readContactDetail(input: FunnelContactLookupInput): Promise<FunnelLeadDetail> {
  const { waId, lead } = input;
  const [history, support, answers, conversation, attention, metaEvents] = await Promise.all([
    readHistory({ lead }),
    readCardSupport({ waIds: [waId] }),
    readProspectAnswers({ waId }),
    Conversation.findOne({ waId }).lean<ConversationLean>(),
    readAttentionCardParts({ waId }),
    lead ? readLeadMetaEvents({ leadId: lead._id }) : []
  ]);
  return { card: { ...toFunnelCard({ lead, waId, support }), ...attention }, history, answers, conversation, metaEvents };
}

/** La ficha de una persona del embudo, por su id (404 si no existe). */
export async function getFunnelLeadDetail(input: FunnelLeadIdInput): Promise<FunnelLeadDetail> {
  const lead = await findFunnelLeadOrThrow(input);
  return readContactDetail({ waId: lead.waId, lead });
}

/** La ficha por el id de su conversación, esté o no en el embudo (404 si la conversación no existe). */
export async function getFunnelConversationDetail(input: ConversationIdInput): Promise<FunnelLeadDetail> {
  const conversation = await Conversation.findById(input.conversationId, { waId: 1 }).lean<ConversationWaIdLean>();
  if (!conversation) throw new FunnelError({ funnelCode: "CONVERSACION_NO_ENCONTRADA" });
  const lead = await FunnelLead.findOne({ waId: conversation.waId }).lean<FunnelLeadLean>();
  return readContactDetail({ waId: conversation.waId, lead });
}
