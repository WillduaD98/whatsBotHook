// Bandeja de salida de los eventos a Meta (spec-17): encola `LeadSubmitted` al entrar a "Solicitud completa", reclama
// pendientes de forma atómica para el worker (§12), guarda el desenlace de cada envío y lee los de una persona para su
// ficha (spec-17 C1b). Logs sin PII (§22): nunca el
// `waId`, el `ctwa_clid` ni el cuerpo.
import { env } from "../config/env.js";
import { toDedupeKey } from "../mappers/metaEvents.mapper.js";
import { AdReferral } from "../models/AdReferral.js";
import { MetaConversionEvent } from "../models/MetaConversionEvent.js";
import { META_EVENTS_CLAIM_LEASE_MS } from "../shared/limits.constants.js";
import { META_EVENT_PENDING_STATUS, META_LEAD_SUBMITTED_EVENT } from "../shared/metaEvents.constants.js";
import type {
  AdReferralClidLean,
  LeadMetaEventsInput,
  LeadSubmittedEnqueueInput,
  MetaConversionEventLean,
  MetaEventClaimInput,
  MetaEventOutcomeInput,
  MetaEventSummaryLean
} from "../types/metaEvents.types.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("meta-events");

/** Encola el evento si la persona llegó por un anuncio (tiene `AdReferral`); sin clic, no hay evento (spec-17). */
async function enqueueLeadSubmitted(input: LeadSubmittedEnqueueInput): Promise<void> {
  const referral = await AdReferral.findOne({ waId: input.waId }, { lastCtwaClid: 1, _id: 0 }).lean<AdReferralClidLean>();
  if (!referral) return;
  await MetaConversionEvent.create({
    waId: input.waId,
    leadId: input.leadId,
    eventName: META_LEAD_SUBMITTED_EVENT,
    dedupeKey: toDedupeKey({ leadId: input.leadId, eventName: META_LEAD_SUBMITTED_EVENT }),
    eventTime: input.at,
    ctwaClid: referral.lastCtwaClid,
    nextAttemptAt: new Date()
  });
}

/**
 * Encola `LeadSubmitted` sin romper nunca el movimiento del embudo: con la función apagada no hace nada; un duplicado
 * (ya se encoló para esa persona, de por vida) se ignora en silencio; cualquier otra falla se loguea sin PII y se sigue.
 */
export async function enqueueLeadSubmittedSafely(input: LeadSubmittedEnqueueInput): Promise<void> {
  if (!env.metaEvents) return;
  try {
    await enqueueLeadSubmitted(input);
  } catch (error: unknown) {
    if (isDuplicateKeyError({ error })) return;
    log.warn("No se encoló el evento a Meta; se sigue", { eventName: META_LEAD_SUBMITTED_EVENT, error: toSafeErrorFields(error) });
  }
}

/**
 * Reclama el pendiente más atrasado cuyo turno ya llegó, en una sola operación atómica (§12): suma el intento y lo
 * aparta `META_EVENTS_CLAIM_LEASE_MS` para que otra instancia no lo tome; si el proceso muere, vuelve a estar
 * disponible al vencer el plazo. `null` si no hay nada por mandar.
 */
export async function claimNextMetaEvent(input: MetaEventClaimInput): Promise<MetaConversionEventLean | null> {
  const { now } = input;
  return MetaConversionEvent.findOneAndUpdate(
    { status: META_EVENT_PENDING_STATUS, nextAttemptAt: { $lte: now } },
    { $set: { nextAttemptAt: new Date(now.getTime() + META_EVENTS_CLAIM_LEASE_MS) }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, new: true }
  ).lean<MetaConversionEventLean>();
}

/**
 * Guarda el desenlace del envío: el estado; el rastreo de Meta si vino; en un error, su código; en un reintento, su
 * siguiente turno; y si se mandó, cuándo (`sentAt`) y sin error (se limpia el de un intento anterior).
 */
export async function saveMetaEventOutcome(input: MetaEventOutcomeInput): Promise<void> {
  const { outcome } = input;
  const trace = outcome.status !== "EXPIRED" && outcome.fbtraceId ? { lastFbtraceId: outcome.fbtraceId } : {};
  const error = outcome.status === "FAILED" || outcome.status === META_EVENT_PENDING_STATUS ? { lastErrorCode: outcome.errorCode } : {};
  const retry = outcome.status === META_EVENT_PENDING_STATUS ? { nextAttemptAt: outcome.nextAttemptAt } : {};
  const sent = outcome.status === "SENT" ? { sentAt: input.at, lastErrorCode: null } : {};
  await MetaConversionEvent.updateOne({ _id: input.id }, { $set: { status: outcome.status, ...trace, ...error, ...retry, ...sent } });
}

/** Los eventos a Meta de la persona del embudo para su ficha (spec-17 C1b), del más viejo al más nuevo; una consulta. */
export async function readLeadMetaEvents(input: LeadMetaEventsInput): Promise<MetaEventSummaryLean[]> {
  return MetaConversionEvent.find(
    { leadId: input.leadId },
    { eventName: 1, status: 1, attempts: 1, lastErrorCode: 1, sentAt: 1, updatedAt: 1, _id: 0 }
  )
    .sort({ createdAt: 1 })
    .lean<MetaEventSummaryLean[]>();
}
