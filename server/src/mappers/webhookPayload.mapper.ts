// Lectura del body del webhook de Meta (spec-06 E1b, spec-07), pura y tolerante: estatus de entrega de todos los
// cambios, todos los mensajes entrantes a encolar (en orden) y la verificación de la suscripción. Sin `any` ni `as`:
// el `unknown` se estrecha con utils/unknownReaders.ts. Las rarezas que fijó la caracterización se conservan. El error
// de un estatus (spec-40) se valida con Zod (§17).
import { metaStatusErrorSchema } from "../schemas/metaStatusError.schema.js";
import type { MessageDeliveryError } from "../types/panelMessage.types.js";
import type { UnknownValueInput } from "../types/unknownReaders.types.js";
import { toMessageDeliveryError } from "./messageDelivery.mapper.js";
import type { BusinessPhoneNumberId } from "../types/whatsapp.types.js";
import type {
  InboundMessageEnvelope,
  InboundMessageReadInput,
  TimedEnvelopePairInput,
  TimedInboundEnvelope,
  WebhookPayloadInput,
  WebhookStatusUpdate,
  WebhookSubscriptionInput
} from "../types/webhook.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { timingSafeEqualText } from "../utils/secretCompare.js";
import { isUnsignedInteger } from "../utils/textPatterns.js";
import { readField, readList, readRecord, readString } from "../utils/unknownReaders.js";

/** Los `value` de los cambios de una entrada (`entry[i].changes[].value`); sin cambios → ninguno. */
function readEntryChangeValues(input: UnknownValueInput): unknown[] {
  const changes = readList({ value: readField({ source: input.value, key: "changes" }) }) ?? [];
  return changes.map((change) => readField({ source: change, key: "value" }));
}

/** Los `value` de todos los cambios de todas las entradas, en orden. */
function readChangeValues(input: WebhookPayloadInput): unknown[] {
  const entries = readList({ value: readField({ source: input.body, key: "entry" }) }) ?? [];
  return entries.flatMap((entry) => readEntryChangeValues({ value: entry }));
}

/**
 * Los estatus de un cambio. Rareza fijada (caracterización E1b): si `statuses` llega como texto, se recorre letra
 * por letra (cada letra es un estatus vacío), igual que el `for…of` de antes. Cualquier otra cosa → ninguno.
 */
function readStatusItems(input: UnknownValueInput): unknown[] {
  const statuses = readField({ source: input.value, key: "statuses" });
  if (typeof statuses === "string") return [...statuses];
  return readList({ value: statuses }) ?? [];
}

/** Campo de un estatus como texto, con el `String(x || "")` de siempre: lo que falta queda `""`. */
function readStatusText(input: UnknownValueInput): string {
  return String(input.value || "");
}

/**
 * El primer error de un estatus (`errors[0]`, spec-40), validado con Zod (§17). `null` si no trae errores o si el
 * primero no tiene la forma de Meta (`code` entero y `title`): no se lee a medias.
 */
function readStatusError(input: UnknownValueInput): MessageDeliveryError | null {
  const [first] = readList({ value: readField({ source: input.value, key: "errors" }) }) ?? [];
  const parsed = metaStatusErrorSchema.safeParse(first);
  if (!parsed.success) return null;
  const { code, title, error_data: errorData } = parsed.data;
  return toMessageDeliveryError({ code, title, details: errorData?.details });
}

/** Un estatus del body → `{ wamid, status, error }`. */
function toStatusUpdate(input: UnknownValueInput): WebhookStatusUpdate {
  return {
    wamid: readStatusText({ value: readField({ source: input.value, key: "id" }) }),
    status: readStatusText({ value: readField({ source: input.value, key: "status" }) }),
    error: readStatusError(input)
  };
}

/** Todos los estatus de entrega del body (de todas las entradas y cambios), en el orden en que llegaron. */
export function readStatusUpdates(input: WebhookPayloadInput): WebhookStatusUpdate[] {
  return readChangeValues(input)
    .flatMap((value) => readStatusItems({ value }))
    .map((status) => toStatusUpdate({ value: status }));
}

/** Los mensajes crudos de un cambio (`value.messages[]`); si no es una lista → ninguno. */
function readMessageItems(input: UnknownValueInput): unknown[] {
  return readList({ value: readField({ source: input.value, key: "messages" }) }) ?? [];
}

/** El número del negocio que recibió los mensajes de un cambio (`value.metadata.phone_number_id`), como texto. */
function readPhoneNumberId(input: UnknownValueInput): BusinessPhoneNumberId | undefined {
  const metadata = readField({ source: input.value, key: "metadata" });
  return readString({ value: readField({ source: metadata, key: "phone_number_id" }) });
}

/**
 * Hora de Meta del mensaje (`timestamp`, segundos). Llega como texto o como número entero (borde 1 de WD, spec-07);
 * `undefined` si no es un entero sin signo.
 */
function readMessageTimestamp(input: UnknownValueInput): number | undefined {
  const text = readString({ value: readField({ source: input.value, key: "timestamp" }) });
  if (text === undefined || !isUnsignedInteger({ text })) return undefined;
  return Number(text);
}

/**
 * Un mensaje crudo → sobre con su hora, o `null` si se descarta: sin remitente (`from`, decisión WD spec-06), sin id
 * o con id vacío, o sin hora legible (decisiones WD spec-07, "Bordes del mensaje": a un mensaje le falta algo que
 * Meta siempre manda → se ignora). `from`, `id`, `timestamp` y `phone_number_id` numéricos se convierten a texto.
 */
function toInboundEnvelope(input: InboundMessageReadInput): TimedInboundEnvelope | null {
  const msg = readRecord({ value: input.message });
  const from = readString({ value: msg?.from });
  const messageId = readString({ value: msg?.id });
  const timestamp = readMessageTimestamp({ value: msg });
  if (!msg || from === undefined || !messageId || timestamp === undefined) return null;
  return {
    envelope: { waId: normalizeTo({ waId: from }), messageId, msg, phoneNumberId: readPhoneNumberId({ value: input.changeValue }) },
    timestamp
  };
}

/** Los sobres de los mensajes de un cambio, en su posición; cada uno con el `phone_number_id` de ESTE cambio. */
function readChangeEnvelopes(input: UnknownValueInput): TimedInboundEnvelope[] {
  return readMessageItems(input).flatMap((message) => toInboundEnvelope({ message, changeValue: input.value }) ?? []);
}

/**
 * Orden de atención del envío: por hora de Meta, de la más vieja a la más nueva. A igual hora devuelve 0 y el
 * ordenamiento estable conserva la posición en el envío.
 */
function compareArrivalOrder(input: TimedEnvelopePairInput): number {
  return input.first.timestamp - input.second.timestamp;
}

/**
 * Todos los mensajes entrantes del envío (todas las entradas, cambios y mensajes; spec-07), en el orden en que se
 * atienden: por hora de Meta y, a igual hora, por posición. Sin mensajes válidos → lista vacía.
 */
export function readInboundEnvelopes(input: WebhookPayloadInput): InboundMessageEnvelope[] {
  return readChangeValues(input)
    .flatMap((value) => readChangeEnvelopes({ value }))
    .sort((first, second) => compareArrivalOrder({ first, second }))
    .map((timed) => timed.envelope);
}

/**
 * La verificación del GET de Meta es válida: `hub.mode` exactamente `subscribe` y `hub.verify_token` texto no vacío
 * igual al configurado, comparado en tiempo constante. Un parámetro repetido llega como lista y nunca coincide.
 */
export function isSubscriptionRequestValid(input: WebhookSubscriptionInput): boolean {
  const { mode, token, verifyToken } = input;
  if (mode !== "subscribe" || typeof token !== "string" || token === "") return false;
  return timingSafeEqualText({ received: token, expected: verifyToken });
}
