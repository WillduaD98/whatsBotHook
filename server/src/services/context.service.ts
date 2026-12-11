// Estado de la conversación y su historial en Mongo: crea o actualiza la conversación de un teléfono, guarda los
// mensajes entrantes y salientes (subiendo la conversación al tope de la lista), cambia en qué parte del bot va y
// actualiza el estatus de entrega de un saliente. El teléfono siempre se guarda en el formato interno (`normalizeTo`).
import { isMessageType } from "../mappers/messageType.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import {
  MESSAGE_DELIVERY_RANK,
  MESSAGE_DELIVERY_STATUSES,
  MESSAGE_FAILED_STATUS,
  MESSAGE_READ_STATUS,
  MESSAGE_SENT_STATUS
} from "../shared/message.constants.js";
import type { ConversationStateUpdateInput } from "../types/conversation.types.js";
import type { IncomingMessageRecord } from "../types/incomingMessage.types.js";
import type {
  DeliveryStatusChangeInput,
  DeliveryStatusInput,
  DeliveryStatusRankInput,
  DeliveryStatusTextInput,
  MessageDeliveryStatus,
  OutgoingMessageRecordInput
} from "../types/panelMessage.types.js";
import type { WebhookStatusUpdate } from "../types/webhook.types.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { withoutUndefined } from "../utils/definedFields.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";

const log = createLogger("context");

/** Suscripción con la que nace una conversación nueva. */
const NEW_CONVERSATION_SUBSCRIPTION = "SUSCRITO";

/**
 * Crea la conversación del teléfono si no existe (suscrita) y deja la hora de su último mensaje: abre su ventana de
 * 24 h. Devuelve la conversación ya actualizada.
 */
export async function upsertConversation(input: WaIdInput) {
  const waId = normalizeTo(input);
  return Conversation.findOneAndUpdate(
    { waId },
    {
      $setOnInsert: { waId, subscriptionStatus: NEW_CONVERSATION_SUBSCRIPTION },
      $set: { lastUserInteractionAt: new Date() }
    },
    { returnDocument: "after", upsert: true }
  );
}

/**
 * Guarda un mensaje entrante y sube su conversación al tope de la lista (como WhatsApp). El `waId` se normaliza; el
 * `messageId` solo se guarda si trae texto (recortado), nunca `null`. Si llega duplicado (mismo waId + messageId) Mongo
 * lanza por el índice único y quien llama lo atrapa. Una ubicación guarda sus coordenadas en `location` (spec-28). Un
 * tipo de Meta que el historial no guarda ("reaction", "button"…) no se guarda, como antes (spec-39): se loguea su
 * tipo (sin teléfono ni texto) y devuelve `null`. Un archivo guardado lleva su peso (`mediaBytes`) y uno que no se
 * guardó por el tope diario, `mediaRejected` (spec-48).
 */
export async function saveIncomingMessage(input: IncomingMessageRecord) {
  const type = input.type || "text";
  const messageId = input.messageId?.trim();
  if (!isMessageType(type)) {
    log.info("Mensaje entrante de un tipo que el historial no guarda", { type, messageId });
    return null;
  }
  const waId = normalizeTo({ waId: input.waId });
  const saved = await Message.create(
    withoutUndefined({
      fields: {
        waId,
        direction: "incoming",
        text: input.text,
        type,
        mediaUrl: input.mediaUrl,
        mediaBytes: input.mediaBytes,
        mediaRejected: input.mediaRejected,
        mimeType: input.mimeType,
        caption: input.caption,
        ...(messageId ? { messageId } : {}),
        ...(input.location ? { location: input.location } : {})
      }
    })
  );
  await Conversation.updateOne({ waId }, { $set: { lastMessageAt: new Date() } });
  return saved;
}

/** El id de Meta recortado o, si no vino, uno propio `out-…` para no chocar con el índice único. */
function outgoingMessageIdOf(input: OutgoingMessageRecordInput): string {
  const messageId = input.messageId?.trim();
  return messageId ? messageId : `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Guarda un mensaje saliente y sube su conversación al tope de la lista. Queda "sent"; si Meta rechazó el envío
 * (`deliveryError`, spec-40), queda "failed" con ese error. Un recordatorio de la Cartera lleva su `numeroCredito`.
 */
export async function saveOutgoingMessage(input: OutgoingMessageRecordInput) {
  const waId = normalizeTo({ waId: input.waId });
  const saved = await Message.create(
    withoutUndefined({
      fields: {
        waId,
        direction: "outgoing",
        status: input.deliveryError ? MESSAGE_FAILED_STATUS : MESSAGE_SENT_STATUS,
        deliveryError: input.deliveryError,
        numeroCredito: input.numeroCredito,
        messageId: outgoingMessageIdOf(input),
        type: input.type || "text",
        mediaUrl: input.mediaUrl,
        mimeType: input.mimeType,
        caption: input.caption,
        metadata: input.metadata ?? null,
        text: input.text
      }
    })
  );
  await Conversation.updateOne({ waId }, { $set: { lastMessageAt: new Date() } });
  return saved;
}

/** Cambia lo que traiga `patch` en la conversación del teléfono y la devuelve ya cambiada (`null` si no existe). */
export async function updateConversationState(input: ConversationStateUpdateInput) {
  return Conversation.findOneAndUpdate({ waId: normalizeTo({ waId: input.waId }) }, { $set: input.patch }, { returnDocument: "after" });
}

/** Si el estatus que llegó es uno de entrega conocido. */
function isDeliveryStatus(input: DeliveryStatusTextInput): input is DeliveryStatusInput {
  return MESSAGE_DELIVERY_STATUSES.some((status) => status === input.status);
}

/** Lugar de un estatus en el avance normal (0 si no está: vacío, "failed" o desconocido). */
function deliveryRankOf(input: DeliveryStatusRankInput): number {
  return Object.entries(MESSAGE_DELIVERY_RANK).find(([name]) => name === input.status)?.[1] ?? 0;
}

/**
 * Si el estatus que llegó reemplaza al actual: "failed" reemplaza todo menos "leído"; los demás solo avanzan (o
 * reemplazan a uno vacío o "failed").
 */
function replacesDeliveryStatus(input: DeliveryStatusChangeInput): boolean {
  const { current, next } = input;
  if (next === MESSAGE_FAILED_STATUS) return current !== MESSAGE_READ_STATUS;
  return !current || current === MESSAGE_FAILED_STATUS || deliveryRankOf({ status: current }) < deliveryRankOf({ status: next });
}

/**
 * Los estatus guardados que el que llegó puede reemplazar (con la regla de `replacesDeliveryStatus`), más `null`:
 * en la consulta, `null` cubre al mensaje sin estatus.
 */
function replaceableStatusesOf(input: DeliveryStatusInput): (MessageDeliveryStatus | null)[] {
  const replaceable = MESSAGE_DELIVERY_STATUSES.filter((current) => replacesDeliveryStatus({ current, next: input.status }));
  return [...replaceable, null];
}

/**
 * Actualiza el estatus de entrega (sent/delivered/read/failed) de un saliente por su wamid, en una sola escritura
 * atómica (§12): solo si el estatus guardado se puede reemplazar por el que llegó. Con "failed" guarda el error de
 * Meta (spec-40); con cualquier otro lo borra (`null`). Sin wamid o con un estatus que no es de entrega, no escribe.
 */
export async function updateMessageStatusByWamid(input: WebhookStatusUpdate): Promise<void> {
  const statusInput = { status: input.status };
  if (!input.wamid || !isDeliveryStatus(statusInput)) return;
  const next = statusInput.status;
  await Message.updateOne(
    { messageId: input.wamid, status: { $in: replaceableStatusesOf({ status: next }) } },
    { $set: { status: next, deliveryError: next === MESSAGE_FAILED_STATUS ? input.error : null } }
  );
}
