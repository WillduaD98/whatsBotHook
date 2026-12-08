// Piezas puras de los eventos del Embudo a Meta (spec-17), sin BD ni red: qué cambio de etapa dispara el evento, la
// llave de una vez por persona y evento, el cuerpo exacto que se manda, si un evento ya venció, el siguiente turno con
// backoff y qué hacer con cada respuesta de Meta. Los desenlaces son valores (§9a), no excepciones.
import { metaErrorResponseSchema } from "../schemas/metaErrorResponse.schema.js";
import { metaEventsResponseSchema } from "../schemas/metaEventsResponse.schema.js";
import {
  META_EVENT_MAX_AGE_MS,
  META_EVENTS_BACKOFF_BASE_MS,
  META_EVENTS_MAX_ATTEMPTS
} from "../shared/limits.constants.js";
import { FUNNEL_SUBMITTED_STAGE } from "../shared/funnel.constants.js";
import { META_ACTION_SOURCE, META_MESSAGING_CHANNEL } from "../shared/metaEvents.constants.js";
import type { FunnelStageChangeInput } from "../types/funnel.types.js";
import type {
  MetaBackoffInput,
  MetaDedupeKeyInput,
  MetaErrorCodeInput,
  MetaEventAgeInput,
  MetaEventBody,
  MetaEventBodyInput,
  MetaRetryInput,
  MetaSendClassifyInput,
  MetaSendOutcome
} from "../types/metaEvents.types.js";

/** Código guardado cuando Meta contesta 2xx con una forma que no se reconoce (o sin recibir el evento). */
const INVALID_RESPONSE_CODE = "INVALID_RESPONSE";

/** Código guardado cuando la petición no llegó a responder (red caída o timeout). */
const NETWORK_ERROR_CODE = "NETWORK";

/**
 * El cambio es una ENTRADA a "Solicitud completa" que cuenta para Meta (spec-17): viene de otra etapa (o es su primera
 * colocación) y no la hizo la migración, cuyas fechas viejas terminarían vencidas.
 */
export function isLeadSubmittedEntry(input: FunnelStageChangeInput): boolean {
  return input.to === FUNNEL_SUBMITTED_STAGE && input.from !== input.to && input.actor.kind !== "MIGRACION";
}

/** `{leadId}:{eventName}`: única en la bandeja (una vez por persona y evento, de por vida) y `event_id` para Meta. */
export function toDedupeKey(input: MetaDedupeKeyInput): string {
  return `${input.leadId.toString()}:${input.eventName}`;
}

/** Meta rechaza un `event_time` de más de 7 días: el evento ya no se manda. */
export function isExpiredMetaEvent(input: MetaEventAgeInput): boolean {
  return input.now.getTime() - input.eventTime.getTime() > META_EVENT_MAX_AGE_MS;
}

/** Siguiente turno con backoff exponencial: 1 min tras el primer intento, luego 2, 4, 8… */
export function nextBackoffAt(input: MetaBackoffInput): Date {
  const waitMs = META_EVENTS_BACKOFF_BASE_MS * 2 ** Math.max(input.attempts - 1, 0);
  return new Date(input.now.getTime() + waitMs);
}

/**
 * El cuerpo exacto de `POST /{dataset}/events` (spec-17, punto 7): un evento, con el `ctwa_clid` del anuncio y la
 * cuenta de WhatsApp Business. Sin teléfono, nombre ni `custom_data`.
 */
export function buildMetaEventBody(input: MetaEventBodyInput): MetaEventBody {
  const { event } = input;
  return {
    data: [
      {
        event_name: event.eventName,
        event_time: Math.floor(event.eventTime.getTime() / 1000),
        event_id: event.dedupeKey,
        action_source: META_ACTION_SOURCE,
        messaging_channel: META_MESSAGING_CHANNEL,
        user_data: { whatsapp_business_account_id: input.wabaId, ctwa_clid: event.ctwaClid }
      }
    ]
  };
}

/** El código del error de Meta (`error.code`) o, si no viene, `HTTP_<estado>`. Nunca el mensaje crudo. */
export function metaErrorCodeOf(input: MetaErrorCodeInput): string {
  const parsed = metaErrorResponseSchema.safeParse(input.body);
  const code = parsed.success ? parsed.data.error?.code : undefined;
  return code !== undefined ? String(code) : `HTTP_${input.status}`;
}

/** Falla que puede pasar sola (5xx, 429, red): otro turno con backoff, o `FAILED` si ya se agotaron los intentos. */
export function retryOrFail(input: MetaRetryInput): MetaSendOutcome {
  if (input.attempts >= META_EVENTS_MAX_ATTEMPTS) return { status: "FAILED", errorCode: input.errorCode };
  return { status: "PENDING", errorCode: input.errorCode, nextAttemptAt: nextBackoffAt(input) };
}

/** 2xx: mandado solo si la respuesta tiene la forma de Meta y dice que recibió el evento; si no, falla ruidosa. */
function classifyAccepted(input: MetaErrorCodeInput): MetaSendOutcome {
  const parsed = metaEventsResponseSchema.safeParse(input.body);
  return parsed.success && parsed.data.events_received > 0 ? { status: "SENT" } : { status: "FAILED", errorCode: INVALID_RESPONSE_CODE };
}

/**
 * Qué hacer con la respuesta (§19): 2xx → mandado; 429, 5xx o red → reintento diferido con backoff hasta
 * `META_EVENTS_MAX_ATTEMPTS`; cualquier otro 4xx (datos que Meta no acepta) → `FAILED` sin reintento.
 */
export function classifyMetaSend(input: MetaSendClassifyInput): MetaSendOutcome {
  const { result, attempts, now } = input;
  if (result.kind === "network") return retryOrFail({ errorCode: NETWORK_ERROR_CODE, attempts, now });
  if (result.status >= 200 && result.status < 300) return classifyAccepted(result);
  const errorCode = metaErrorCodeOf(result);
  if (result.status === 429 || result.status >= 500) return retryOrFail({ errorCode, attempts, now });
  return { status: "FAILED", errorCode };
}
