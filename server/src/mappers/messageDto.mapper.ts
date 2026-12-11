// Mensaje guardado → lo que recibe el panel (spec-08 D10, §3, §23): `id` en texto, `createdAt` ISO y solo los campos
// aprobados (con el error de entrega sin el detalle de Meta, spec-44). Puro, sin BD.
import { messageMetadataSchema } from "../schemas/message.schema.js";
import type { ChatPageDto, ChatPageDtoInput, MessageDto, MessageDtoInput } from "../types/panelMessage.types.js";
import { toGeoPointOrNull } from "./geoPoint.mapper.js";
import { toDeliveryErrorDto } from "./messageDelivery.mapper.js";

/**
 * Lo del archivo adjunto que sí viene en el documento (los `undefined`/`null` no salen), con la marca de archivo no
 * guardado por el tope diario (spec-48). El peso no sale: es solo para el tope.
 */
function toMediaFields(input: MessageDtoInput): Partial<MessageDto> {
  const { mediaUrl, mimeType, caption, mediaRejected } = input.message;
  return {
    ...(mediaUrl != null ? { mediaUrl } : {}),
    ...(mimeType != null ? { mimeType } : {}),
    ...(caption != null ? { caption } : {}),
    ...(mediaRejected != null ? { mediaRejected } : {})
  };
}

/**
 * Tipo, estado de entrega y `metadata` que sí vienen en el documento. `metadata` es un campo libre (`Object`) en
 * Mongo: se revisa con Zod y sale solo si es un objeto; `null` (lo que guarda `saveOutgoingMessage` sin datos) no
 * sale (WD, spec-08).
 */
function toDetailFields(input: MessageDtoInput): Partial<MessageDto> {
  const { type, status } = input.message;
  const metadata = messageMetadataSchema.safeParse(input.message.metadata);
  return {
    ...(type != null ? { type } : {}),
    ...(metadata.success ? { metadata: metadata.data } : {}),
    ...(status != null ? { status } : {})
  };
}

/** El mensaje como lo recibe el panel. */
export function toMessageDto(input: MessageDtoInput): MessageDto {
  const { message } = input;
  return {
    id: message._id.toString(),
    waId: message.waId,
    direction: message.direction,
    text: message.text,
    ...toDetailFields(input),
    ...toMediaFields(input),
    deliveryError: toDeliveryErrorDto({ deliveryError: message.deliveryError }),
    location: toGeoPointOrNull({ point: message.location }),
    createdAt: message.createdAt.toISOString()
  };
}

/** Una página del chat como la recibe el panel (spec-49): los mensajes del más viejo al más nuevo y si hay anteriores. */
export function toChatPageDto(input: ChatPageDtoInput): ChatPageDto {
  return { messages: input.page.messages.map((message) => toMessageDto({ message })), hasMore: input.page.hasMore };
}
