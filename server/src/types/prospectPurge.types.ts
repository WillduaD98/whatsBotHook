// Types de la limpieza de prospectos inactivos (spec-34): quién se puede borrar (candidatos, bloqueos y variantes del
// waId), el registro anónimo de análisis, el conteo del aviso del Embudo y las entradas del borrado y del barrido.
// Solo types (§2); los valores viven en shared/prospectPurge.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { ProspectArchiveSchema } from "../models/ProspectArchive.js";
import type { PROSPECT_ARCHIVE_ORIGINS, PURGE_NO_FUNNEL_STAGE } from "../shared/prospectPurge.constants.js";
import type { CampaignTouchKeywordsLean } from "./campaign.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { CoverageCircleLean } from "./coverage.types.js";
import type { CoverageNames } from "./coverageNames.types.js";
import type { FunnelLeadLean, FunnelStage } from "./funnel.types.js";
import type { ProspectLean } from "./prospect.types.js";
import type { WaId } from "./whatsapp.types.js";

/** De dónde llegó la persona: uno de `PROSPECT_ARCHIVE_ORIGINS`. */
export type ProspectArchiveOrigin = (typeof PROSPECT_ARCHIVE_ORIGINS)[number];

/** El registro anónimo de análisis tal como se guarda (derivado del schema). */
export type ProspectArchiveRecord = InferSchemaType<typeof ProspectArchiveSchema>;

/** Lo que la limpieza lee de una conversación candidata: su id, su teléfono y sus fechas. */
export type PurgeCandidateLean = Pick<ConversationLean, "_id" | "waId" | "createdAt" | "lastUserInteractionAt">;

/**
 * Entrada de la búsqueda de candidatas: el corte (sin actividad del cliente ni del equipo desde entonces), la última
 * conversación ya revisada (las tandas avanzan por `_id`) y cuántas traer.
 */
export type PurgeCandidatesQueryInput = {
  cutoff: Date;
  afterId: Types.ObjectId | null;
  limit: number;
};

/** Entrada del filtro de conversación inactiva: el corte (sin actividad desde entonces). */
export type PurgeCutoffInput = {
  cutoff: Date;
};

/** Entrada del filtro de una tanda: el corte y las candidatas de la tanda. */
export type PurgeBatchFilterInput = PurgeCutoffInput & {
  candidates: readonly PurgeCandidateLean[];
};

/** Entrada de la búsqueda de bloqueos: los teléfonos de las candidatas (con sus variantes) y el corte. */
export type PurgeBlockersInput = {
  waIds: readonly WaId[];
  cutoff: Date;
};

/** Entrada de `purgeableCandidates`: las candidatas y los teléfonos que tienen algún bloqueo. */
export type PurgeableFilterInput = {
  candidates: readonly PurgeCandidateLean[];
  blockedWaIds: readonly WaId[];
};

/**
 * Entrada de `toProspectArchiveRecord`: la conversación, su solicitud, su tarjeta del embudo y sus palabras de campaña
 * (cada una `null` si no tiene), si llegó por un anuncio, los nombres de cobertura y de su zona, y ahora.
 */
export type ProspectArchiveSourceInput = {
  conversation: PurgeCandidateLean;
  prospect: ProspectLean | null;
  lead: FunnelLeadLean | null;
  touch: CampaignTouchKeywordsLean | null;
  hasAdReferral: boolean;
  names: CoverageNames;
  zoneName: string | null;
  now: Date;
};

/** Hasta dónde llegó en el embudo, en el registro de análisis. */
export type ArchiveFunnelPart = Pick<ProspectArchiveRecord, "funnelStage" | "lostReason" | "stageBeforeLost">;

/** Hasta dónde llegó en la solicitud y lo que pidió, en el registro de análisis. */
export type ArchiveRequestPart = Pick<
  ProspectArchiveRecord,
  "prospectStep" | "prospectOutcome" | "amount" | "termWeeks" | "weeklyPayment" | "flags"
>;

/** Dónde (nombres, no coordenadas), en el registro de análisis. */
export type ArchivePlacePart = Pick<ProspectArchiveRecord, "stateName" | "cityName" | "zoneName" | "coverageKind">;

/** Su negocio (la descripción recortada), en el registro de análisis. */
export type ArchiveBusinessPart = Pick<
  ProspectArchiveRecord,
  "hasBusiness" | "businessAge" | "isMainActivity" | "openDays" | "businessDescription"
>;

/** Entrada de las partes del registro que salen de la tarjeta del embudo. */
export type ArchiveLeadInput = Pick<ProspectArchiveSourceInput, "lead">;

/** Entrada de las partes del registro que salen de la solicitud. */
export type ArchiveProspectInput = {
  prospect: ProspectLean;
};

/** Entrada de la parte "dónde" del registro: la solicitud, los nombres del catálogo y el de su zona. */
export type ArchivePlaceInput = ArchiveProspectInput & Pick<ProspectArchiveSourceInput, "names" | "zoneName">;

/** Entrada de `archiveOriginOf`: si llegó por un anuncio y su primera palabra de campaña. */
export type ArchiveOriginInput = Pick<ProspectArchiveSourceInput, "hasAdReferral" | "touch">;

/** Entrada de `prospectMediaUrlsOf`: los archivos de sus mensajes y su solicitud (`null` si no tiene). */
export type ProspectMediaUrlsInput = {
  messageMediaUrls: readonly string[];
  prospect: ProspectLean | null;
};

/** Etapa de un conteo del aviso: una del embudo, o `PURGE_NO_FUNNEL_STAGE` para quien no tiene tarjeta. */
export type PurgeStage = FunnelStage | typeof PURGE_NO_FUNNEL_STAGE;

/** Cuántas personas se borrarán en una etapa del embudo (o sin etapa). */
export type PurgeStageCount = {
  stage: PurgeStage;
  count: number;
};

/** Entrada de `tallyPurgeByStage`: la etapa de cada persona que se borrará (sin tarjeta, no está en el mapa). */
export type PurgeStageTallyInput = {
  waIds: readonly WaId[];
  stageByWaId: ReadonlyMap<WaId, FunnelStage>;
};

/** Respuesta del aviso del Embudo: si el borrado está encendido, cuántos se borrarán en 7 días y por etapa. */
export type ProspectPurgePreviewDto = {
  enabled: boolean;
  total: number;
  byStage: PurgeStageCount[];
};

/** Lo que se hace con cada tanda de personas que se pueden borrar (el conteo del aviso o el borrado). */
export type PurgeBatchHandler = (eligible: readonly PurgeCandidateLean[]) => Promise<void>;

/** Entrada del recorrido por tandas: el corte y qué hacer con las que se pueden borrar de cada tanda. */
export type PurgeScanInput = {
  cutoff: Date;
  onBatch: PurgeBatchHandler;
};

/** Entrada del borrado de una persona: la candidata, el corte y ahora. */
export type PurgePersonInput = {
  candidate: PurgeCandidateLean;
  cutoff: Date;
  now: Date;
};

/** Entrada de la escritura del registro de análisis y del borrado de los datos: la persona, el corte y ahora. */
export type PurgePersonDataInput = {
  conversation: PurgeCandidateLean;
  cutoff: Date;
  now: Date;
};

/** Lo que devuelve el reclamo de una conversación: solo su id. */
export type PurgeClaimLean = Pick<PurgeCandidateLean, "_id">;

/** La etapa de la tarjeta del embudo de un teléfono, para el conteo del aviso. */
export type FunnelLeadStageLean = Pick<FunnelLeadLean, "waId" | "stage">;

/** El nombre de la zona (círculo de cobertura) que le tocó, para el registro de análisis. */
export type CoverageCircleNameLean = Pick<CoverageCircleLean, "name">;

/** Entrada de la marca "el equipo le escribió" (spec-34): el teléfono y cuándo. */
export type TeamMessageMarkInput = {
  waId: WaId;
  now: Date;
};
