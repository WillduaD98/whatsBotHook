// Piezas puras de los eventos del Embudo a Meta (spec-17), sin BD ni red: qué cambio de etapa dispara el evento, la
// llave de una vez por persona y evento, el cuerpo exacto que se manda, si un evento ya venció, el siguiente turno con
// backoff, qué hacer con cada respuesta de Meta (con su subcódigo y su texto recortado, spec-29), la explicación en
// español de cada código y el evento para la ficha (spec-17 C1b). Los desenlaces son valores (§9a), no excepciones.
import { metaErrorResponseSchema } from "../schemas/metaErrorResponse.schema.js";
import { metaEventsResponseSchema } from "../schemas/metaEventsResponse.schema.js";
import {
  META_ERROR_DETAIL_MAX_LENGTH,
  META_EVENT_MAX_AGE_MS,
  META_EVENTS_BACKOFF_BASE_MS,
  META_EVENTS_MAX_ATTEMPTS
} from "../shared/limits.constants.js";
import { FUNNEL_SUBMITTED_STAGE } from "../shared/funnel.constants.js";
import {
  META_ACTION_SOURCE,
  META_ERROR_MEANINGS,
  META_HTTP_ERROR_PREFIX,
  META_INVALID_RESPONSE_CODE,
  META_MESSAGING_CHANNEL,
  META_NETWORK_ERROR_CODE,
  META_PERMISSION_CODE_RANGE,
  META_PERMISSION_ERROR_MEANING,
  META_REQUEST_REJECTED_MEANING,
  META_SERVER_FAILURE_MEANING,
  META_UNKNOWN_ERROR_MEANING
} from "../shared/metaEvents.constants.js";
import type { FunnelStageChangeInput } from "../types/funnel.types.js";
import type {
  MetaBackoffInput,
  MetaDedupeKeyInput,
  MetaErrorDetailInput,
  MetaErrorMeaningInput,
  MetaErrorRead,
  MetaEventAgeInput,
  MetaEventBody,
  MetaEventBodyInput,
  MetaEventDto,
  MetaEventDtoInput,
  MetaResponseInput,
  MetaRetryInput,
  MetaSendClassifyInput,
  MetaSendOutcome
} from "../types/metaEvents.types.js";
import { truncateText } from "../utils/normalize.js";
import { isUnsignedInteger } from "../utils/textPatterns.js";

/** Un error nuestro (red, respuesta rara) o un body sin error legible de Meta no trae subcódigo ni texto de Meta. */
const NO_META_ERROR_DETAIL = { errorSubcode: null, errorDetail: null } as const;

/**
 * El cambio es una ENTRADA a "Solicitud completa" que cuenta para Meta (spec-17): viene de otra etapa (o es su primera
 * colocación) y no la hizo la migración, cuyas fechas viejas terminarían vencidas.
 */
export function isLeadSubmittedEntry(input: FunnelStageChangeInput): boolean {
  return input.to === FUNNEL_SUBMITTED_STAGE && input.from !== input.to && input.actor.kind !== "MIGRACION";
}

/**
 * `{leadId}:{eventName}`: única en la bandeja (un registro por persona y evento; si nunca contó en Meta se reactiva el
 * mismo, spec-29) y `event_id` para Meta.
 */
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

/**
 * El texto de Meta de un rechazo (spec-29): "<title>: <msg>"; con solo uno, ese; sin ninguno, `message`; sin nada,
 * `null`. Un texto vacío cuenta como que no vino. Se recorta a `META_ERROR_DETAIL_MAX_LENGTH` (con "…").
 */
function metaErrorDetail(input: MetaErrorDetailInput): string | null {
  const userParts = [input.title, input.userMessage].flatMap((part) => (part?.trim() ? [part.trim()] : []));
  const text = userParts.length > 0 ? userParts.join(": ") : input.message?.trim();
  if (!text) return null;
  return truncateText({ text, maxLength: META_ERROR_DETAIL_MAX_LENGTH });
}

/**
 * El código del error de Meta (`error.code`) o, si no viene, `HTTP_<estado>`; su rastreo; y su subcódigo y su texto
 * (spec-29). El texto va a la ficha, nunca a los logs (§22).
 */
export function readMetaError(input: MetaResponseInput): MetaErrorRead {
  const parsed = metaErrorResponseSchema.safeParse(input.body);
  const error = parsed.success ? parsed.data.error : undefined;
  const httpErrorCode = `${META_HTTP_ERROR_PREFIX}${input.status}`;
  if (!error) return { errorCode: httpErrorCode, fbtraceId: null, ...NO_META_ERROR_DETAIL };
  return {
    errorCode: error.code !== undefined ? String(error.code) : httpErrorCode,
    fbtraceId: error.fbtrace_id ?? null,
    errorSubcode: error.error_subcode ?? null,
    errorDetail: metaErrorDetail({ title: error.error_user_title, userMessage: error.error_user_msg, message: error.message })
  };
}

/** Falla que puede pasar sola (5xx, 429, red): otro turno con backoff, o `FAILED` si ya se agotaron los intentos. */
export function retryOrFail(input: MetaRetryInput): MetaSendOutcome {
  const { attempts, now, ...error } = input;
  if (attempts >= META_EVENTS_MAX_ATTEMPTS) return { status: "FAILED", ...error };
  return { status: "PENDING", ...error, nextAttemptAt: nextBackoffAt({ attempts, now }) };
}

/** 2xx: mandado solo si la respuesta tiene la forma de Meta y dice que recibió el evento; si no, falla ruidosa. */
function classifyAccepted(input: MetaResponseInput): MetaSendOutcome {
  const parsed = metaEventsResponseSchema.safeParse(input.body);
  if (parsed.success && parsed.data.events_received > 0) return { status: "SENT", fbtraceId: parsed.data.fbtrace_id ?? null };
  const trace = metaEventsResponseSchema.pick({ fbtrace_id: true }).safeParse(input.body);
  const fbtraceId = trace.success ? (trace.data.fbtrace_id ?? null) : null;
  return { status: "FAILED", errorCode: META_INVALID_RESPONSE_CODE, fbtraceId, ...NO_META_ERROR_DETAIL };
}

/**
 * Qué hacer con la respuesta (§19): 2xx → mandado; 429, 5xx o red → reintento diferido con backoff hasta
 * `META_EVENTS_MAX_ATTEMPTS`; cualquier otro 4xx (datos que Meta no acepta) → `FAILED` sin reintento.
 */
export function classifyMetaSend(input: MetaSendClassifyInput): MetaSendOutcome {
  const { result, attempts, now } = input;
  if (result.kind === "network") {
    return retryOrFail({ errorCode: META_NETWORK_ERROR_CODE, fbtraceId: null, ...NO_META_ERROR_DETAIL, attempts, now });
  }
  if (result.status >= 200 && result.status < 300) return classifyAccepted(result);
  const error = readMetaError(result);
  if (result.status === 429 || result.status >= 500) return retryOrFail({ ...error, attempts, now });
  return { status: "FAILED", ...error };
}

/** `HTTP_<n>` sin código de Meta: 5xx es falla de Meta (se reintenta); lo demás, petición rechazada. Sin número. */
function httpErrorMeaning(input: MetaErrorMeaningInput): string {
  const status = Number(input.errorCode.slice(META_HTTP_ERROR_PREFIX.length));
  return status >= 500 ? META_SERVER_FAILURE_MEANING : META_REQUEST_REJECTED_MEANING;
}

/** Código numérico de Meta en el rango de permisos (200 a 299). */
function isPermissionCode(input: MetaErrorMeaningInput): boolean {
  if (!isUnsignedInteger({ text: input.errorCode })) return false;
  const code = Number(input.errorCode);
  return code >= META_PERMISSION_CODE_RANGE.min && code <= META_PERMISSION_CODE_RANGE.max;
}

/**
 * Explicación en español del código guardado (spec-17 C1b), para los logs y la ficha: la de la tabla; si no está, la
 * de permisos (200 a 299), la de `HTTP_<n>` (5xx o 4xx) o "sin explicación conocida". Nunca lleva el número: el
 * renglón de la ficha agrega "(código N)" una sola vez y el log manda el código aparte.
 */
export function metaErrorMeaning(input: MetaErrorMeaningInput): string {
  const known = META_ERROR_MEANINGS[input.errorCode];
  if (known) return known;
  if (input.errorCode.startsWith(META_HTTP_ERROR_PREFIX)) return httpErrorMeaning(input);
  if (isPermissionCode(input)) return META_PERMISSION_ERROR_MEANING;
  return META_UNKNOWN_ERROR_MEANING;
}

/**
 * Un evento para la ficha: cuándo es `sentAt` si se mandó (si no, su última actualización), su error explicado y el
 * subcódigo y el texto de Meta si vinieron (spec-29; un evento de antes no los trae → `null`).
 */
export function toMetaEventDto(input: MetaEventDtoInput): MetaEventDto {
  const { event } = input;
  const errorCode = event.lastErrorCode ?? null;
  return {
    eventName: event.eventName,
    status: event.status,
    at: (event.sentAt ?? event.updatedAt).toISOString(),
    attempts: event.attempts,
    maxAttempts: META_EVENTS_MAX_ATTEMPTS,
    errorCode,
    errorMeaning: errorCode ? metaErrorMeaning({ errorCode }) : null,
    errorSubcode: event.lastErrorSubcode ?? null,
    errorDetail: event.lastErrorDetail ?? null
  };
}
