// Acceso a datos de los recordatorios a prospectos atorados (spec-53): mover el reloj del prospecto con cada mensaje
// entrante (y contar en el log si retomó después de un recordatorio), buscar a los candidatos de una pasada, leer en
// lote lo que los excluye y reclamar un recordatorio de forma atómica, condicionado al mismo reloj con que se calculó.
import type { QueryFilter } from "mongoose";
import { resumedAfterReminder } from "../mappers/prospectReminder.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { Prospect } from "../models/Prospect.js";
import { REMINDER_FIRST_AFTER_MS, REMINDER_WINDOW_MARGIN_MS, WHATSAPP_FREE_TEXT_WINDOW_MS } from "../shared/limits.constants.js";
import { PROSPECT_IN_PROGRESS, PROSPECT_REMINDER_STEPS } from "../shared/prospect.constants.js";
import type { ProspectLean } from "../types/prospect.types.js";
import type {
  ProspectInboundInput,
  ProspectInboundPreviousLean,
  ProspectReminderCandidateLean,
  ReminderClaimInput,
  ReminderConversationLean,
  ReminderExclusions,
  ReminderExclusionsReadInput,
  ReminderLeadLean,
  ReminderSweepInput
} from "../types/prospectReminder.types.js";
import { momentBefore } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { waIdListVariants } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { readActiveBlocks } from "./contactBlock.service.js";

const log = createLogger("prospect-reminder");

/** Evento de medición (spec-53): un cliente retomó después de un recordatorio. Campos fijos: `reminder` y `step`. */
const RESUMED_EVENT = "prospect_reminder_resumed";

/** Lo que el barrido lee de cada candidato. */
const CANDIDATE_PROJECTION = {
  waId: 1,
  step: 1,
  lastInboundAt: 1,
  lastInboundPhoneNumberId: 1,
  firstReminderFor: 1,
  firstReminderSentAt: 1,
  lastReminderFor: 1
} as const;

/** Lo que se lee del prospecto antes de mover su reloj. */
const INBOUND_PREVIOUS_PROJECTION = { step: 1, lastInboundAt: 1, firstReminderFor: 1, lastReminderFor: 1 } as const;

/**
 * Mueve el reloj del prospecto con un mensaje entrante (solo entrantes: el bot y el panel no lo tocan) y guarda a qué
 * número del negocio escribió. Solo avanza: si el reloj guardado ya es igual o más nuevo (un reintento del worker o un
 * mensaje que llegó fuera de orden), no cambia nada ni cuenta otra vez. Si para su mensaje anterior ya había salido un
 * recordatorio y escribió dentro de las 24 h, lo cuenta en el log (sin datos personales). `true` si movió el reloj;
 * `false` si no hay prospecto, si no avanzó o si falló (solo se loguea: un recordatorio nunca tumba la atención).
 */
export async function recordProspectInboundSafely(input: ProspectInboundInput): Promise<boolean> {
  try {
    const previous = await Prospect.findOneAndUpdate(
      { waId: input.waId, $or: [{ lastInboundAt: null }, { lastInboundAt: { $lt: input.at } }] },
      { $set: { lastInboundAt: input.at, lastInboundPhoneNumberId: input.phoneNumberId ?? null } },
      { returnDocument: "before", projection: INBOUND_PREVIOUS_PROJECTION }
    ).lean<ProspectInboundPreviousLean>();
    if (!previous) return false;
    const reminder = resumedAfterReminder({ previous, at: input.at });
    if (reminder) log.info(RESUMED_EVENT, { reminder, step: previous.step });
    return true;
  } catch (error: unknown) {
    log.warn("No se movió el reloj de recordatorios del prospecto", { error: toSafeErrorFields(error) });
    return false;
  }
}

/**
 * Candidatos de una pasada: en curso, en un paso con recordatorio, con el número del negocio guardado y cuyo último
 * mensaje fue hace al menos 3 h pero todavía dentro de `24 h − margen` (pasado eso ya no sale nada). Usa el índice
 * `{ step, lastInboundAt }`. Cuál le toca lo decide el mapper.
 */
export async function findReminderCandidates(input: ReminderSweepInput): Promise<ProspectReminderCandidateLean[]> {
  const { now } = input;
  const windowStart = momentBefore({ now, ms: WHATSAPP_FREE_TEXT_WINDOW_MS - REMINDER_WINDOW_MARGIN_MS });
  return Prospect.find(
    {
      step: { $in: [...PROSPECT_REMINDER_STEPS] },
      outcome: PROSPECT_IN_PROGRESS,
      lastInboundAt: { $gt: windowStart, $lte: momentBefore({ now, ms: REMINDER_FIRST_AFTER_MS }) },
      lastInboundPhoneNumberId: { $type: "string" }
    },
    CANDIDATE_PROJECTION
  ).lean<ProspectReminderCandidateLean[]>();
}

/**
 * Lo que excluye a los candidatos, en lote (una consulta por colección, no una por candidato): su conversación, su
 * etapa del embudo y sus bloqueos activos, con las dos formas del teléfono (52 y 521).
 */
export async function readReminderExclusions(input: ReminderExclusionsReadInput): Promise<ReminderExclusions> {
  if (input.waIds.length === 0) return { conversations: [], leads: [], blocks: [] };
  const waIds = waIdListVariants({ waIds: input.waIds });
  const [conversations, leads, blocks] = await Promise.all([
    Conversation.find({ waId: { $in: waIds } }, { waId: 1, stage: 1, attention: 1, lastTeamMessageAt: 1 }).lean<
      ReminderConversationLean[]
    >(),
    FunnelLead.find({ waId: { $in: waIds } }, { waId: 1, stage: 1 }).lean<ReminderLeadLean[]>(),
    readActiveBlocks({ waIds: input.waIds })
  ]);
  return { conversations, leads, blocks };
}

/**
 * Reclama un recordatorio en una sola escritura condicional (§12): solo si el reloj sigue siendo el mismo con que se
 * calculó (si el cliente escribió en medio, no pasa), sigue en curso en un paso con recordatorio y ese recordatorio no
 * ha salido. El primero no se reclama si ya salió el último. Se reclama antes de mandar y nunca se reintenta. `true`
 * si este reclamo ganó.
 */
export async function claimProspectReminder(input: ReminderClaimInput): Promise<boolean> {
  const { target, now } = input;
  const { anchor } = target;
  const filter: QueryFilter<ProspectLean> = {
    _id: target.prospectId,
    lastInboundAt: anchor,
    step: { $in: [...PROSPECT_REMINDER_STEPS] },
    outcome: PROSPECT_IN_PROGRESS,
    lastReminderFor: { $ne: anchor }
  };
  const result =
    target.kind === "FIRST"
      ? await Prospect.updateOne(
          { ...filter, firstReminderFor: { $ne: anchor } },
          { $set: { firstReminderFor: anchor, firstReminderSentAt: now } }
        )
      : await Prospect.updateOne(filter, { $set: { lastReminderFor: anchor } });
  return result.modifiedCount === 1;
}
