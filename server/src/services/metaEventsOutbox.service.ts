// Bandeja de salida de los eventos a Meta (spec-17): encola `LeadSubmitted` al entrar a "Solicitud completa" (o
// reactiva el mismo registro si nunca contó en Meta, spec-29; nunca a un contacto bloqueado, spec-35), cancela los
// pendientes al bloquear, reclama pendientes de forma atómica para el worker (§12), guarda el desenlace de cada envío
// y lee los de una persona para su ficha (spec-17 C1b). Logs sin PII (§22):
// nunca el `waId`, el `ctwa_clid`, el cuerpo ni el texto de Meta.
import { env } from "../config/env.js";
import { toDedupeKey } from "../mappers/metaEvents.mapper.js";
import { AdReferral } from "../models/AdReferral.js";
import { MetaConversionEvent } from "../models/MetaConversionEvent.js";
import { META_EVENTS_CLAIM_LEASE_MS } from "../shared/limits.constants.js";
import {
  META_EVENT_CANCELLED_STATUS,
  META_EVENT_NEVER_COUNTED_STATUSES,
  META_EVENT_PENDING_STATUS,
  META_LEAD_SUBMITTED_EVENT
} from "../shared/metaEvents.constants.js";
import type {
  AdReferralClidLean,
  LeadMetaEventsInput,
  LeadSubmittedEnqueueInput,
  MetaConversionEventLean,
  MetaEventClaimInput,
  MetaEventFreshFields,
  MetaEventOutcomeInput,
  MetaEventReactivateInput,
  MetaEventsCancelInput,
  MetaEventSummaryLean
} from "../types/metaEvents.types.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { waIdVariants } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { isContactBlocked } from "./contactBlock.service.js";

const log = createLogger("meta-events");

/** Un evento sin error de Meta: al mandarse bien y al reactivarse se limpian el código, el subcódigo y el texto. */
const CLEARED_META_ERROR = { lastErrorCode: null, lastErrorSubcode: null, lastErrorDetail: null } as const;

/**
 * Reactiva el evento de la persona si nunca contó en Meta (`FAILED` o `EXPIRED`, spec-29), en una sola operación
 * atómica (§12): vuelve a `PENDING` con la nueva entrada, sin intentos ni error. Si está `SENT` o `PENDING` (aunque el
 * worker lo esté mandando), el filtro no coincide y no se toca; dos entradas a la vez reactivan una sola vez.
 */
async function reactivateNeverCountedEvent(input: MetaEventReactivateInput): Promise<void> {
  const { dedupeKey, fresh } = input;
  const result = await MetaConversionEvent.updateOne(
    { dedupeKey, status: { $in: [...META_EVENT_NEVER_COUNTED_STATUSES] } },
    { $set: { status: META_EVENT_PENDING_STATUS, attempts: 0, ...fresh, lastFbtraceId: null, sentAt: null, ...CLEARED_META_ERROR } }
  );
  if (result.modifiedCount !== 1) return;
  log.info("Evento a Meta reactivado", { eventName: META_LEAD_SUBMITTED_EVENT, leadId: input.leadId?.toString() ?? null, dedupeKey });
}

/**
 * Encola el evento si la persona llegó por un anuncio (tiene `AdReferral`); sin clic, no hay evento (spec-17). Si ya
 * tiene uno (llave duplicada), se intenta reactivar: solo pasa si nunca contó en Meta (spec-29). A un contacto
 * bloqueado no se le encola ni se le reactiva nada (spec-35).
 */
async function enqueueLeadSubmitted(input: LeadSubmittedEnqueueInput): Promise<void> {
  if (await isContactBlocked({ waId: input.waId })) return;
  const referral = await AdReferral.findOne({ waId: input.waId }, { lastCtwaClid: 1, _id: 0 }).lean<AdReferralClidLean>();
  if (!referral) return;
  const fresh: MetaEventFreshFields = { eventTime: input.at, ctwaClid: referral.lastCtwaClid, nextAttemptAt: new Date() };
  const dedupeKey = toDedupeKey({ leadId: input.leadId, eventName: META_LEAD_SUBMITTED_EVENT });
  try {
    await MetaConversionEvent.create({ waId: input.waId, leadId: input.leadId, eventName: META_LEAD_SUBMITTED_EVENT, dedupeKey, ...fresh });
  } catch (error: unknown) {
    if (!isDuplicateKeyError({ error })) throw error;
    await reactivateNeverCountedEvent({ dedupeKey, leadId: input.leadId, fresh });
  }
}

/**
 * Encola (o reactiva) `LeadSubmitted` sin romper nunca el movimiento del embudo: con la función apagada no hace nada;
 * un evento que Meta ya contó o que sigue pendiente no se toca; cualquier falla se loguea sin PII y se sigue.
 */
export async function enqueueLeadSubmittedSafely(input: LeadSubmittedEnqueueInput): Promise<void> {
  if (!env.metaEvents) return;
  try {
    await enqueueLeadSubmitted(input);
  } catch (error: unknown) {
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
    { sort: { nextAttemptAt: 1 }, returnDocument: "after" }
  ).lean<MetaConversionEventLean>();
}

/**
 * Guarda el desenlace del envío: el estado; el rastreo de Meta si vino; en un error, su código, su subcódigo y su texto
 * (spec-29); en un reintento, su siguiente turno; y si se mandó, cuándo (`sentAt`) y sin error (se limpia el de un
 * intento anterior).
 */
export async function saveMetaEventOutcome(input: MetaEventOutcomeInput): Promise<void> {
  const { outcome } = input;
  const trace = "fbtraceId" in outcome && outcome.fbtraceId ? { lastFbtraceId: outcome.fbtraceId } : {};
  const error =
    outcome.status === "FAILED" || outcome.status === META_EVENT_PENDING_STATUS
      ? { lastErrorCode: outcome.errorCode, lastErrorSubcode: outcome.errorSubcode, lastErrorDetail: outcome.errorDetail }
      : {};
  const retry = outcome.status === META_EVENT_PENDING_STATUS ? { nextAttemptAt: outcome.nextAttemptAt } : {};
  const sent = outcome.status === "SENT" ? { sentAt: input.at, ...CLEARED_META_ERROR } : {};
  await MetaConversionEvent.updateOne({ _id: input.id }, { $set: { status: outcome.status, ...trace, ...error, ...retry, ...sent } });
}

/**
 * Cancela los eventos pendientes de un contacto que se bloqueó (spec-35), en una sola escritura: pasan a `CANCELLED` y
 * nunca se reactivan. Uno ya enviado no se toca (Meta no tiene forma documentada de borrarlo). Se loguea cuántos, sin
 * el teléfono.
 */
export async function cancelPendingMetaEvents(input: MetaEventsCancelInput): Promise<void> {
  const result = await MetaConversionEvent.updateMany(
    { waId: { $in: waIdVariants({ waId: input.waId }) }, status: META_EVENT_PENDING_STATUS },
    { $set: { status: META_EVENT_CANCELLED_STATUS } }
  );
  if (result.modifiedCount > 0) log.info("Eventos a Meta cancelados por bloqueo", { cancelled: result.modifiedCount });
}

/** Los eventos a Meta de la persona del embudo para su ficha (spec-17 C1b), del más viejo al más nuevo; una consulta. */
export async function readLeadMetaEvents(input: LeadMetaEventsInput): Promise<MetaEventSummaryLean[]> {
  return MetaConversionEvent.find(
    { leadId: input.leadId },
    { eventName: 1, status: 1, attempts: 1, lastErrorCode: 1, lastErrorSubcode: 1, lastErrorDetail: 1, sentAt: 1, updatedAt: 1, _id: 0 }
  )
    .sort({ createdAt: 1 })
    .lean<MetaEventSummaryLean[]>();
}
