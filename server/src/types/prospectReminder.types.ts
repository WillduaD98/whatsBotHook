// Types de los recordatorios a prospectos atorados (spec-53): los pasos con recordatorio, cuál de los dos toca, las
// marcas guardadas en Prospect, lo que lee el barrido (candidatos y exclusiones) y las entradas de sus piezas. Solo
// types (§2).
import type { Types } from "mongoose";
import type { PROSPECT_REMINDER_STEPS } from "../shared/prospect.constants.js";
import type { ContactBlockSummaryLean } from "./contactBlock.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { FunnelLeadLean } from "./funnel.types.js";
import type { ProspectLean } from "./prospect.types.js";
import type { BusinessPhoneNumberId, WaId } from "./whatsapp.types.js";

/** Paso del flujo en el que un prospecto atorado recibe recordatorios (de `HAS_BUSINESS` a `ADDRESS_PROOF`). */
export type ProspectReminderStep = (typeof PROSPECT_REMINDER_STEPS)[number];

/** Texto del primer recordatorio por paso: uno por cada paso con recordatorio (exhaustivo). */
export type ProspectReminderTextByStep = Readonly<Record<ProspectReminderStep, string>>;

/** Cuál recordatorio: el primero (a las 3 h) o el último (a las 23 h). */
export type ProspectReminderKind = "FIRST" | "LAST";

/**
 * Marcas de los recordatorios en Prospect: para qué último mensaje (`lastInboundAt`) salió cada uno y cuándo salió el
 * primero de verdad. Una marca de otro último mensaje no cuenta: el cliente volvió a escribir.
 */
export type ProspectReminderMarks = Pick<ProspectLean, "firstReminderFor" | "firstReminderSentAt" | "lastReminderFor">;

/**
 * Lo que el barrido lee de un prospecto candidato. La búsqueda filtra por `PROSPECT_REMINDER_STEPS`, así que su paso
 * siempre es uno con recordatorio.
 */
export type ProspectReminderCandidateLean = Pick<
  ProspectLean,
  "_id" | "waId" | "lastInboundAt" | "lastInboundPhoneNumberId" | "firstReminderFor" | "firstReminderSentAt" | "lastReminderFor"
> & { step: ProspectReminderStep };

/** Lo que se lee del prospecto antes de mover su reloj, para saber si retomó después de un recordatorio. */
export type ProspectInboundPreviousLean = Pick<ProspectLean, "step" | "lastInboundAt" | "firstReminderFor" | "lastReminderFor">;

/** Lo que se lee de la conversación para excluir (modo asesor, atención humana o el panel le escribió). */
export type ReminderConversationLean = Pick<ConversationLean, "waId" | "stage" | "attention" | "lastTeamMessageAt">;

/** Lo que se lee de la persona en el embudo para excluir (solo entra en "Calificando"). */
export type ReminderLeadLean = Pick<FunnelLeadLean, "waId" | "stage">;

/** Lo que se lee en lote para excluir a los candidatos de una pasada. */
export type ReminderExclusions = {
  conversations: ReminderConversationLean[];
  leads: ReminderLeadLean[];
  blocks: Pick<ContactBlockSummaryLean, "waId">[];
};

/** Un recordatorio que toca mandar: a quién, desde qué número, para qué último mensaje, cuál y en qué paso va. */
export type ProspectReminderTarget = {
  prospectId: Types.ObjectId;
  waId: WaId;
  phoneNumberId: BusinessPhoneNumberId;
  anchor: Date;
  kind: ProspectReminderKind;
  step: ProspectReminderStep;
};

/** Entrada de las cuentas de horario: el último mensaje del cliente (el reloj de los dos recordatorios). */
export type ReminderAnchorInput = {
  anchor: Date;
};

/** Entrada de `lastReminderDueAt`: el reloj y cuándo salió de verdad el primero para ese reloj (`null` si no salió). */
export type LastReminderDueInput = ReminderAnchorInput & {
  firstSentAt: Date | null;
};

/** Entrada de `sendReminder`: el recordatorio que toca (a quién, desde qué número, cuál y en qué paso). */
export type ReminderSendInput = {
  target: ProspectReminderTarget;
};

/** Entrada de la revisión de la ventana: el reloj y el momento actual. */
export type ReminderWindowInput = ReminderAnchorInput & {
  now: Date;
};

/** Entrada de `nextReminder`: el reloj, el momento actual y las marcas guardadas. */
export type NextReminderInput = ReminderWindowInput & {
  marks: ProspectReminderMarks;
};

/** Entrada de `reminderText`: cuál recordatorio y en qué paso va el prospecto. */
export type ReminderTextInput = {
  kind: ProspectReminderKind;
  step: ProspectReminderStep;
};

/** Entrada de la elección de una pasada: los candidatos, lo leído para excluir y el momento actual. */
export type ReminderTargetsInput = {
  candidates: ProspectReminderCandidateLean[];
  exclusions: ReminderExclusions;
  now: Date;
};

/** Entrada de la exclusión de un candidato: su reloj y lo leído de su conversación, su embudo y su bloqueo. */
export type ReminderExclusionInput = ReminderAnchorInput & {
  conversation: ReminderConversationLean | undefined;
  lead: ReminderLeadLean | undefined;
  blocked: boolean;
};

/** Entrada de la revisión de conversación humana: el reloj y la conversación del candidato. */
export type ReminderConversationCheckInput = ReminderAnchorInput & {
  conversation: ReminderConversationLean;
};

/** Entrada de `isMarkFor`: una marca guardada y el reloj con que se compara. */
export type ReminderMarkInput = ReminderAnchorInput & {
  mark: Date | null | undefined;
};

/** Lo leído para excluir, por teléfono normalizado (52 + 10 dígitos), para buscar sin recorrer listas. */
export type ReminderExclusionLookups = {
  conversations: Map<WaId, ReminderConversationLean>;
  leads: Map<WaId, ReminderLeadLean>;
  blocked: Set<WaId>;
};

/** Entrada de la preparación de las búsquedas: lo leído en lote. */
export type ReminderLookupsInput = {
  exclusions: ReminderExclusions;
};

/** Entrada de `toReminderTarget`: un candidato y el momento actual. */
export type ReminderCandidateInput = {
  candidate: ProspectReminderCandidateLean;
  now: Date;
};

/** Entrada de la decisión de un candidato: el candidato, el momento actual y lo leído para excluir. */
export type ReminderCandidateTargetInput = ReminderCandidateInput & {
  lookups: ReminderExclusionLookups;
};

/** Entrada de la búsqueda de candidatos y de la lectura de una pasada: el momento actual. */
export type ReminderSweepInput = {
  now: Date;
};

/** Entrada de la lectura en lote de las exclusiones: los teléfonos de los candidatos. */
export type ReminderExclusionsReadInput = {
  waIds: WaId[];
};

/** Entrada del reclamo atómico de un recordatorio: cuál, a quién, para qué reloj, y el momento en que se reclama. */
export type ReminderClaimInput = {
  target: ProspectReminderTarget;
  now: Date;
};

/** Entrada al mover el reloj de un prospecto: su teléfono, el número del negocio al que escribió y cuándo. */
export type ProspectInboundInput = {
  waId: WaId;
  phoneNumberId: BusinessPhoneNumberId | undefined;
  at: Date;
};

/** Entrada de `resumedAfterReminder`: cómo estaba el prospecto antes de este mensaje y cuándo llegó. */
export type ResumedAfterReminderInput = {
  previous: ProspectInboundPreviousLean;
  at: Date;
};
