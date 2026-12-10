// Types de los eventos del Embudo a Meta (spec-17): la bandeja de salida, el cuerpo que se manda, la respuesta de la
// petición, el desenlace de cada envío, la reactivación de uno que nunca contó (spec-29) y las entradas de su mapper y
// sus services. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { MetaConversionEventSchema } from "../models/MetaConversionEvent.js";
import type { META_EVENT_STATUSES } from "../shared/metaEvents.constants.js";
import type { MetaEventsConfig } from "./env.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Estado de un evento en la bandeja de salida. */
export type MetaEventStatus = (typeof META_EVENT_STATUSES)[number];

/** Evento tal como sale de BD con `.lean()`. */
export type MetaConversionEventLean = InferSchemaType<typeof MetaConversionEventSchema> & { _id: Types.ObjectId };

/** Entrada del encolado de `LeadSubmitted`: la persona del embudo, su teléfono y el momento en que entró a la etapa. */
export type LeadSubmittedEnqueueInput = {
  leadId: Types.ObjectId;
  waId: WaId;
  at: Date;
};

/**
 * Lo que cambia en cada entrada a la etapa (spec-29): el momento de la entrada, el último clic del anuncio y el turno
 * (ahora). Lo usan el registro nuevo y la reactivación de uno que nunca contó en Meta.
 */
export type MetaEventFreshFields = Pick<MetaConversionEventLean, "eventTime" | "ctwaClid" | "nextAttemptAt">;

/**
 * Entrada de la reactivación (spec-29): la llave del evento existente, la persona del embudo (solo para el log) y lo
 * fresco de la nueva entrada.
 */
export type MetaEventReactivateInput = Pick<MetaConversionEventLean, "dedupeKey" | "leadId"> & {
  fresh: MetaEventFreshFields;
};

/** El clic del anuncio leído para el evento: solo el último `ctwa_clid` (proyección mínima). */
export type AdReferralClidLean = {
  lastCtwaClid: string;
};

/** Entrada de `toDedupeKey`: la persona del embudo y el evento. */
export type MetaDedupeKeyInput = {
  leadId: Types.ObjectId;
  eventName: string;
};

/** Entrada de `isExpiredMetaEvent`: el momento del evento y el de ahora. */
export type MetaEventAgeInput = {
  eventTime: Date;
  now: Date;
};

/** Entrada de `nextBackoffAt`: los intentos ya hechos (contando el actual) y el momento de ahora. */
export type MetaBackoffInput = {
  attempts: number;
  now: Date;
};

/** Lo del evento guardado que va en el cuerpo. */
export type MetaEventBodySource = Pick<MetaConversionEventLean, "eventName" | "eventTime" | "dedupeKey" | "ctwaClid">;

/** Entrada de `buildMetaEventBody`: el evento guardado y la cuenta de WhatsApp Business que lo origina. */
export type MetaEventBodyInput = {
  event: MetaEventBodySource;
  wabaId: string;
};

/** Un evento como lo pide la API de conversiones de Meta para el canal de WhatsApp (sin datos personales). */
export type MetaEventPayload = {
  event_name: string;
  event_time: number;
  event_id: string;
  action_source: string;
  messaging_channel: string;
  user_data: { whatsapp_business_account_id: string; ctwa_clid: string };
};

/** Cuerpo de `POST /{dataset}/events`: un solo evento por petición. */
export type MetaEventBody = {
  data: [MetaEventPayload];
};

/** Entrada de `postMetaEvent`: el cuerpo, la configuración (token y dataset) y la versión de Graph. */
export type MetaEventPostInput = {
  body: MetaEventBody;
  config: MetaEventsConfig;
  graphVersion: string;
};

/** Lo que respondió la petición: un HTTP con su estado y su cuerpo crudo (sin validar), o un error de red/timeout. */
export type MetaEventHttpResult = { kind: "http"; status: number; body: unknown } | { kind: "network" };

/** Entrada de `classifyMetaSend`: la respuesta, los intentos ya hechos (contando este) y el momento de ahora. */
export type MetaSendClassifyInput = {
  result: MetaEventHttpResult;
  attempts: number;
  now: Date;
};

/** Entrada de `retryOrFail`: el error leído (código y rastreo de Meta), los intentos ya hechos y el momento de ahora. */
export type MetaRetryInput = MetaErrorRead & {
  attempts: number;
  now: Date;
};

/** Entrada de `readMetaError` y de la lectura de un 2xx: el estado HTTP y el cuerpo crudo de la respuesta. */
export type MetaResponseInput = {
  status: number;
  body: unknown;
};

/**
 * Lo que se guarda de un error: el código (de Meta o nuestro), el id de rastreo de Meta si vino (no es PII) y, si
 * Meta los mandó (spec-29), su subcódigo y su texto para el usuario ya recortado. En un error nuestro, ambos `null`.
 */
export type MetaErrorRead = {
  errorCode: string;
  fbtraceId: string | null;
  errorSubcode: number | null;
  errorDetail: string | null;
};

/** Entrada del armado del detalle de un error (spec-29): los textos que Meta puede mandar, todos opcionales. */
export type MetaErrorDetailInput = {
  title?: string | undefined;
  userMessage?: string | undefined;
  message?: string | undefined;
};

/** Entrada de `metaErrorMeaning`: el código guardado (`190`, `HTTP_503`, `NETWORK`…). */
export type MetaErrorMeaningInput = {
  errorCode: string;
};

/**
 * Desenlace de un envío (§9a, valor y no excepción): mandado; vuelve a pendiente con su siguiente turno (5xx, 429 o
 * red); falló sin reintento (4xx de datos, respuesta rara o intentos agotados); venció sin mandarse; o se canceló sin
 * mandarse porque el contacto está bloqueado (spec-35).
 */
export type MetaSendOutcome =
  | { status: "SENT"; fbtraceId: string | null }
  | (MetaErrorRead & { status: "PENDING"; nextAttemptAt: Date })
  | (MetaErrorRead & { status: "FAILED" })
  | { status: "EXPIRED" }
  | { status: "CANCELLED" };

/** Entrada de `cancelPendingMetaEvents` (spec-35): el teléfono del contacto que se bloqueó. */
export type MetaEventsCancelInput = {
  waId: WaId;
};

/** Entrada de `claimNextMetaEvent`: el momento de ahora (se reclama lo que ya tocaba). */
export type MetaEventClaimInput = {
  now: Date;
};

/** Entrada de `saveMetaEventOutcome`: el evento, su desenlace y el momento en que se resolvió (`sentAt` si se mandó). */
export type MetaEventOutcomeInput = {
  id: Types.ObjectId;
  outcome: MetaSendOutcome;
  at: Date;
};

/** Entrada del log de un envío: el evento reclamado y su desenlace. */
export type MetaEventLogInput = {
  event: MetaConversionEventLean;
  outcome: MetaSendOutcome;
};

/** Entrada de `readLeadMetaEvents`: la persona del embudo. */
export type LeadMetaEventsInput = {
  leadId: Types.ObjectId;
};

/** Lo que la ficha lee de cada evento de la persona (proyección mínima: ni `ctwaClid`, ni `waId`, ni rastreo). */
export type MetaEventSummaryLean = Pick<
  MetaConversionEventLean,
  "eventName" | "status" | "attempts" | "lastErrorCode" | "lastErrorSubcode" | "lastErrorDetail" | "sentAt" | "updatedAt"
>;

/** Entrada de `toMetaEventDto`: un evento leído para la ficha. */
export type MetaEventDtoInput = {
  event: MetaEventSummaryLean;
};

/**
 * Un evento a Meta como lo ve la ficha (spec-17 C1b): su nombre, su estado, cuándo (`sentAt` si se mandó, si no la
 * última actualización, en ISO), cuántos intentos lleva de cuántos, su error con la explicación en español y, si Meta
 * los mandó, su subcódigo y su texto ("Detalle de Meta", spec-29).
 */
export type MetaEventDto = {
  eventName: string;
  status: string;
  at: string;
  attempts: number;
  maxAttempts: number;
  errorCode: string | null;
  errorMeaning: string | null;
  errorSubcode: number | null;
  errorDetail: string | null;
};

/** Entrada del envío de un evento reclamado: el evento, la configuración y el momento de ahora. */
export type MetaEventSendInput = {
  event: MetaConversionEventLean;
  config: MetaEventsConfig;
  now: Date;
};

/** Entrada de un tic del worker: la configuración (ya se sabe que está encendido). */
export type MetaEventsTickInput = {
  config: MetaEventsConfig;
};
