// Types de la entrada del webhook de Meta (spec-06 E1b, spec-07): el body crudo, los estatus de entrega, los mensajes
// entrantes que se encolan y la verificación de la suscripción (GET). Solo types (§2).
import type { MessageDeliveryError } from "./panelMessage.types.js";
import type { UnknownRecord } from "./unknownReaders.types.js";
import type { BusinessPhoneNumberId, WaId, WhatsAppMessageId } from "./whatsapp.types.js";

/** Body crudo de un POST de Meta (frontera, §17): se lee con tolerancia en `webhookPayload.mapper`. */
export type WebhookPayloadInput = {
  body: unknown;
};

/**
 * Estatus de entrega de un mensaje saliente (`statuses[]`): su id de Meta (wamid), el estatus como texto y el primer
 * error que trajo (`errors[0]`, validado con Zod; spec-40), o `null` si no trajo uno legible.
 */
export type WebhookStatusUpdate = {
  wamid: WhatsAppMessageId;
  status: string;
  error: MessageDeliveryError | null;
};

/** Entrada de `applyStatusUpdates`: los estatus del body, en el orden en que llegaron. */
export type WebhookStatusUpdatesInput = {
  updates: readonly WebhookStatusUpdate[];
};

/**
 * Mensaje entrante listo para encolar: el waId ya normalizado, su id de Meta (llave de idempotencia, siempre
 * presente: sin id el mensaje se descarta, spec-07), el mensaje crudo completo (lo entiende después el worker) y el
 * número que lo recibió.
 */
export type InboundMessageEnvelope = {
  waId: WaId;
  messageId: WhatsAppMessageId;
  msg: UnknownRecord;
  phoneNumberId: BusinessPhoneNumberId | undefined;
};

/** Entrada de `toInboundEnvelope`: un mensaje crudo de `messages[]` y el `value` del cambio que lo trajo (metadata). */
export type InboundMessageReadInput = {
  message: unknown;
  changeValue: unknown;
};

/**
 * Sobre con la hora de Meta (`timestamp`, segundos) para ordenar el envío (spec-07). Siempre trae hora: un mensaje
 * sin hora legible se ignora (WD, spec-07 "Bordes del mensaje").
 */
export type TimedInboundEnvelope = {
  envelope: InboundMessageEnvelope;
  timestamp: number;
};

/** Entrada de `compareArrivalOrder`: los dos sobres que compara el ordenamiento del envío. */
export type TimedEnvelopePairInput = {
  first: TimedInboundEnvelope;
  second: TimedInboundEnvelope;
};

/** Entrada de `claimNextEvent` (webhookWorker): el teléfono cuya cola se está drenando. */
export type ClaimNextEventInput = {
  waId: WaId;
};

/** Entrada de `enqueueInboundMessages`: los mensajes de un envío, ya en el orden en que se atienden. */
export type InboundMessagesInput = {
  envelopes: readonly InboundMessageEnvelope[];
};

/** Entrada de `isSubscriptionRequestValid`: lo que manda Meta en el query del GET y el token configurado. */
export type WebhookSubscriptionInput = {
  mode: unknown;
  token: unknown;
  verifyToken: string;
};
