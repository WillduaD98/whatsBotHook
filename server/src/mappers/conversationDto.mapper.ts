// Conversación guardada → lo que recibe el panel (spec-08 D10, §3, §23): `id` en texto, fechas ISO y solo los campos
// aprobados, más el nombre y el número del crédito ligado a su teléfono (spec-16) y su bloqueo activo para el sello del
// chat (spec-35). Puro, sin BD.
import type { ConversationDto, ConversationDtoInput } from "../types/conversation.types.js";
import { toContactBlockDto } from "./contactBlock.mapper.js";

/** Los opcionales de la conversación que sí vienen en el documento (los `undefined`/`null` no salen). */
function toOptionalConversationFields(input: ConversationDtoInput): Partial<ConversationDto> {
  const { verificationStatus, clienteVerificado, lastMessageAt } = input.conversation;
  return {
    ...(verificationStatus != null ? { verificationStatus } : {}),
    ...(clienteVerificado != null ? { clienteVerificado } : {}),
    ...(lastMessageAt != null ? { lastMessageAt: lastMessageAt.toISOString() } : {})
  };
}

/** Los datos del último mensaje, solo si la conversación viene de la lista de chats (el PATCH no los trae). */
function toLastMessageFields(input: ConversationDtoInput): Partial<ConversationDto> {
  const { lastMessageText, lastMessageType, lastMessageDirection } = input.conversation;
  return {
    ...(lastMessageText != null ? { lastMessageText } : {}),
    ...(lastMessageType != null ? { lastMessageType } : {}),
    ...(lastMessageDirection != null ? { lastMessageDirection } : {})
  };
}

/** La conversación como la recibe el panel. */
export function toConversationDto(input: ConversationDtoInput): ConversationDto {
  const { conversation } = input;
  return {
    id: conversation._id.toString(),
    waId: conversation.waId,
    stage: conversation.stage,
    ...toOptionalConversationFields(input),
    ...toLastMessageFields(input),
    updatedAt: conversation.updatedAt.toISOString(),
    creditName: input.creditContact?.creditName ?? null,
    creditNumber: input.creditContact?.creditNumber ?? null,
    clientNumber: input.creditContact?.clientNumber ?? null,
    block: input.block ? toContactBlockDto({ block: input.block }) : null
  };
}
