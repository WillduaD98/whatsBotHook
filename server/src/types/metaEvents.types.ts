// Types de los eventos del Embudo a Meta (spec-17): la bandeja de salida, el cuerpo que se manda, la respuesta de la
// petición, el desenlace de cada envío y las entradas de su mapper y sus services. Solo types (§2).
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

/** Entrada de `retryOrFail`: el código del error, los intentos ya hechos y el momento de ahora. */
export type MetaRetryInput = {
  errorCode: string;
  attempts: number;
  now: Date;
};

/** Entrada de `metaErrorCodeOf`: el estado HTTP y el cuerpo crudo de la respuesta de error. */
export type MetaErrorCodeInput = {
  status: number;
  body: unknown;
};

/**
 * Desenlace de un envío (§9a, valor y no excepción): mandado; vuelve a pendiente con su siguiente turno (5xx, 429 o
 * red); falló sin reintento (4xx de datos, respuesta rara o intentos agotados); o venció sin mandarse.
 */
export type MetaSendOutcome =
  | { status: "SENT" }
  | { status: "PENDING"; errorCode: string; nextAttemptAt: Date }
  | { status: "FAILED"; errorCode: string }
  | { status: "EXPIRED" };

/** Entrada de `claimNextMetaEvent`: el momento de ahora (se reclama lo que ya tocaba). */
export type MetaEventClaimInput = {
  now: Date;
};

/** Entrada de `saveMetaEventOutcome`: el evento y su desenlace. */
export type MetaEventOutcomeInput = {
  id: Types.ObjectId;
  outcome: MetaSendOutcome;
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
