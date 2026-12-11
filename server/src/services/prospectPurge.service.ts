// Limpieza de prospectos inactivos (spec-34): el conteo del aviso del Embudo (cuántos se borrarán en 7 días, por
// etapa) y el borrado. Por persona, en este orden: reclamarla (una sola instancia la toma), volver a revisar que se
// pueda borrar, escribir su registro anónimo de análisis (idempotente), borrar sus archivos, borrar sus datos y, al
// final, su conversación (solo si sigue inactiva). Si algo falla a medias, la siguiente corrida la encuentra y termina.
// Los logs solo llevan conteos e ids internos, nunca el teléfono, el nombre ni la descripción (§22).
import { env } from "../config/env.js";
import { prospectMediaUrlsOf, tallyPurgeByStage, toProspectArchiveRecord } from "../mappers/prospectPurge.mapper.js";
import { AdReferral } from "../models/AdReferral.js";
import { CampaignTouch } from "../models/CampaignTouch.js";
import { Conversation } from "../models/Conversation.js";
import { CoverageCircle } from "../models/CoverageCircle.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { FunnelStageChange } from "../models/FunnelStageChange.js";
import { Message } from "../models/Message.js";
import { MetaConversionEvent } from "../models/MetaConversionEvent.js";
import { Prospect } from "../models/Prospect.js";
import { ProspectArchive } from "../models/ProspectArchive.js";
import { ProspectVisitChange } from "../models/ProspectVisitChange.js";
import { ClienteVerificationAttempt } from "../models/ClienteVerificationAttempt.js";
import { PROSPECT_PURGE_CLAIM_LEASE_MS, PROSPECT_PURGE_INACTIVE_MS, PROSPECT_PURGE_NOTICE_MS } from "../shared/limits.constants.js";
import { META_EVENT_PENDING_STATUS } from "../shared/metaEvents.constants.js";
import type { CampaignTouchKeywordsLean } from "../types/campaign.types.js";
import type { NowInput } from "../types/date.types.js";
import type { FunnelLeadLean } from "../types/funnel.types.js";
import type { ProspectLean } from "../types/prospect.types.js";
import type {
  CoverageCircleNameLean,
  FunnelLeadStageLean,
  ProspectPurgePreviewDto,
  PurgeClaimLean,
  PurgePersonDataInput,
  PurgePersonInput
} from "../types/prospectPurge.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo, waIdListVariants, waIdVariants } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { findCoverageNames } from "./coverageNames.service.js";
import { deleteMediaFiles } from "./media.service.js";
import { filterPurgeable, inactiveConversationFilter, scanPurgeable } from "./prospectPurgeEligibility.service.js";

const log = createLogger("prospect-purge");

/**
 * Cuántos se borrarán en los próximos `PROSPECT_PURGE_NOTICE_MS` (spec-34): los que hoy llevan 30 − 7 días sin
 * actividad o más (incluye a los que ya pasaron de 30 y siguen sin borrarse), separados por etapa del embudo, y si el
 * borrado está encendido. Cuenta con la misma regla que el borrado.
 */
export async function previewProspectPurge(input: NowInput): Promise<ProspectPurgePreviewDto> {
  const cutoff = new Date(input.now.getTime() - PROSPECT_PURGE_INACTIVE_MS + PROSPECT_PURGE_NOTICE_MS);
  const waIds: WaId[] = [];
  await scanPurgeable({
    cutoff,
    onBatch: (eligible) => {
      waIds.push(...eligible.map((candidate) => normalizeTo({ waId: candidate.waId })));
      return Promise.resolve();
    }
  });
  const leads = await FunnelLead.find({ waId: { $in: waIdListVariants({ waIds }) } }, { waId: 1, stage: 1 }).lean<FunnelLeadStageLean[]>();
  const stageByWaId = new Map(leads.map((lead) => [normalizeTo({ waId: lead.waId }), lead.stage]));
  return { enabled: env.prospectPurgeEnabled, total: waIds.length, byStage: tallyPurgeByStage({ waIds, stageByWaId }) };
}

/** Reclama la conversación si sigue inactiva y nadie más la tiene (lease); `false` si no se pudo. */
async function claimConversation(input: PurgePersonInput): Promise<boolean> {
  const { candidate, cutoff, now } = input;
  const claimed = await Conversation.findOneAndUpdate(
    {
      _id: candidate._id,
      ...inactiveConversationFilter({ cutoff }),
      $and: [{ $or: [{ purgeClaimedUntil: null }, { purgeClaimedUntil: { $lte: now } }] }]
    },
    { $set: { purgeClaimedUntil: new Date(now.getTime() + PROSPECT_PURGE_CLAIM_LEASE_MS) } },
    { projection: { _id: 1 } }
  ).lean<PurgeClaimLean>();
  return claimed !== null;
}

/** Escribe su registro anónimo de análisis; si ya existe (otra corrida), no lo duplica ni lo cambia. */
async function writeArchive(input: PurgePersonDataInput): Promise<void> {
  const { conversation, now } = input;
  const waId = { $in: waIdVariants({ waId: conversation.waId }) };
  const [prospect, lead, touch, adReferral] = await Promise.all([
    Prospect.findOne({ waId }).lean<ProspectLean>(),
    FunnelLead.findOne({ waId }).lean<FunnelLeadLean>(),
    CampaignTouch.findOne({ waId }, { firstKeyword: 1, lastKeyword: 1 }).lean<CampaignTouchKeywordsLean>(),
    AdReferral.exists({ waId })
  ]);
  const [names, circle] = await Promise.all([
    findCoverageNames({ places: prospect ? [prospect] : [] }),
    prospect?.matchedCircleId ? CoverageCircle.findById(prospect.matchedCircleId, { name: 1 }).lean<CoverageCircleNameLean>() : null
  ]);
  const hasAdReferral = adReferral !== null;
  const record = toProspectArchiveRecord({ conversation, prospect, lead, touch, hasAdReferral, names, zoneName: circle?.name ?? null, now });
  await ProspectArchive.updateOne({ conversationId: conversation._id }, { $setOnInsert: record }, { upsert: true });
}

/**
 * Borra sus archivos y sus datos (mensajes, solicitud y sus cambios de día, tarjeta e historial del embudo, campaña,
 * anuncio y eventos a Meta ya terminados) y al final su conversación, solo si sigue inactiva con el mismo filtro del
 * reclamo (si a media corrida le escribió el equipo o la tomó un asesor, se queda). `true` si la conversación se
 * borró.
 */
async function deletePersonData(input: PurgePersonDataInput): Promise<boolean> {
  const { conversation, cutoff } = input;
  const waId = { $in: waIdVariants({ waId: conversation.waId }) };
  const [mediaUrls, prospect] = await Promise.all([
    Message.distinct("mediaUrl", { waId, mediaUrl: { $type: "string" } }),
    Prospect.findOne({ waId }).lean<ProspectLean>()
  ]);
  const messageMediaUrls = mediaUrls.filter((mediaUrl): mediaUrl is string => typeof mediaUrl === "string");
  await deleteMediaFiles({ mediaUrls: prospectMediaUrlsOf({ messageMediaUrls, prospect }) });
  await Promise.all([
    Message.deleteMany({ waId }),
    Prospect.deleteMany({ waId }),
    FunnelLead.deleteMany({ waId }),
    FunnelStageChange.deleteMany({ waId }),
    ProspectVisitChange.deleteMany({ waId }),
    ClienteVerificationAttempt.deleteMany({ waId }),
    CampaignTouch.deleteMany({ waId }),
    AdReferral.deleteMany({ waId }),
    MetaConversionEvent.deleteMany({ waId, status: { $ne: META_EVENT_PENDING_STATUS } })
  ]);
  const removed = await Conversation.deleteOne({ _id: conversation._id, ...inactiveConversationFilter({ cutoff }) });
  return removed.deletedCount === 1;
}

/** Borra a una persona (reclamo → revisión → registro → borrado); `true` si se borró. */
async function purgePerson(input: PurgePersonInput): Promise<boolean> {
  if (!(await claimConversation(input))) return false;
  const stillPurgeable = await filterPurgeable({ cutoff: input.cutoff, candidates: [input.candidate] });
  if (stillPurgeable.length === 0) return false;
  const data: PurgePersonDataInput = { conversation: input.candidate, cutoff: input.cutoff, now: input.now };
  await writeArchive(data);
  return deletePersonData(data);
}

/** Igual que `purgePerson`, pero una persona que falla no frena a las demás: se loguea con su id interno. */
async function purgePersonSafely(input: PurgePersonInput): Promise<boolean> {
  try {
    return await purgePerson(input);
  } catch (error: unknown) {
    log.warn("No se pudo borrar un prospecto inactivo; la siguiente corrida lo retoma", {
      conversationId: input.candidate._id.toString(),
      error: toSafeErrorFields(error)
    });
    return false;
  }
}

/** Una corrida del borrado: todos los que llevan `PROSPECT_PURGE_INACTIVE_MS` sin actividad y se pueden borrar. */
export async function runProspectPurge(input: NowInput): Promise<number> {
  const { now } = input;
  const cutoff = new Date(now.getTime() - PROSPECT_PURGE_INACTIVE_MS);
  let purged = 0;
  const batches = await scanPurgeable({
    cutoff,
    onBatch: async (eligible) => {
      for (const candidate of eligible) {
        if (await purgePersonSafely({ candidate, cutoff, now })) purged++;
      }
    }
  });
  log.info("Limpieza de prospectos inactivos", { purged, batches });
  return purged;
}
