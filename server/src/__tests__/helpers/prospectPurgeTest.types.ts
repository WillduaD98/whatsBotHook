// Types de los tests de la limpieza de prospectos inactivos (spec-34): los documentos de la BD falsa
// (helpers/prospectPurgeDb.ts), los filtros de Mongo que interpreta (solo las formas que usan los services) y las
// entradas de sus helpers. Solo types.
import type { Types } from 'mongoose';
import type { FunnelLeadLean } from '../../types/funnel.types.js';
import type { ProspectLean } from '../../types/prospect.types.js';
import type { ProspectArchiveRecord } from '../../types/prospectPurge.types.js';

/** Una conversación guardada, con lo que lee la limpieza (lo demás no lo usa). */
export type PurgeConversationDoc = {
  _id: Types.ObjectId;
  waId: string;
  createdAt: Date;
  lastUserInteractionAt: Date;
  lastTeamMessageAt: Date | null;
  attention: { status: string } | null;
  clienteVerificado: boolean;
  purgeClaimedUntil: Date | null;
};

/** Un documento que solo importa por su teléfono (perfil, crédito, comprobante, cita, anuncio, historial de etapas). */
export type PurgeWaIdDoc = {
  waId: string;
};

/** Un mensaje guardado: dirección, archivo, plantilla (si la tiene) y cuándo. */
export type PurgeMessageDoc = {
  waId: string;
  direction: 'incoming' | 'outgoing';
  mediaUrl: string | null;
  metadata: { template?: string } | null;
  createdAt: Date;
};

/** Un evento a Meta guardado: teléfono y estado. */
export type PurgeMetaEventDoc = {
  waId: string;
  status: string;
};

/** Las palabras de campaña de un teléfono. */
export type PurgeTouchDoc = {
  waId: string;
  firstKeyword: string;
  lastKeyword: string;
};

/** Un nombre del catálogo de cobertura (estado, ciudad o zona). */
export type PurgeNamedDoc = {
  _id: Types.ObjectId;
  name: string;
};

/** Toda la BD falsa de la limpieza, una lista por colección. */
export type PurgeCollections = {
  conversations: PurgeConversationDoc[];
  clienteCreditos: PurgeWaIdDoc[];
  credits: PurgeWaIdDoc[];
  paymentProofs: PurgeWaIdDoc[];
  renewals: PurgeWaIdDoc[];
  adReferrals: PurgeWaIdDoc[];
  stageChanges: PurgeWaIdDoc[];
  prospects: ProspectLean[];
  leads: FunnelLeadLean[];
  messages: PurgeMessageDoc[];
  metaEvents: PurgeMetaEventDoc[];
  touches: PurgeTouchDoc[];
  visitChanges: PurgeWaIdDoc[];
  verificationAttempts: PurgeWaIdDoc[];
  circles: PurgeNamedDoc[];
  states: PurgeNamedDoc[];
  cities: PurgeNamedDoc[];
  archives: ProspectArchiveRecord[];
};

/** Filtro por varios teléfonos (`{ waId: { $in } }`), con lo que cada búsqueda le agrega. */
export type PurgeWaIdFilter = {
  waId: { $in: string[] };
  outcome?: { $in: string[] };
  status?: string | { $ne: string };
  $or?: PurgeLeadStageClause[];
  direction?: string;
  createdAt?: { $gt: Date };
  'metadata.template'?: { $exists: boolean; $ne: null };
  mediaUrl?: { $type: string };
};

/** Una cláusula del `$or` de la etapa protegida: la etapa, o Perdido con la etapa de antes. */
export type PurgeLeadStageClause = {
  stage: string | { $in: string[] };
  stageBeforeLost?: { $in: string[] };
};

/** Filtro de conversación inactiva (más el `_id` de la tanda o del reclamo). */
export type PurgeConversationFilter = {
  _id?: Types.ObjectId | { $gt: Types.ObjectId };
  lastUserInteractionAt: { $lte: Date };
  $or?: { lastTeamMessageAt: null | { $lte: Date } }[];
  attention?: null;
  clienteVerificado?: { $ne: boolean };
  $and?: { $or: { purgeClaimedUntil: null | { $lte: Date } }[] }[];
};

/** Entrada de `matchesInactive`: la conversación y el filtro. */
export type MatchesConversationInput = {
  doc: PurgeConversationDoc;
  filter: PurgeConversationFilter;
};

/** Una fila de una colección por teléfono, con los campos por los que las búsquedas pueden filtrar. */
export type PurgeWaIdRow = PurgeWaIdDoc &
  Partial<Omit<PurgeMessageDoc, 'waId'> & Pick<PurgeMetaEventDoc, 'status'> & Pick<FunnelLeadLean, 'stage' | 'stageBeforeLost'> & Pick<ProspectLean, 'outcome'>>;

/** Las colecciones que se buscan y se borran por teléfono. */
export type PurgeWaIdKey = Exclude<keyof PurgeCollections, 'conversations' | 'circles' | 'states' | 'cities' | 'archives'>;

/** Entrada de `matchesWaIdFilter`: el documento (con sus campos) y el filtro. */
export type MatchesWaIdInput = {
  doc: PurgeWaIdRow;
  filter: PurgeWaIdFilter;
};

/** Entrada de `givenConversation`: el teléfono, su última actividad y lo que el caso cambie. */
export type GivenConversationInput = Partial<PurgeConversationDoc> & {
  waId: string;
  lastUserInteractionAt: Date;
};

/** Entrada de `givenMessage`: el teléfono, su dirección y lo que el caso cambie. */
export type GivenMessageInput = Partial<PurgeMessageDoc> & Pick<PurgeMessageDoc, 'waId' | 'direction'>;

/** Entrada de las lecturas por teléfono de la BD falsa. */
export type PurgeWaIdLookupInput = {
  waId: string;
};

/** Entrada de `runAt` / `previewAt`: el "ahora" del caso en ISO. */
export type PurgeNowInput = {
  now: string;
};

/** Entrada de `patchConversation`: lo que cambia en la conversación de la persona. */
export type PatchConversationInput = {
  patch: Partial<PurgeConversationDoc>;
};

/** Entrada de `setOutcome`: el desenlace de su solicitud. */
export type SetOutcomeInput = Pick<ProspectLean, 'outcome'>;

/** Un caso de exclusión: qué se siembra para la persona y con qué texto se nombra. */
export type PurgeExclusionCase = {
  label: string;
  seed: () => void;
};
