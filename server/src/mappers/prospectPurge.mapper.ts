// Reglas puras de la limpieza de prospectos inactivos (spec-34), sin BD: qué candidatas se pueden borrar (sin ningún
// bloqueo, comparando el teléfono en formato interno; las variantes 52/521 viven en utils/normalize.ts), el
// registro anónimo de análisis (sin nombre, teléfono, waId, fotos ni coordenadas), los archivos de la persona y el
// conteo por etapa del aviso del Embudo.
import { PROSPECT_ARCHIVE_DESCRIPTION_MAX_LENGTH } from "../shared/limits.constants.js";
import { PURGE_NO_FUNNEL_STAGE } from "../shared/prospectPurge.constants.js";
import type {
  ArchiveBusinessPart,
  ArchiveFunnelPart,
  ArchiveLeadInput,
  ArchiveOriginInput,
  ArchivePlaceInput,
  ArchivePlacePart,
  ArchiveProspectInput,
  ArchiveRequestPart,
  ProspectArchiveOrigin,
  ProspectArchiveRecord,
  ProspectArchiveSourceInput,
  ProspectMediaUrlsInput,
  PurgeableFilterInput,
  PurgeCandidateLean,
  PurgeStage,
  PurgeStageCount,
  PurgeStageTallyInput
} from "../types/prospectPurge.types.js";
import { normalizeTo, truncateText } from "../utils/normalize.js";
import { cityNameOf, stateNameOf } from "./coverageNames.mapper.js";

/** Las candidatas que no tienen ningún bloqueo; un bloqueo en cualquier formato del teléfono cuenta (ante la duda, no). */
export function purgeableCandidates(input: PurgeableFilterInput): PurgeCandidateLean[] {
  const blocked = new Set(input.blockedWaIds.map((waId) => normalizeTo({ waId })));
  return input.candidates.filter((candidate) => !blocked.has(normalizeTo({ waId: candidate.waId })));
}

/** De dónde llegó: un anuncio (aunque también tenga palabra), una palabra de campaña, o directo. */
function archiveOriginOf(input: ArchiveOriginInput): ProspectArchiveOrigin {
  if (input.hasAdReferral) return "AD";
  return input.touch ? "CAMPAIGN" : "DIRECT";
}

/**
 * El registro anónimo de análisis (spec-34): cuándo llegó y su última actividad, de dónde llegó, hasta dónde llegó en
 * el embudo y en la solicitud, lo que pidió, dónde (nombres, no coordenadas), sus marcas, su negocio (la descripción
 * recortada) y cuándo se borró. Nunca nombre, teléfono, waId, fotos, conversación ni ubicación exacta.
 */
export function toProspectArchiveRecord(input: ProspectArchiveSourceInput): ProspectArchiveRecord {
  const { conversation, prospect, touch } = input;
  return {
    conversationId: conversation._id,
    arrivedAt: conversation.createdAt,
    lastActivityAt: conversation.lastUserInteractionAt,
    origin: archiveOriginOf(input),
    firstCampaignKeyword: touch?.firstKeyword ?? null,
    lastCampaignKeyword: touch?.lastKeyword ?? null,
    ...archiveFunnelPartOf(input),
    ...(prospect ? archiveRequestPartOf({ prospect }) : NO_REQUEST_PART),
    ...(prospect ? archivePlacePartOf({ prospect, names: input.names, zoneName: input.zoneName }) : NO_PLACE_PART),
    ...(prospect ? archiveBusinessPartOf({ prospect }) : NO_BUSINESS_PART),
    purgedAt: input.now
  };
}

/** Sin solicitud: no llegó a ninguna pregunta ni pidió nada. */
const NO_REQUEST_PART: ArchiveRequestPart = {
  prospectStep: null,
  prospectOutcome: null,
  amount: null,
  termWeeks: null,
  weeklyPayment: null,
  flags: []
};

/** Sin solicitud: no dijo dónde. */
const NO_PLACE_PART: ArchivePlacePart = { stateName: null, cityName: null, zoneName: null, coverageKind: null };

/** Sin solicitud: no habló de su negocio. */
const NO_BUSINESS_PART: ArchiveBusinessPart = {
  hasBusiness: null,
  businessAge: null,
  isMainActivity: null,
  openDays: null,
  businessDescription: null
};

/** Hasta dónde llegó en el embudo: su etapa y, si está en Perdido, por qué y desde qué etapa. */
function archiveFunnelPartOf(input: ArchiveLeadInput): ArchiveFunnelPart {
  const { lead } = input;
  if (!lead) return { funnelStage: null, lostReason: null, stageBeforeLost: null };
  return { funnelStage: lead.stage, lostReason: lead.lostReason ?? null, stageBeforeLost: lead.stageBeforeLost ?? null };
}

/** Hasta dónde llegó en la solicitud (la pregunta en que iba y cómo terminó), lo que pidió y sus marcas. */
function archiveRequestPartOf(input: ArchiveProspectInput): ArchiveRequestPart {
  const { prospect } = input;
  return {
    prospectStep: prospect.step,
    prospectOutcome: prospect.outcome,
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    weeklyPayment: prospect.weeklyPayment ?? null,
    flags: prospect.flags
  };
}

/** Dónde: estado y ciudad (del catálogo o lo que escribió), su zona y su tipo de cobertura; nunca coordenadas. */
function archivePlacePartOf(input: ArchivePlaceInput): ArchivePlacePart {
  const { prospect, names } = input;
  return {
    stateName: stateNameOf({ place: prospect, names }),
    cityName: cityNameOf({ place: prospect, names }),
    zoneName: input.zoneName,
    coverageKind: prospect.coverageKind ?? null
  };
}

/** Su negocio: si tiene, antigüedad, si es su actividad principal, qué días abre y la descripción recortada. */
function archiveBusinessPartOf(input: ArchiveProspectInput): ArchiveBusinessPart {
  const { prospect } = input;
  const description = prospect.businessDescription;
  return {
    hasBusiness: prospect.hasBusiness ?? null,
    businessAge: prospect.businessAge ?? null,
    isMainActivity: prospect.isMainActivity ?? null,
    openDays: prospect.openDays ?? null,
    businessDescription: description ? truncateText({ text: description, maxLength: PROSPECT_ARCHIVE_DESCRIPTION_MAX_LENGTH }) : null
  };
}

/** Los archivos de la persona, sin repetir: los de sus mensajes, las fotos del negocio y el comprobante de domicilio. */
export function prospectMediaUrlsOf(input: ProspectMediaUrlsInput): string[] {
  const { prospect } = input;
  const photos = prospect ? prospect.businessPhotos.map((photo) => photo.mediaUrl) : [];
  const addressProof = prospect?.addressProof ? [prospect.addressProof.mediaUrl] : [];
  return [...new Set([...input.messageMediaUrls, ...photos, ...addressProof])];
}

/** Cuántos se borrarán por etapa del embudo (sin tarjeta → `PURGE_NO_FUNNEL_STAGE`), de la etapa con más a la de menos. */
export function tallyPurgeByStage(input: PurgeStageTallyInput): PurgeStageCount[] {
  const counts = new Map<PurgeStage, number>();
  for (const waId of input.waIds) {
    const stage: PurgeStage = input.stageByWaId.get(waId) ?? PURGE_NO_FUNNEL_STAGE;
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }
  return [...counts].map(([stage, count]) => ({ stage, count })).sort((a, b) => b.count - a.count);
}
