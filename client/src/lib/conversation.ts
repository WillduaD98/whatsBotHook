// Conversaciones en el panel: llamadas al servidor (lista de chats y cambio de etapa/verificación) con la respuesta
// revisada por su schema (spec-08), el buscador por número y el resumen del último mensaje de la lista de chats.
import { conversationDtoSchema, conversationListSchema } from '../schemas/conversation.schema';
import { apiFetch } from './api';
import { contactBlockSealText } from './contactBlock';
import type { ApiOutcome } from '../types/api.types';
import type { ChatHeaderSubtitleInput } from '../types/chat.types';
import type {
  ConversationDto,
  ConversationListDto,
  ConversationListRequestInput,
  ConversationPreviewInput,
  ConversationSearchInput,
  ConversationUpdateRequestInput
} from '../types/conversation.types';
import { readSchemaResponse } from './apiResponse';
import { clientNumberLabel, contactPhoneHint, creditNumberLabel } from './contactName';
import { digitsOnly, toSingleLine } from './text';

/** Mensaje si la lista de chats llega con una forma inesperada. */
const CONVERSATION_LIST_ERROR_MESSAGE = 'Error al cargar los chats';

/** Mensaje si el cambio de una conversación llega con una forma inesperada. */
const CONVERSATION_UPDATE_ERROR_MESSAGE = 'Error al actualizar la conversación';

/** Resumen de la lista de chats (y de "Después escribió" del Embudo) para los mensajes que no son texto, por su tipo. */
export const LAST_MESSAGE_LABELS: Readonly<Record<string, string>> = {
  image: '📷 Foto',
  document: '📄 Documento',
  template: '📋 Plantilla',
  audio: '🎤 Audio',
  location: '📍 Ubicación'
};

/** Etapas que el asesor puede poner a mano desde el chat (selector del panel de acciones). */
export const CONVERSATION_STAGE_OPTIONS = [
  { value: 'start', label: 'Start (Bot)' },
  { value: 'ASESOR', label: 'ASESOR (Humano)' }
] as const;

/** Pide la lista de chats (más recientes primero). */
export async function fetchConversations(input: ConversationListRequestInput): Promise<ApiOutcome<ConversationListDto>> {
  const response = await apiFetch({ path: '/api/conversations', token: input.authToken });
  return readSchemaResponse({ response, schema: conversationListSchema, invalidMessage: CONVERSATION_LIST_ERROR_MESSAGE });
}

/** Cambia la etapa o el estado de verificación de un chat. */
export async function updateConversation(input: ConversationUpdateRequestInput): Promise<ApiOutcome<ConversationDto | null>> {
  const response = await apiFetch({
    path: `/api/conversations/${input.waId}`,
    method: 'PATCH',
    token: input.authToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.patch)
  });
  return readSchemaResponse({ response, schema: conversationDtoSchema.nullable(), invalidMessage: CONVERSATION_UPDATE_ERROR_MESSAGE });
}

/** Chats cuyo número contiene los dígitos buscados (con o sin el 52 del país); sin dígitos → todos. */
export function filterConversationsByNumber(input: ConversationSearchInput): ConversationListDto {
  const query = digitsOnly({ text: input.searchTerm });
  if (!query) return input.conversations;
  return input.conversations.filter((conversation) => {
    const digits = digitsOnly({ text: conversation.waId });
    const withoutCountry = digits.startsWith('52') ? digits.slice(2) : digits;
    return digits.includes(query) || withoutCountry.includes(query);
  });
}

/** Resumen del último mensaje en la lista de chats: etiqueta por tipo o el texto en una línea, con "Tú: " si fue saliente. */
export function conversationPreview(input: ConversationPreviewInput): string {
  const { lastMessageType, lastMessageText, lastMessageDirection } = input.conversation;
  const label = lastMessageType ? LAST_MESSAGE_LABELS[lastMessageType] : undefined;
  const body = label ?? toSingleLine({ text: lastMessageText || '' }).trim();
  const prefix = lastMessageDirection === 'outgoing' ? 'Tú: ' : '';
  return prefix + (body || '—');
}

/**
 * Debajo del nombre en el encabezado del chat (spec-16): su número si arriba va su nombre, "crédito NNNNNN" si tiene
 * crédito ligado, junto a él su número de cliente si tiene (spec-56 E1c), si está con un asesor o con el bot y, si está bloqueado, su sello (spec-35); separados por " · ".
 */
export function chatHeaderSubtitle(input: ChatHeaderSubtitleInput): string {
  const { conversation, stage } = input;
  const parts = [
    contactPhoneHint(conversation),
    conversation.creditNumber ? creditNumberLabel({ creditNumber: conversation.creditNumber }) : null,
    clientNumberLabel({ clientNumber: conversation.clientNumber }),
    stage === 'ASESOR' ? 'Modo asesor' : 'Bot activo',
    conversation.block ? contactBlockSealText({ block: conversation.block }) : null
  ];
  return parts.filter((part) => part !== null).join(' · ');
}
